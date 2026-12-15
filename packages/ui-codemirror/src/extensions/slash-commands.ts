import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  startCompletion,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import {
  type Extension,
  type Range,
  StateEffect,
  StateField,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import {
  type CommandDef,
  type CommandRegistry,
  type CompletionSlot,
  commandCompletionSlot,
  commandLinesOf,
  commandsForWord,
  filterOptions,
  mergeOptions,
  providerOf,
  quoteArgument,
  recognizeCommandLine,
  slotValues,
  type ValueOption,
  type ValueProviders,
  type ValueSpec,
  type ValueVerdict,
  type WordCommand,
} from "@orz/query";
import { commandLineRows } from "../lib/command-lines.ts";
import { inCodeContext } from "./code-context.ts";
import { commandLineTest } from "./escape-markdown.ts";

/**
 * The editor half of slash commands (T-161): a panel to type them with, and
 * a highlight so a recognized command line is visibly different from prose.
 * Neither decides anything — `@orz/query`'s command parser is the single
 * verdict on what a line means, and it runs again at submit time on the
 * same text. A word after the slash finds a command by its name, and the
 * whole line of a command marked `foundByValue` by its value (`/urg` →
 * `/label urgent`), as `commandsForWord` finds it.
 *
 * The registry and the value providers are usually built from data that
 * loads asynchronously, so they come in through getters: rebuilding the
 * extension whenever they change would reconfigure the editor mid-typing
 * and close whatever panel was open.
 */

type ArgumentSlot = Extract<CompletionSlot, { kind: "argument" }>;

/**
 * Where an argument row's value came from: the option as its provider gave
 * it (or as the spec spells an enum value or a special), and the command,
 * which of its arguments, and that argument's spec. An app knows its options
 * by `spec.source`, and draws them from whatever else it put on them.
 */
export type CommandArgument = {
  option: ValueOption;
  /** The command's name, without its slash. */
  command: string;
  /** Which of the command's arguments, from 0. */
  index: number;
  spec: ValueSpec;
};

export type CommandCompletionOptions = {
  /**
   * Called once for each argument row, after its label, detail, boost and
   * apply are set, and once for the value of each whole line a word after
   * the slash finds (`/urg` → `/label urgent`), so an app can draw the value
   * as it does elsewhere (a status as its pill, a person with their avatar);
   * a whole line's stands after its command. Return the row itself, after
   * recording it for `completionWith`'s `optionClass` and `addToOptions` to
   * read, or a new row that keeps its `label` and `apply`. Never called for
   * a command's name or for the row that ends a command.
   */
  argumentOption?: (
    completion: Completion,
    argument: CommandArgument,
  ) => Completion;
};

/** The whole line up to the cursor, which is all a command can occupy. */
function lineBefore(context: CompletionContext): {
  text: string;
  from: number;
} {
  const line = context.state.doc.lineAt(context.pos);
  return {
    text: line.text.slice(0, context.pos - line.from),
    from: line.from,
  };
}

/** The end of the word `pos` stands in or at the end of, on its line. */
function wordEnd(view: EditorView, pos: number): number {
  const line = view.state.doc.lineAt(pos);
  return (
    pos + (/^\S*/.exec(line.text.slice(pos - line.from))?.[0] ?? "").length
  );
}

/** What a word after the slash can still be the start of a name with. */
const COMMAND_WORD = /^[a-z0-9-]*$/;

function firstLevelOption<T>(command: CommandDef<T>): Completion {
  return {
    label: `/${command.name}`,
    detail: command.detail,
    type: "command",
    apply: (view, _completion, from, to) => {
      // The whole word goes, not only what is before the cursor: picked with
      // the cursor inside `/bloc|ed`, the `ed` would be pushed down onto the
      // next line.
      const end = wordEnd(view, to);
      // A trailing space for the argument, then straight into the second
      // level — picking `/label` without a label is never the whole intent.
      // A command that takes no argument cannot be followed by anything on
      // this line, so the newline is completed along with it and the cursor
      // lands where the prose starts.
      const takesNone = command.args.length === 0;
      const spaced = /^[ \t]/.test(view.state.sliceDoc(end, end + 1));
      const insert = takesNone
        ? `/${command.name}\n`
        : spaced
          ? `/${command.name}`
          : `/${command.name} `;
      view.dispatch({
        changes: { from, to: end, insert },
        selection: { anchor: from + insert.length + (spaced ? 1 : 0) },
      });
      if (!takesNone) startCompletion(view);
    },
  };
}

/**
 * A whole line a word after the slash finds (`/urg` → `/label urgent`): its
 * label is the line, so CodeMirror's own filter keeps it, and its value is
 * what it shows, drawn by `argumentOption` after the command that
 * `completionWith` sets before it. Taking it writes the line and its
 * newline over the word, as a command that takes no argument does.
 */
function wholeLine<T>(
  found: WordCommand<T>,
  option: ValueOption,
  spec: ValueSpec,
  boost: number | undefined,
  argumentOption: CommandCompletionOptions["argumentOption"],
): Completion {
  const row: Completion = {
    label: found.line,
    displayLabel: option.value,
    ...(option.hint === undefined ? {} : { detail: option.hint }),
    type: "command",
    ...(boost === undefined ? {} : { boost }),
    apply: (view, _completion, from, to) => {
      const insert = `${found.line}\n`;
      view.dispatch({
        changes: { from, to: wordEnd(view, to), insert },
        selection: { anchor: from + insert.length },
      });
    },
  };
  const drawn =
    argumentOption === undefined
      ? row
      : argumentOption(row, {
          option,
          command: found.command.name,
          index: 0,
          spec,
        });
  commandLineRows.set(drawn, `/${found.command.name}`);
  return drawn;
}

/**
 * The first level: the commands whose names the word could start, which
 * CodeMirror filters and ranks as it does any row, then the whole lines the
 * word finds by a value, in the order `commandsForWord` gives. A word no
 * name could start (`/URG`, `/area:w`, `/紧急`) offers the whole lines alone,
 * unfiltered.
 */
function firstLevelResult<T>(
  registry: CommandRegistry<T>,
  typed: string,
  lineFrom: number,
  providers: ValueProviders | undefined,
  argumentOption: CommandCompletionOptions["argumentOption"],
): CompletionResult | null {
  const named = COMMAND_WORD.test(typed);
  const found = commandsForWord(registry, typed, providers).filter(
    (f) => f.found === "value" || f.found === "word",
  );
  if (!named && found.length === 0) return null;
  const matches = new Map<Completion, readonly number[]>();
  const lines: Completion[] = [];
  for (const [i, f] of found.entries()) {
    const [arg] = f.command.args;
    if (f.option === undefined || arg === undefined) continue;
    // CodeMirror ranks a row by its match score plus its boost, and the
    // score never falls below -2100 less the label's length, so a step of
    // 100000 puts every line after every name, in the order given.
    // CodeMirror's documentation keeps boost within -99 to 99, but its code
    // sets no bound, and steps its own sections 100000 apart.
    const boost = named ? -100000 * (i + 1) : undefined;
    const row = wholeLine(f, f.option, arg.value, boost, argumentOption);
    if (f.match !== undefined) matches.set(row, [f.match.from, f.match.to]);
    lines.push(row);
  }
  return {
    from: lineFrom,
    options: named
      ? [...registry.commands.map(firstLevelOption), ...lines]
      : lines,
    // What the word matched in a line's value, which is what the row shows.
    getMatch: (option) => matches.get(option) ?? [],
    ...(named ? {} : { filter: false }),
  };
}

/**
 * Accepting a non-final argument inserts a space and reopens the panel for
 * the next one; the final one inserts nothing more. Inside a brace group the
 * group is still open, so neither happens.
 *
 * Where CodeMirror filters the rows itself, equal scores sort by label, so
 * statuses would come out Done, In Progress, Todo; the descending boost keeps
 * the order the provider gave, as a status menu has it. Boosts stop at -99.
 */
function argumentRow(
  slot: ArgumentSlot,
  lineFrom: number,
  option: ValueOption,
  index: number,
  argumentOption: CommandCompletionOptions["argumentOption"],
): Completion {
  const row: Completion = {
    label: option.value,
    ...(option.hint === undefined ? {} : { detail: option.hint }),
    type: "command",
    boost: Math.max(-99, -index),
    apply: (view, _completion, _from, to) => {
      const next = !slot.last && !slot.inBraces;
      const quoted = quoteArgument(slot, option.value);
      const insert = next ? `${quoted} ` : quoted;
      const from = lineFrom + slot.from;
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length },
      });
      if (next) startCompletion(view);
    },
  };
  return argumentOption === undefined
    ? row
    : argumentOption(row, {
        option,
        command: slot.command,
        index: slot.index,
        spec: slot.spec,
      });
}

