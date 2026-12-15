/**
 * Completion at the caret, the pure half: what is being typed, where it
 * starts and ends, and which values fit. Fetching and rendering stay with
 * the editor that asks — a search box and a CodeMirror panel read the same
 * slot.
 */

import {
  type CommandDef,
  type CommandRegistry,
  foldRest,
  rawWord,
} from "./commands.ts";
import {
  type CompiledQuerySchema,
  type QueryPart,
  quoteQueryValue,
} from "./query.ts";
import {
  quoteShellWord,
  type ShellWord,
  segmentValue,
  shellWords,
} from "./shell-words.ts";
import {
  providerOf,
  type ValueOption,
  type ValueProvider,
  type ValueProviders,
  type ValueSpec,
} from "./values.ts";

/** Offsets are into the query, or into the line for the command kinds. */
export type CompletionSlot =
  | { kind: "key"; from: number; to: number; typed: string; negated: boolean }
  | {
      kind: "value";
      from: number;
      to: number;
      typed: string;
      spec: ValueSpec;
      key: string;
      /** Only the current alternative of a brace group is the slot. */
      inBraces: boolean;
    }
  | { kind: "command"; from: number; to: number; typed: string }
  | {
      kind: "argument";
      from: number;
      to: number;
      typed: string;
      spec: ValueSpec;
      command: string;
      index: number;
      last: boolean;
      optional: boolean;
      /**
       * A rest argument's raw remainder, where a value goes in as typed: a
       * verbatim one's always, any other's unless it starts with a quote.
       */
      rest: boolean;
      inBraces: boolean;
    };

export type ValueSlot = Extract<
  CompletionSlot,
  { kind: "value" } | { kind: "argument" }
>;

/**
 * What one source offers, and whether the caret is actually on something it
 * recognises. `matched` is the whole ordering rule: a source that only
 * *could* be useful stays in the lower band, below the submit row.
 */
export type SourceResult<Row> = {
  matched: boolean;
  rows: readonly Row[];
  /** Takes only what the other sources left, and never crowds them out. */
  yields?: boolean;
};

/**
 * Where a value row's value came from: the option as its provider gave it
 * (or as the schema spells an enum value or a special), and the key and spec
 * it is a value of. An app knows its options by `spec.source`, and draws
 * them from whatever else it put on them.
 */
export type CompletionValue = {
  option: ValueOption;
  key: string;
  spec: ValueSpec;
};

/**
 * One offered completion. A single line: an icon, the syntax in a monospace
 * run, and at most a very short grey note beside it — never a second line of
 * description. The dropdown is something to glance at mid-keystroke.
 */
export type CompletionRow = {
  id: string;
  /** The syntax itself, e.g. `harness:` or `area:web`. */
  text: string;
  /** A few words at most, on the same line. */
  hint?: string;
  icon: "key" | "value" | "command";
  /** The whole query after accepting this, and where the caret lands. */
  apply: { value: string; caret: number };
  /** A value row's value, for an app that draws it as it does elsewhere. */
  value?: CompletionValue;
};

const EMPTY: SourceResult<CompletionRow> = { matched: false, rows: [] };

/** A piece of a word: one bare character, or a quoted or escaped segment. */
type Unit = { start: number; end: number; bare: string | null; text: string };

function unitsOf(word: ShellWord, from: number): Unit[] {
  const units: Unit[] = [];
  for (const segment of word.segments) {
    if (segment.end <= from) continue;
    if (segment.quoted !== "none") {
      units.push({
        start: segment.start,
        end: segment.end,
        bare: null,
        text: segmentValue(word, segment),
      });
      continue;
    }
    for (let i = Math.max(segment.start, from); i < segment.end; i += 1) {
      const ch = word.raw[i - word.start] ?? "";
      units.push({ start: i, end: i + 1, bare: ch, text: ch });
    }
  }
  return units;
}

