import {
  type CommandRegistry,
  type CompiledQuerySchema,
  providerOf,
  type QueryPart,
  type QueryValue,
  recognizeCommandLine,
  type ShellWord,
  shellWords,
  type ValueProviders,
  type ValueVerdict,
  valueVerdict,
  worstVerdict,
} from "@orz/query";
import type { ReactNode } from "react";

/**
 * Every span carries colour and nothing else — no `padding`, no `margin`, no
 * `border`. This markup is painted behind a transparent input and has to
 * measure identically to the input's own text; anything that adds width slides
 * the caret off the character it is standing on. It is also why a qualifier
 * cannot be a rounded chip here, and why GitHub's own measures at `padding: 0`.
 */
const KEY_CLASS = "text-primary";
const PUNCT_CLASS = "text-muted-foreground";
/**
 * A special value (`@me`, `none`) is a valid one that stands for something
 * the app resolves, so it keeps the valid tint and adds an abbreviation's
 * dotted underline. A tint of its own cannot tell it apart: a theme has no
 * second accent, a primary-based tint reads as valid where primary is grey,
 * and a fixed hue reads as valid where primary is that hue.
 */
const VALUE_CLASS: Record<ValueVerdict, string> = {
  valid: "text-foreground bg-primary/12 rounded-[min(var(--radius-item),3px)]",
  special:
    "text-foreground bg-primary/12 rounded-[min(var(--radius-item),3px)] underline decoration-dotted decoration-[1.5px] underline-offset-3",
  invalid: "text-warning underline decoration-wavy",
  unknown:
    "text-foreground bg-primary/12 rounded-[min(var(--radius-item),3px)]",
};

// Each piece's slot travels with its class, spelled out here, where the probe's
// tools read a module's slots (scripts/story-lists.ts).
type SpanProps = { "data-slot": string; className: string };
const KEY: SpanProps = {
  "data-slot": "query-highlight-key",
  className: KEY_CLASS,
};
const PUNCT: SpanProps = {
  "data-slot": "query-highlight-punct",
  className: PUNCT_CLASS,
};
const valueProps = (verdict: ValueVerdict): SpanProps => ({
  "data-slot": "query-highlight-value",
  className: VALUE_CLASS[verdict],
});

type Filter = Extract<QueryPart, { kind: "filter" }>;

/**
 * One verdict for the whole value: a brace group paints as its worst
 * expansion, so one bad alternative is not hidden by its good neighbours.
 * Empty alternatives (`{,a}`) are skipped, as the server never sees them.
 */
function verdictOf(
  schema: CompiledQuerySchema,
  key: string,
  value: QueryValue,
  providers: ValueProviders,
): ValueVerdict {
  if (value.error !== undefined) return "invalid";
  const spec = schema.qualifiers[key]?.value;
  if (spec === undefined) return "valid";
  const provider = providerOf(spec, providers);
  const verdicts = value.expanded
    .filter((v) => v !== "")
    .map((v) => valueVerdict(spec, v, provider));
  return worstVerdict(verdicts) ?? "valid";
}

/** Offsets of the quotes and backslashes a shell word spends on quoting. */
function quotingOffsets(word: ShellWord, raw: string): Set<number> {
  const at = new Set<number>();
  const char = (i: number) => raw[i - word.start];
  for (const segment of word.segments) {
    if (segment.quoted === "escape") {
      at.add(segment.start);
    } else if (segment.quoted === "single") {
      at.add(segment.start);
      if (segment.end - segment.start > 1 && char(segment.end - 1) === "'") {
        at.add(segment.end - 1);
      }
    } else if (segment.quoted === "double") {
      at.add(segment.start);
      for (let i = segment.start + 1; i < segment.end; i += 1) {
        const c = char(i);
        if (c === "\\" && (char(i + 1) === '"' || char(i + 1) === "\\")) {
          at.add(i);
          i += 1;
        } else if (c === '"') {
          at.add(i);
        }
      }
    }
  }
  return at;
}

/**
 * A shell-mode value's own characters, with its quoting muted like the rest
 * of the punctuation. These sit inside the value's span, so the background
 * and underline still run under the whole value.
 */