/**
 * A command whose remaining arguments are all optional gets a first row that
 * ends it, so Enter lands on "I am done" rather than on whatever value
 * happens to sort first. Such a command is already complete, and its values
 * are often escalations (`/hide-all force`) — a key that reads as "newline"
 * elsewhere should not reach one. Type a character and this row is gone,
 * because the argument is no longer empty.
 */
const endOfCommand: Completion = {
  label: "↵",
  detail: "end of command",
  // Equal scores are ordered by label's localeCompare, so source order
  // counts for nothing: without the boost this row sorts after `force`
  // and the whole design inverts.
  boost: 1,
  apply: (view, _completion, from, to) => {
    view.dispatch({
      changes: { from, to, insert: "\n" },
      selection: { anchor: from + 1 },
    });
  },
};

/**
 * `fetched` rows are a search provider's answer for what was typed, offered
 * as they came; filtering them again could drop what the provider matched
 * by other means than a prefix.
 */
function argumentResult(
  slot: ArgumentSlot,
  line: { text: string; from: number },
  argumentOption: CommandCompletionOptions["argumentOption"],
  values: readonly ValueOption[],
  fetched?: readonly ValueOption[],
): CompletionResult | null {
  // CodeMirror filters against the document text, which is what was typed
  // only when no quote or escape stands in it. Past an opening quote the
  // text after it still is; anything else is filtered here instead.
  const source = line.text.slice(slot.from);
  const quote = !slot.rest && /^['"]/.test(source) ? 1 : 0;
  const literal = fetched === undefined && source.slice(quote) === slot.typed;
  const offered = literal
    ? values
    : mergeOptions(filterOptions(values, slot.typed), fetched ?? []);
  if (offered.length === 0) return null;
  const options = offered.map((o, index) =>
    argumentRow(slot, line.from, o, index, argumentOption),
  );
  const ends =
    slot.optional &&
    !slot.inBraces &&
    slot.typed === "" &&
    slot.from === slot.to;
  if (ends) options.unshift(endOfCommand);
  return {
    from: line.from + slot.from + (literal ? quote : 0),
    options,
    ...(literal ? {} : { filter: false }),
  };
}

/**
 * The slash panel: the commands a word after the slash names, then the
 * values of the argument the cursor is in. A whole line a word finds by its
 * value shows its command before the value only inside `completionWith`,
 * which draws it; under an `autocompletion` of an app's own, the row is its
 * value alone.
 */
export function commandCompletionSource<T>(
  getRegistry: () => CommandRegistry<T> | null,
  getProviders?: () => ValueProviders | null,
  { argumentOption }: CommandCompletionOptions = {},
): (
  context: CompletionContext,
) => CompletionResult | null | Promise<CompletionResult | null> {
  return (context) => {
    const registry = getRegistry();
    if (registry === null) return null;
    const line = lineBefore(context);
    if (!line.text.startsWith("/")) return null;
    if (inCodeContext(syntaxTree(context.state), context.pos)) return null;

    const slot = commandCompletionSlot(registry, line.text);
    const providers = getProviders?.() ?? undefined;
    if (slot?.kind === "command") {
      return firstLevelResult(
        registry,
        slot.typed,
        line.from,
        providers,
        argumentOption,
      );
    }
    if (slot?.kind !== "argument") return null;

    const provider = providerOf(slot.spec, providers);
    const values = slotValues(slot, provider);
    if (values !== "fetch")
      return argumentResult(slot, line, argumentOption, values);
    if (provider === undefined || !("search" in provider)) return null;

    // Another keystroke makes this answer stale before it arrives, so the
    // request is cancelled with it rather than left to finish unread.
    const controller = new AbortController();
    context.addEventListener("abort", () => controller.abort(), {
      onDocChange: true,
    });
    const builtins = slotValues(slot);
    if (builtins === "fetch") return null;
    return provider.search(slot.typed, controller.signal).then(
      (fetched) => {
        if (context.aborted || fetched.length === 0) return null;
        return argumentResult(slot, line, argumentOption, builtins, fetched);
      },
      // A failed search means no panel; typing the command must still work.
      () => null,
    );
  };
}

// A command is names and values, not prose: the browser's spell checker would
// draw its wave under a login or a label, where it reads as a broken line's.
// The attribute is per element, so prose lines around it stay checked.
const notProse = { spellcheck: "false" };
const commandLine = Decoration.line({
  class: "cm-command-line",
  attributes: notProse,
});
const brokenCommandLine = Decoration.line({
  class: "cm-command-line cm-command-line-broken",
  attributes: notProse,
});
const commandName = Decoration.mark({ class: "cm-command-name" });
/**
 * Where a broken line goes wrong when no argument names nothing: `compile`
 * turned the arguments down together, or a command that takes none has
 * nothing to act on here.
 */
const brokenPart = Decoration.mark({ class: "cm-command-broken" });
const argumentMark: Record<ValueVerdict, Decoration> = {
  valid: Decoration.mark({ class: "cm-command-arg" }),
  unknown: Decoration.mark({ class: "cm-command-arg" }),
  special: Decoration.mark({ class: "cm-command-arg cm-command-arg-special" }),
  invalid: Decoration.mark({ class: "cm-command-arg cm-command-arg-invalid" }),
};

type Span = { from: number; to: number };

/** Ends the wait: every line an edit touched is judged as it now stands. */
const settle = StateEffect.define<null>();

/**
 * What the document changed since it was last still, so a line being typed
 * is not called broken halfway through a word: `/label b` is on its way to
 * `/label bug`. Only the broken side waits; a line that reads as a working
 * command is drawn as one at once, so a fix shows the moment it is made.
 */
const edited = StateField.define<readonly Span[]>({
  create: () => [],
  update(spans, tr) {
    if (tr.effects.some((effect) => effect.is(settle))) return [];
    if (!tr.docChanged) return spans;
    const next = spans.map(({ from, to }) => ({
      from: tr.changes.mapPos(from, -1),
      to: tr.changes.mapPos(to, 1),
    }));
    tr.changes.iterChangedRanges((_fromA, _toA, from, to) => {
      next.push({ from, to });
    });
    next.sort((a, b) => a.from - b.from);
    const merged: Span[] = [];
    for (const span of next) {
      const last = merged.at(-1);
      if (last !== undefined && span.from <= last.to) {
        last.to = Math.max(last.to, span.to);
      } else {
        merged.push({ ...span });
      }
    }
    return merged;
  },
});

const touches = (spans: readonly Span[], from: number, to: number) =>
  spans.some((span) => span.from <= to && span.to >= from);

/**
 * Draws every recognized line an edit has held back from looking broken as
 * it now stands, at once, rather than when the draft has been still for
 * `brokenAfter`. Call it where the app judges the draft without waiting, at
 * send, so the editor shows the broken lines the app is reporting. True when
 * a line was held back.
 */
export function revealBrokenCommands(view: EditorView): boolean {
  if ((view.state.field(edited, false)?.length ?? 0) === 0) return false;
  view.dispatch({ effects: settle.of(null) });
  return true;
}

function commandDecorations<T>(
  view: EditorView,
  registry: CommandRegistry<T> | null,
  providers: ValueProviders | null,
): DecorationSet {
  if (registry === null) return Decoration.none;
  const doc = view.state.doc;
  const held = view.state.field(edited);
  const found = commandLinesOf(
    doc.toString(),
    registry,
    providers ?? undefined,
  );
  const marks: Range<Decoration>[] = [];
  for (const [index, recognized] of found) {
    const line = doc.line(index + 1);
    const broken =
      recognized.compiled === null && !touches(held, line.from, line.to);
    const nameEnd = line.from + 1 + recognized.command.name.length;
    marks.push(
      (broken ? brokenCommandLine : commandLine).range(line.from),
      commandName.range(line.from, nameEnd),
    );
    // One wave on a broken line, under the part to blame: an argument that
    // names nothing carries its own, so only a line without one gets this.
    if (broken && !recognized.verdicts.includes("invalid")) {
      const first = recognized.words[0];
      const last = recognized.words.at(-1);
      marks.push(
        first === undefined || last === undefined
          ? brokenPart.range(line.from, nameEnd)
          : brokenPart.range(line.from + first.start, line.from + last.end),
      );
    }
    for (const [i, word] of recognized.words.entries()) {
      const verdict = recognized.verdicts[i] ?? "valid";
      marks.push(
        argumentMark[
          verdict === "invalid" && !broken ? "unknown" : verdict
        ].range(line.from + word.start, line.from + word.end),
      );
    }
  }
  return Decoration.set(marks, true);
}

/**
 * Highlight for recognized command lines. Redrawn when the document changes,
 * when the wait for a still draft ends, and when the registry or the
 * providers finally arrive — the latter is why the plugin keeps the last ones
 * it saw rather than reading them once at construction.
 */
function commandHighlight<T>(
  getRegistry: () => CommandRegistry<T> | null,
  getProviders: () => ValueProviders | null,
  brokenAfter: number,
): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      #registry: CommandRegistry<T> | null;
      #providers: ValueProviders | null;
      #timer: ReturnType<typeof setTimeout> | undefined;

      constructor(view: EditorView) {
        this.#registry = getRegistry();
        this.#providers = getProviders();
        this.decorations = commandDecorations(
          view,
          this.#registry,
          this.#providers,
        );
      }

      update(update: ViewUpdate) {
        if (update.docChanged) this.#wait(update.view);
        const settled = update.transactions.some((tr) =>
          tr.effects.some((effect) => effect.is(settle)),
        );
        if (settled) clearTimeout(this.#timer);
        const registry = getRegistry();
        const providers = getProviders();
        if (
          !update.docChanged &&
          !settled &&
          registry === this.#registry &&
          providers === this.#providers
        ) {
          return;
        }
        this.#registry = registry;
        this.#providers = providers;
        this.decorations = commandDecorations(update.view, registry, providers);
      }

      #wait(view: EditorView) {
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => {
          // An input method composing a word past the wait is still typing
          // it, and redrawing the marks around its text can end the
          // composition early.
          if (view.composing) this.#wait(view);
          else revealBrokenCommands(view);
        }, brokenAfter);
      }

      destroy() {
        clearTimeout(this.#timer);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}

// The line itself carries no fill: a band across it reads as the selection,
// and the name's weight is what says the line is a command, as primary is
// the ink under the default palette and its colour alone would not. An
// argument draws as a value does in @orz/ui's highlightQuery, written out
// again here because a CodeMirror theme cannot use its classes, and the part
// of a broken line to blame as it draws a value that names nothing.
const commandTheme = EditorView.theme({
  ".cm-command-name": { color: "var(--primary)", fontWeight: "600" },
  ".cm-command-arg": {
    backgroundColor: "color-mix(in oklab, var(--primary) 12%, transparent)",
    borderRadius: "min(var(--radius-item), 3px)",
  },
  ".cm-command-arg-special": {
    textDecoration: "underline dotted",
    textDecorationThickness: "1.5px",
    textUnderlineOffset: "3px",
  },
  ".cm-command-arg-invalid, .cm-command-broken": {
    color: "var(--warning)",
    textDecoration: "underline wavy var(--warning)",
    textDecorationSkipInk: "none",
  },
  ".cm-command-arg-invalid, .cm-command-broken .cm-command-arg": {
    backgroundColor: "transparent",
  },
  // The wave is the line's one underline.
  ".cm-command-broken .cm-command-arg-special": { textDecoration: "none" },
});

export type CommandDecorationOptions = {
  /**
   * How long the draft must be still, in milliseconds, before a line an edit
   * touched is drawn broken. A line no edit has touched (a draft as it was
   * loaded, a value the providers have just ruled out) is drawn at once, and
   * so is a fix. Default 1000.
   */
  brokenAfter?: number;
};

/**
 * The highlight and theme half; the panel source is registered by the caller.
 * It also tells a paste's Escaped form which lines would run as commands:
 * those the registry reads as one, and every line that starts with `/`
 * while there is no registry yet.
 */
export function commandDecoration<T>(
  getRegistry: () => CommandRegistry<T> | null,
  getProviders: () => ValueProviders | null = () => null,
  { brokenAfter = 1000 }: CommandDecorationOptions = {},
): Extension {
  return [
    edited,
    commandHighlight(getRegistry, getProviders, brokenAfter),
    commandTheme,
    commandLineTest.of((line) => {
      const registry = getRegistry();
      if (registry === null) return line.startsWith("/");
      const providers = getProviders() ?? undefined;
      return recognizeCommandLine(line, registry, providers) !== null;
    }),
  ];
}