/**
 * Where the current alternative of the innermost brace group still open at
 * the end of `units` starts, or null when no group is open: then a brace is
 * an ordinary character of the value being typed.
 */
function openAlternative(units: readonly Unit[]): number | null {
  const stack: number[] = [];
  for (const unit of units) {
    if (unit.bare === "{") stack.push(unit.end);
    else if (unit.bare === "}") stack.pop();
    else if (unit.bare === "," && stack.length > 0) {
      stack[stack.length - 1] = unit.end;
    }
  }
  return stack.at(-1) ?? null;
}

const decode = (units: readonly Unit[], from: number): string =>
  units
    .filter((u) => u.start >= from)
    .map((u) => u.text)
    .join("");

/**
 * The rest of an alternative past the caret, so accepting `ui` in
 * `{web,u|i}` replaces `ui` rather than leaving an `i` behind. Only bare
 * characters count; a quote or a separator ends it.
 */
function alternativeTail(text: string, caret: number): number {
  const match = /^[^\s,{}'"\\]*/.exec(text.slice(caret));
  return caret + (match?.[0].length ?? 0);
}

/**
 * Plain mode: the units of a filter's values up to the caret. A quoted run
 * only opens where a value (or an alternative) starts, which is the only
 * place plain mode reads one; null when the caret is inside it.
 */
function plainUnits(query: string, from: number, caret: number): Unit[] | null {
  const units: Unit[] = [];
  let i = from;
  let valueStart = from;
  const stack: number[] = [];
  while (i < caret) {
    const ch = query[i] as string;
    if (ch === '"' && (i === valueStart || i === stack.at(-1))) {
      const close = query.indexOf('"', i + 1);
      if (close === -1 || close >= caret) return null;
      units.push({
        start: i,
        end: close + 1,
        bare: null,
        text: query.slice(i + 1, close),
      });
      i = close + 1;
      continue;
    }
    units.push({ start: i, end: i + 1, bare: ch, text: ch });
    if (ch === "{") stack.push(i + 1);
    else if (ch === "}") stack.pop();
    else if (ch === ",") {
      if (stack.length > 0) stack[stack.length - 1] = i + 1;
      else valueStart = i + 1;
    }
    i += 1;
  }
  return units;
}

function queryAlternative(
  schema: CompiledQuerySchema,
  query: string,
  part: Extract<QueryPart, { kind: "filter" }>,
  caret: number,
): { from: number; to: number; typed: string } | null {
  const valuesFrom = part.keyEnd + 1;
  let units: Unit[] | null;
  let open = false;
  if (schema.escapes === "shell") {
    const word = shellWords(query.slice(part.start, caret), part.start)[0];
    if (word === undefined) return null;
    units = unitsOf(word, valuesFrom);
    open = word.unclosed === true;
  } else {
    units = plainUnits(query, valuesFrom, caret);
  }
  if (units === null) return null;
  const from = openAlternative(units);
  if (from === null) return null;
  const to = open ? caret : alternativeTail(query, caret);
  return { from, to, typed: decode(units, from) + query.slice(caret, to) };
}

/**
 * The slot under the caret in a query: a value where the caret stands after
 * a known key's colon, else the bare word the caret stands in (or an empty
 * one where it stands) as a key. Null where a key cannot go at all: inside a
 * filter's key, and inside quotes, which is how one asks for a literal.
 */
export function queryCompletionSlot(
  schema: CompiledQuerySchema,
  parts: readonly QueryPart[],
  query: string,
  caret: number,
): CompletionSlot | null {
  for (const part of parts) {
    if (caret < part.start || caret > part.end) continue;
    if (part.kind === "filter") {
      const valuesFrom = part.keyEnd + 1;
      if (caret < valuesFrom) return null;
      const spec = schema.qualifiers[part.key]?.value;
      if (spec === undefined) return null;
      const group = schema.braces
        ? queryAlternative(schema, query, part, caret)
        : null;
      if (group !== null) {
        return { kind: "value", ...group, spec, key: part.key, inBraces: true };
      }
      // The value the caret is inside, or the empty one it is sitting at.
      const on = part.values.find((v) => caret >= v.start && caret <= v.end);
      return {
        kind: "value",
        from: on?.start ?? caret,
        to: on?.end ?? caret,
        typed: on?.value ?? "",
        spec,
        key: part.key,
        inBraces: false,
      };
    }
    if (part.kind === "text") {
      if (part.raw.startsWith('"')) return null;
      if (schema.escapes === "shell" && part.raw.startsWith("'")) return null;
      const text = query.slice(part.start, caret);
      const negated = text.startsWith("-");
      return {
        kind: "key",
        from: part.start,
        to: caret,
        typed: negated ? text.slice(1) : text,
        negated,
      };
    }
  }
  return { kind: "key", from: caret, to: caret, typed: "", negated: false };
}

const FIRST_LEVEL = /^\/(\S*)$/;
const ARGUMENT_LEVEL = /^\/([a-z0-9-]+)[ \t]/;
/** A word that could still be the start of a command's name. */
const COMMAND_WORD = /^[a-z0-9-]*$/;

/**
 * The slot at the end of `lineBeforeCaret`: the word after the slash, any
 * that holds no space, as typed, or the argument the caret is in. Null where
 * the line cannot be a command, past the last argument, and for a command
 * that takes none.
 */
export function commandCompletionSlot<T>(
  registry: CommandRegistry<T>,
  lineBeforeCaret: string,
): CompletionSlot | null {
  const line = lineBeforeCaret;
  const first = FIRST_LEVEL.exec(line);
  if (first !== null) {
    return {
      kind: "command",
      from: 0,
      to: line.length,
      typed: first[1] as string,
    };
  }
  const head = ARGUMENT_LEVEL.exec(line);
  if (head === null) return null;
  const command = registry.byName.get(head[1] as string);
  if (command === undefined || command.args.length === 0) return null;
  const nameEnd = (head[1] as string).length + 1;
  const caret = line.length;
  const words = shellWords(line.slice(nameEnd), nameEnd);
  // A word that ends before the caret is finished; the caret starts the next.
  if (words.length > 0 && (words.at(-1) as ShellWord).end < caret) {
    words.push(rawWord(line, caret));
  } else if (words.length === 0) {
    words.push(rawWord(line, caret));
  }

  const last = command.args.length - 1;
  const rest = foldRest(command.args, words, line);
  const index = words.length - 1;
  const spec = command.args[index];
  if (spec === undefined) return null;
  const word = words[index] as ShellWord;

  let from = word.start;
  let typed = word.value;
  let inBraces = false;
  if (spec.multiple) {
    const units = unitsOf(word, word.start);
    const alternative = openAlternative(units);
    if (alternative !== null) {
      from = alternative;
      typed = decode(units, alternative);
      inBraces = true;
    }
  }
  return {
    kind: "argument",
    from,
    to: caret,
    typed,
    spec: spec.value,
    command: command.name,
    index,
    last: index === last,
    optional: spec.optional === true,
    rest,
    inBraces,
  };
}

/** The values a spec spells itself: the enum's set, then the specials. */
function builtinOptions(spec: ValueSpec): ValueOption[] {
  return [
    ...(spec.kind === "enum" ? spec.values : []),
    ...(spec.special ?? []),
  ].map((value) => ({ value }));
}

/**
 * The values a slot can take: the enum's set, the specials, and the
 * provider's snapshot, in that order, a provider's option restating one of
 * the first two in its place (`mergeOptions`). `"fetch"` tells the caller to
 * ask a `search` provider for `slot.typed` and call again with what it
 * answered.
 */
export function slotValues(
  slot: ValueSlot,
  provider?: ValueProvider,
  fetched?: readonly ValueOption[],
): readonly ValueOption[] | "fetch" {
  const builtins = builtinOptions(slot.spec);
  if (provider === undefined) return builtins;
  if ("search" in provider) {
    return fetched === undefined ? "fetch" : mergeOptions(builtins, fetched);
  }
  return mergeOptions(builtins, provider.options ?? []);
}

/**
 * `base`, each option that `over` restates (the same value, whatever its
 * case) replaced by `over`'s in its place, then the rest of `over` in their
 * own order. How a provider says more about a value the schema already
 * offers (who `@me` is) without the value being offered twice.
 */
export function mergeOptions(
  base: readonly ValueOption[],
  over: readonly ValueOption[],
): ValueOption[] {
  const restated = new Map<string, ValueOption>();
  for (const option of over) {
    const lower = option.value.toLowerCase();
    if (!restated.has(lower)) restated.set(lower, option);
  }
  const placed = new Set<string>();
  const merged = base.map((option) => {
    const lower = option.value.toLowerCase();
    placed.add(lower);
    return restated.get(lower) ?? option;
  });
  return [
    ...merged,
    ...over.filter((option) => !placed.has(option.value.toLowerCase())),
  ];
}

/** Options that `typed` prefixes, case-insensitively. */
export function filterOptions(
  options: readonly ValueOption[],
  typed: string,
): ValueOption[] {
  const lower = typed.toLowerCase();
  return options.filter((o) => o.value.toLowerCase().startsWith(lower));
}

/** A hint's words, lowercased: `Tokyo Night` is `tokyo`, `night`. */
function hintWords(hint: string | undefined): string[] {
  if (hint === undefined) return [];
  return hint.toLowerCase().split(/[^\p{L}\p{N}]+/u);
}

/** Whether `lower` begins the hint or one of its words. */
function hintBegins(hint: string | undefined, lower: string): boolean {
  if (hint === undefined) return false;
  return (
    hint.toLowerCase().startsWith(lower) ||
    hintWords(hint).some((word) => word.startsWith(lower))
  );
}

/**
 * Options for a command's argument: those `typed` prefixes, then those
 * whose hint it begins, or begins a word of, case-insensitively; each band
 * in the order given. A command names a thing by its name as often as by
 * its value: `/theme drac` and `/theme windows` both find what they mean.
 */
export function filterArgumentOptions(
  options: readonly ValueOption[],
  typed: string,
): ValueOption[] {
  const lower = typed.toLowerCase();
  const byValue: ValueOption[] = [];
  const byHint: ValueOption[] = [];
  for (const option of options) {
    if (option.value.toLowerCase().startsWith(lower)) byValue.push(option);
    else if (hintBegins(option.hint, lower)) byHint.push(option);
  }
  return [...byValue, ...byHint];
}

/** Splice `text` over `[start, end)` and put the caret after it. */
export function splice(
  query: string,
  start: number,
  end: number,
  text: string,
): { value: string; caret: number } {
  return {
    value: query.slice(0, start) + text + query.slice(end),
    caret: start + text.length,
  };
}

/**
 * Splice, and leave the caret past a space, so that taking an offer ends a
 * word rather than parking the caret against the next one.
 *
 * Only values do this. A key is completed to its colon and the value comes
 * next with nothing in between, so a space there would have to be deleted
 * again.
 *
 * The cost, taken deliberately: a value can be a comma-separated list, and
 * closing it after one value means a second one needs a backspace. That is
 * the rare path; ending a word is every time.
 */
export function spliceThenSpace(
  query: string,
  start: number,
  end: number,
  text: string,
): { value: string; caret: number } {
  const spliced = splice(query, start, end, text);
  const after = spliced.value.slice(spliced.caret);
  return {
    value: /^\s/.test(after)
      ? spliced.value
      : `${spliced.value.slice(0, spliced.caret)} ${after}`,
    caret: spliced.caret + 1,
  };
}

/**
 * How a value is spelled into a command argument: as one shell word, except
 * in a rest argument's raw remainder, where quotes would be read literally.
 */
export function quoteArgument(
  slot: Extract<CompletionSlot, { kind: "argument" }>,
  value: string,
): string {
  return slot.rest ? value : quoteShellWord(value);
}

/**
 * Keys, offered against the word the caret is in. Only a non-empty prefix of
 * a real key counts as a match; a bare space lists them all, below submit.
 */
export function keyRows(
  schema: CompiledQuerySchema,
  query: string,
  slot: CompletionSlot | null,
): SourceResult<CompletionRow> {
  if (slot?.kind !== "key") return EMPTY;
  const typed = slot.typed.toLowerCase();
  if (typed.includes(":")) return EMPTY;
  const keys = schema.keys.filter((k) => k.toLowerCase().startsWith(typed));
  const minus = slot.negated ? "-" : "";
  return {
    matched: typed !== "" && keys.length > 0,
    rows: keys.map((key) => {
      const hint = schema.qualifiers[key]?.hint;
      return {
        id: `key:${key}`,
        text: `${minus}${key}:`,
        ...(hint === undefined ? {} : { hint }),
        icon: "key" as const,
        apply: splice(query, slot.from, slot.to, `${minus}${key}:`),
      };
    }),
  };
}

/**
 * Values, offered whenever the caret stands where one goes. The colon is
 * already typed by then, so the intent is not in doubt and this always counts
 * as a match — including on an empty value, where the whole list is what the
 * reader is asking for. `options` are offered as given; narrow them with
 * `filterOptions` first. Inside a brace group no space follows, since the
 * group is still open.
 */
export function valueRows(
  schema: CompiledQuerySchema,
  query: string,
  slot: CompletionSlot | null,
  options: readonly ValueOption[],
): SourceResult<CompletionRow> {
  if (slot?.kind !== "value") return EMPTY;
  return {
    matched: true,
    rows: options.map((o) => {
      const text = quoteQueryValue(schema, o.value);
      return {
        id: `value:${slot.key}:${o.value}`,
        text,
        ...(o.hint === undefined ? {} : { hint: o.hint }),
        icon: "value" as const,
        apply: slot.inBraces
          ? splice(query, slot.from, slot.to, text)
          : spliceThenSpace(query, slot.from, slot.to, text),
        value: { option: o, key: slot.key, spec: slot.spec },
      };
    }),
  };
}

/**
 * Command names, offered against the word after the slash. A bare slash
 * lists every command and counts as a match, as asking which commands there
 * are is all it can mean; past it, only the names it begins are offered. A
 * row's text names the arguments to come (`/theme <theme>`, an optional one
 * in brackets), and taking it writes the name, with a space after it when
 * an argument follows, so the argument can just be typed. Only a word made
 * of the characters a name is made of offers names.
 */
export function commandRows<T>(
  registry: CommandRegistry<T>,
  line: string,
  slot: CompletionSlot | null,
): SourceResult<CompletionRow> {
  if (slot?.kind !== "command" || !COMMAND_WORD.test(slot.typed)) return EMPTY;
  const typed = slot.typed;
  // The rest of the word past the caret is replaced too, not left behind.
  const to = slot.to + (/^\S*/.exec(line.slice(slot.to))?.[0] ?? "").length;
  const rows = registry.commands
    .filter((command) => command.name.startsWith(typed))
    .map((command): CompletionRow => {
      const name = `/${command.name}`;
      const args = command.args.map((arg) =>
        arg.optional ? `[<${arg.name}>]` : `<${arg.name}>`,
      );
      return {
        id: `command:${command.name}`,
        text: [name, ...args].join(" "),
        ...(command.detail === "" ? {} : { hint: command.detail }),
        icon: "command",
        apply:
          command.args.length === 0
            ? splice(line, slot.from, to, name)
            : spliceThenSpace(line, slot.from, to, name),
      };
    });
  return { matched: rows.length > 0, rows };
}

/**
 * A command's argument values, offered wherever the caret stands in one:
 * always a match, as `valueRows` is. `options` are offered as given; narrow
 * them with `filterArgumentOptions` first. A value is spelled as
 * `quoteArgument` spells it. Taking one ends the word when an argument
 * follows, so the next can be typed; after the last one, or inside a brace
 * group, nothing is added. Each row's `value` names the command as its key.
 */
export function argumentRows(
  line: string,
  slot: CompletionSlot | null,
  options: readonly ValueOption[],
): SourceResult<CompletionRow> {
  if (slot?.kind !== "argument") return EMPTY;
  const ends = slot.last || slot.inBraces;
  return {
    matched: true,
    rows: options.map((o): CompletionRow => {
      const text = quoteArgument(slot, o.value);
      return {
        id: `argument:${slot.command}:${slot.index}:${o.value}`,
        text,
        ...(o.hint === undefined ? {} : { hint: o.hint }),
        icon: "value",
        apply: ends
          ? splice(line, slot.from, slot.to, text)
          : spliceThenSpace(line, slot.from, slot.to, text),
        value: { option: o, key: slot.command, spec: slot.spec },
      };
    }),
  };
}

/** A command a word names, as the whole line that runs it. */
export type WordCommand<T> = {
  /** `/dark`, `/theme dracula`. */
  line: string;
  command: CommandDef<T>;
  /** The argument's value the word named, as its provider gave it. */
  option?: ValueOption;
  /**
   * How the word found it: the command's name, the value's start, the
   * start of a later word of the value, or the value's hint.
   */
  found: "name" | "value" | "word" | "hint";
  /** For `value` and `word`: the part of `option.value` the word matched. */
  match?: { from: number; to: number };
};

/**
 * Lighter words name a value only by being it: `vs` and `急`, never `da`.
 * Compared with a word's weight (`wordWeight`), not its length.
 */
const WORD_COMMAND_MIN = 3;

const WIDE_LETTER =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/**
 * A Han, kana or Hangul character weighs two, any other one: one of those
 * says as much as a few letters do, so two of them (`紧急`) are a word.
 */
function wordWeight(word: string): number {
  let weight = 0;
  for (const character of word) weight += WIDE_LETTER.test(character) ? 2 : 1;
  return weight;
}

/** A value's words, as a hint's are split: `area:web` is `area`, `web`. */
const VALUE_WORD = /[\p{L}\p{N}]+/gu;

/** Where `word` (already lowercased) begins `value` or a later word of it. */
function valueMatch(
  value: string,
  lower: string,
): { found: "value" | "word"; from: number; to: number } | null {
  if (wordWeight(lower) < WORD_COMMAND_MIN) {
    return value.toLowerCase() === lower
      ? { found: "value", from: 0, to: value.length }
      : null;
  }
  const n = lower.length;
  const at = (from: number) =>
    value.slice(from, from + n).toLowerCase() === lower;
  if (at(0)) return { found: "value", from: 0, to: n };
  for (const { index } of value.matchAll(VALUE_WORD)) {
    if (index > 0 && at(index)) {
      return { found: "word", from: index, to: index + n };
    }
  }
  return null;
}

/**
 * The commands a word names, each as the line that runs it: a command that
 * needs no argument whose name the word begins (`dar` → `/dark`); then, for
 * a command that is `foundByValue`, a value the word begins (`drac` →
 * `/theme dracula`), a value a later word of which it begins (`web` →
 * `/label area:web`, its words split as a hint's are), and a value whose
 * hint it begins or begins a word of (`visual` → `/theme vs`, hinted Visual
 * Studio). Each band in the registry's order, then the values'. Case does
 * not count. A word that weighs under three, a Han, kana or Hangul character
 * weighing two and any other one, counts only where it is a name or a value
 * whole: `vs`, `急`, never `da`.
 *
 * Values come from the spec and from an `options` provider's snapshot; a
 * `search` provider is never asked, as the word is not the reader's request
 * to it. The lines are not compiled here: whether one would run is the
 * caller's to find out (`recognizeCommandLine`).
 */
export function commandsForWord<T>(
  registry: CommandRegistry<T>,
  word: string,
  providers?: ValueProviders,
): WordCommand<T>[] {
  const lower = word.toLowerCase();
  if (lower === "") return [];
  const whole = wordWeight(lower) < WORD_COMMAND_MIN;
  const bands: Record<WordCommand<T>["found"], WordCommand<T>[]> = {
    name: [],
    value: [],
    word: [],
    hint: [],
  };
  for (const command of registry.commands) {
    const named = whole
      ? command.name === lower
      : command.name.startsWith(lower);
    if (command.args.every((arg) => arg.optional) && named) {
      bands.name.push({ line: `/${command.name}`, command, found: "name" });
    }
    const [arg] = command.args;
    if (!command.foundByValue || arg === undefined || command.args.length !== 1)
      continue;
    const provider = providerOf(arg.value, providers);
    const snapshot =
      provider !== undefined && "options" in provider
        ? (provider.options ?? [])
        : [];
    for (const option of mergeOptions(builtinOptions(arg.value), snapshot)) {
      const spelled = arg.rest ? option.value : quoteShellWord(option.value);
      const line = `/${command.name} ${spelled}`;
      const match = valueMatch(option.value, lower);
      if (match !== null) {
        const { found, from, to } = match;
        bands[found].push({
          line,
          command,
          option,
          found,
          match: { from, to },
        });
      } else if (!whole && hintBegins(option.hint, lower)) {
        bands.hint.push({ line, command, option, found: "hint" });
      }
    }
  }
  return [...bands.name, ...bands.value, ...bands.word, ...bands.hint];
}

/**
 * The offered rows in two bands: `matched`, the rows of the sources the
 * caret is really on, and `rest`, everything else — the full list of keys
 * after a space, say — which is still shown, because that is how the syntax
 * is discovered, but waits below. `orderRows` puts the submit row between
 * them; a box with no submit row shows them one after the other, and still
 * tells them apart, as only a matched completion is worth taking unaimed.
 *
 * `limit` is spent here rather than inside each source, so that a source
 * added later lands in the same budget without having to remember one. The
 * matched rows spend it first — they are what the reader is completing — and
 * whatever is left goes to the rest.
 *
 * A source marked `yields` waits for both of those to be served and takes
 * only the remainder. History is the one that does in `QueryBox`: a
 * completion or a jump answers the string being typed right now, history
 * answers what was searched before, and the keys are the only place the
 * syntax can be discovered — so history is what gives way when the panel is
 * full.
 */
export function bandRows<Row>(
  results: readonly SourceResult<Row>[],
  limit = 20,
): { matched: Row[]; rest: Row[] } {
  const band = (yields: boolean, matched: boolean) =>
    results
      .filter((r) => (r.yields ?? false) === yields && r.matched === matched)
      .flatMap((r) => r.rows);

  const firmMatched = band(false, true);
  const firmRest = band(false, false);
  const room = Math.max(0, limit - firmMatched.length - firmRest.length);
  const softMatched = band(true, true).slice(0, room);
  const softRest = band(true, false).slice(0, room - softMatched.length);

  const matched = [...firmMatched, ...softMatched].slice(0, limit);
  const rest = [...firmRest, ...softRest].slice(0, limit - matched.length);
  return { matched, rest };
}

/**
 * The offered rows, in order: **the submit row is first** unless something
 * is genuinely being completed. It goes between `bandRows`' two bands, and
 * `limit` never spends it.
 *
 * The reader is typing a query, not filling in a form. Putting a completion
 * above the submit row means Enter submits something they did not ask for,
 * and the only evidence that they wanted one is that what they typed
 * actually prefixes something.
 */
export function orderRows<Row>(
  results: readonly SourceResult<Row>[],
  submit: Row,
  limit = 20,
): Row[] {
  const { matched, rest } = bandRows(results, limit);
  return [...matched, submit, ...rest];
}