function shellValueChildren(raw: string, value: QueryValue): ReactNode {
  const word = shellWords(value.raw, value.start)[0];
  if (word === undefined) return value.raw;
  const punct = quotingOffsets(word, value.raw);
  if (punct.size === 0) return value.raw;
  const out: ReactNode[] = [];
  let at = value.start;
  while (at < value.end) {
    const muted = punct.has(at);
    let end = at + 1;
    while (end < value.end && punct.has(end) === muted) end += 1;
    out.push(
      <span key={at} {...(muted ? PUNCT : undefined)}>
        {raw.slice(at, end)}
      </span>,
    );
    at = end;
  }
  return out;
}

function valueSpans(
  part: Filter,
  raw: string,
  schema: CompiledQuerySchema,
  providers: ValueProviders,
): ReactNode[] {
  const out: ReactNode[] = [];
  // The head is `-?key:`; the tail after the last value is whatever commas
  // and half-typed characters follow it. Walking offsets rather than
  // re-joining is what keeps this a faithful copy of the input's own text.
  let at = part.start;
  const push = (
    end: number,
    props?: SpanProps,
    key?: string,
    children?: ReactNode,
  ) => {
    if (end <= at) return;
    out.push(
      <span key={key ?? `t${at}`} {...props}>
        {children ?? raw.slice(at, end)}
      </span>,
    );
    at = end;
  };
  push(part.keyStart, PUNCT, `neg${part.start}`);
  push(part.keyEnd, KEY, `key${part.start}`);
  for (const value of part.values) {
    push(value.start, PUNCT, `sep${value.start}`);
    push(
      value.end,
      valueProps(verdictOf(schema, part.key, value, providers)),
      `val${value.start}`,
      schema.escapes === "shell" ? shellValueChildren(raw, value) : undefined,
    );
  }
  push(part.end, PUNCT, `tail${part.start}`);
  return out;
}

/**
 * The parsed query as spans, for the mirror layer behind the input. A pure
 * function of the parts, so it is the same string the input holds — never a
 * re-tokenization that could disagree with it.
 *
 * Values are coloured by their verdict against `providers`. A provider that
 * has not loaded yet leaves its values `unknown`, which paints as valid:
 * flashing every value amber and back as the list arrives is worse than
 * being briefly quiet.
 */
export function highlightQuery(
  text: string,
  parts: readonly QueryPart[],
  schema: CompiledQuerySchema,
  providers: ValueProviders = {},
): ReactNode[] {
  const out: ReactNode[] = [];
  for (const part of parts) {
    if (part.kind === "filter") {
      out.push(...valueSpans(part, text, schema, providers));
    } else {
      out.push(
        <span key={`p${part.start}`}>{text.slice(part.start, part.end)}</span>,
      );
    }
  }
  return out;
}

/** A known command's name at the start of a line, with what follows it. */
const COMMAND_NAME = /^\/([a-z0-9-]+)(?=[ \t]|$)/;

/**
 * A command line as spans, in the query's colours: the command's name as a
 * key, each argument as a value of its verdict (`recognizeCommandLine`'s), so
 * one that names nothing is drawn as a wrong value is. A known name whose
 * arguments are not all there yet, or are too many, is drawn as a name with
 * the rest left plain. Null for a line that names no command, which then
 * reads as the query it is.
 */
export function highlightCommand<T>(
  text: string,
  registry: CommandRegistry<T>,
  providers: ValueProviders = {},
): ReactNode[] | null {
  const head = COMMAND_NAME.exec(text);
  if (head === null || !registry.byName.has(head[1] as string)) return null;
  const out: ReactNode[] = [];
  let at = 0;
  const push = (end: number, props?: SpanProps) => {
    if (end <= at) return;
    out.push(
      <span key={at} {...props}>
        {text.slice(at, end)}
      </span>,
    );
    at = end;
  };
  push(head[0].length, KEY);
  const recognized = recognizeCommandLine(text, registry, providers);
  for (const [i, word] of (recognized?.words ?? []).entries()) {
    push(word.start);
    push(word.end, valueProps(recognized?.verdicts[i] ?? "valid"));
  }
  push(text.length);
  return out;
}
