import { Facet } from "@codemirror/state";

export type EscapeMarkdownOptions = {
  /**
   * Whether a line, as written, would run as a command where the text is
   * sent: its leading `/` is escaped too, so it stays a line of text.
   */
  command?: (line: string) => boolean;
};

/**
 * Whether the editor reads a line as a command, for a paste to escape with:
 * `commandDecoration` provides it, from the registry it highlights with.
 */
export const commandLineTest = Facet.define<
  (line: string) => boolean,
  (line: string) => boolean
>({
  combine: (tests) => (line) => tests.some((test) => test(line)),
});

/** As CommonMark, and micromark, which `@orz/ui-markdown` parses with, class them. */
const WHITESPACE = /\s/u;
const PUNCTUATION = /[\p{P}\p{S}]/u;
const ASCII_PUNCTUATION = /[!-/:-@[-`{-~]/;
const ASCII_ALPHA = /[A-Za-z]/;
const ATEXT = /[A-Za-z0-9._+-]/;

type Side = "space" | "punct" | "other";

function sideOf(char: string | undefined): Side {
  if (char === undefined || WHITESPACE.test(char)) return "space";
  return PUNCTUATION.test(char) ? "punct" : "other";
}

/** The whole character before `i`, a surrogate pair included. */
function charBefore(line: string, i: number): string | undefined {
  if (i <= 0) return undefined;
  const code = line.charCodeAt(i - 1);
  return code >= 0xdc00 && code <= 0xdfff && i >= 2
    ? line.slice(i - 2, i)
    : line[i - 1];
}

function charAt(line: string, i: number): string | undefined {
  const code = line.codePointAt(i);
  return code === undefined ? undefined : String.fromCodePoint(code);
}

/**
 * Whether a run of `*`, `_` or `~` could open or close emphasis (or, for
 * `~`, a strikethrough), by CommonMark's flanking rules. Whether it finds a
 * partner is left out: the text it lands in may hold one.
 */
function delimits(marker: string, before: Side, after: Side): boolean {
  const left = after !== "space" && (after !== "punct" || before !== "other");
  const right = before !== "space" && (before !== "punct" || after !== "other");
  if (marker !== "_") return left || right;
  return (
    (left && (!right || before === "punct")) ||
    (right && (!left || after === "punct"))
  );
}

const NAMED_REFERENCE = /&[A-Za-z]+;/y;

/**
 * Where a run of trailing punctuation from `i` ends, when it reaches
 * whitespace, `<` or the end of the line, and so is left off a literal link
 * as GFM leaves it; -1 when the link goes on past it.
 */
function trailEnd(line: string, i: number): number {
  let at = i;
  for (;;) {
    const char = line[at];
    if (char === undefined || char === "<" || WHITESPACE.test(char)) {
      return at;
    }
    if (`!"')*,.:;?_~`.includes(char)) {
      at++;
    } else if (char === "&") {
      NAMED_REFERENCE.lastIndex = at;
      if (!NAMED_REFERENCE.test(line)) return -1;
      at = NAMED_REFERENCE.lastIndex;
    } else if (char === "]") {
      at++;
      const next = line[at];
      if (next === undefined || next === "(" || next === "[") return at;
      if (WHITESPACE.test(next)) return at;
    } else {
      return -1;
    }
  }
}

/**
 * A literal link's extent, and how far past it no backslash may go: one in
 * the punctuation after an address, or before the `<` that ends it, would
 * make that punctuation part of the address, the backslash with it.
 */
type Link = { end: number; bare: number };

/** Where the domain and path of an address starting at `i` end. */
function pathEnd(line: string, i: number): Link {
  let open = 0;
  let close = 0;
  let at = i;
  for (; at < line.length; at++) {
    const char = line[at] as string;
    if (WHITESPACE.test(char)) break;
    if (char === "(") open++;
    else if (char === ")" && close < open) close++;
    else if (`!"&')*,.:;<?]_~`.includes(char)) {
      const trail = trailEnd(line, at);
      if (trail !== -1) {
        return { end: at, bare: line[trail] === "<" ? trail + 1 : trail };
      }
      if (char === ")") close++;
    }
  }
  return { end: at, bare: at };
}

/**
 * Where the domain of an address starting at `i` ends, and whether GFM
 * takes it: not when empty, or with `_` in its last two parts.
 */
function domainOf(line: string, i: number): { end: number; valid: boolean } {
  let underscore = false;
  let underscoreBefore = false;
  let at = i;
  for (; at < line.length; at++) {
    const char = line[at] as string;
    if (char === "." || char === "_") {
      if (trailEnd(line, at) !== -1) break;
      if (char === "_") underscore = true;
      else {
        underscoreBefore = underscore;
        underscore = false;
      }
    } else if (
      sideOf(char) === "space" ||
      (char !== "-" && sideOf(char) === "punct")
    ) {
      break;
    }
  }
  return { end: at, valid: at > i && !underscore && !underscoreBefore };
}

/**
 * The literal link GFM finds at `i` (an email address, `https://…`,
 * `www.…`, tried in that order as micromark tries them), or null for none.
 */
function linkAt(line: string, i: number): Link | null {
  if (!ATEXT.test(line[i] ?? "")) return null;
  const before = line[i - 1];
  if (before !== "/" && (before === undefined || !ATEXT.test(before))) {
    EMAIL.lastIndex = i;
    const email = EMAIL.exec(line)?.[0];
    const domain = email?.slice(email.indexOf("@") + 1);
    if (
      email !== undefined &&
      domain?.includes(".") &&
      ASCII_ALPHA.test(email.at(-1) ?? "")
    ) {
      // An address takes no punctuation but a dot, so a backslash can
      // follow it.
      return { end: i + email.length, bare: i + email.length };
    }
  }
  const rest = line.slice(i, i + 8);
  const prefix =
    (before === undefined || !ASCII_ALPHA.test(before)
      ? /^https?:\/\//i.exec(rest)?.[0]
      : undefined) ??
    (before === undefined || /[\s(*_[\]~]/.test(before)
      ? /^www\./i.exec(rest)?.[0]
      : undefined);
  if (prefix === undefined) return null;
  const domain = domainOf(line, i + prefix.length);
  // A backslash inside a domain GFM turns down would cut it where one it
  // takes ends, and the rest would join the link.
  if (!domain.valid) return { end: domain.end, bare: domain.end };
  return pathEnd(line, domain.end);
}

const EMAIL = /[A-Za-z0-9._+-]+@(?:[A-Za-z0-9_-]|\.(?=[A-Za-z0-9]))+/y;

function columnsOf(indent: string): number {
  let columns = 0;
  for (const char of indent) {
    columns = char === "\t" ? columns - (columns % 4) + 4 : columns + 1;
  }
  return columns;
}

const TABLE_DELIMITER_ROW =
  /^\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

/**
 * Where a line could start a block of Markdown's own (a quote, a heading, a
 * list, a rule, a fence, a table): the offsets in `rest`, the line after its
 * indentation, that need a backslash.
 */
function blockEscapes(rest: string): number[] {
  if (/^>/.test(rest)) return [0];
  if (/^#{1,6}(?=[ \t]|$)/.test(rest)) return [0];
  if (/^[-+*](?=[ \t]|$)/.test(rest)) return [0];
  const ordered = /^\d{1,9}(?=[.)](?:[ \t]|$))/.exec(rest);
  if (ordered !== null) return [ordered[0].length];
  // A rule, the underline of a heading, a TOML front matter's fence.
  if (/^([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(rest)) return [0];
  if (/^(?:=+|-+|\+\+\+)[ \t]*$/.test(rest)) return [0];
  const fence = /^(?:`{3,}|~{3,})/.exec(rest);
  if (fence !== null) return [...fence[0]].map((_, i) => i);
  if (TABLE_DELIMITER_ROW.test(rest)) {
    const pipe = rest.indexOf("|");
    if (pipe !== -1) return [pipe];
    if (rest.includes(":")) return [0];
  }
  return [];
}

/** Where an angle bracket opens HTML, or an autolink, by CommonMark. */
const OPENS_TAG = /<(?:[A-Za-z/!?]|[^\s<>]+@[^\s<>]+>)/y;
const CHARACTER_REFERENCE =
  /&(?:#\d{1,7}|#[xX][\dA-Fa-f]{1,6}|[A-Za-z][A-Za-z\d]{0,31});/y;

function matchesAt(pattern: RegExp, line: string, i: number): boolean {
  pattern.lastIndex = i;
  return pattern.test(line);
}

/**
 * `text` with a backslash before each character Markdown would read as
 * syntax, and before nothing else: drawn by a CommonMark and GFM renderer,
 * with single newlines as breaks, it shows the characters it was given,
 * line for line. Words such as `snake_case_name`, `#12` or a link's address
 * keep their source as written, so a search for them still finds them, and
 * an address is still drawn as a link.
 *
 * Markdown draws no indentation, and four columns of it after a blank line
 * open a code block, so a line that could open one loses its indentation.
 */
export function escapeMarkdown(
  text: string,
  { command }: EscapeMarkdownOptions = {},
): string {
  const parts = text.split(/(\r\n?|\n)/);
  let out = "";
  let blankBefore = true;
  // Brackets still open in this paragraph: a literal link inside one is not
  // one, and a `](` only makes a link after one. A `]:` makes a definition
  // of a paragraph that opens with its bracket, or of a footnote's line.
  let open = 0;
  let defines = false;
  for (const [index, line] of parts.entries()) {
    if (index % 2 === 1) {
      out += line;
      continue;
    }
    const indent = /^[ \t]*/.exec(line)?.[0] ?? "";
    const blank = indent.length === line.length;
    const start = blankBefore && columnsOf(indent) >= 4 ? indent.length : 0;
    if (blank) open = 0;
    else if (blankBefore) defines = /^ {0,3}\[/.test(line.slice(start));
    if (/^ {0,3}\[\^/.test(line.slice(start))) defines = true;
    blankBefore = blank;
    const escaped = new Set<number>(
      blockEscapes(line.slice(indent.length)).map((i) => i + indent.length),
    );
    if (command?.(line)) escaped.add(0);

    // What a link leaves bare goes without a backslash: a delimiter there
    // can only close, and a `]` there has nothing open.
    let bare = -1;
    for (let i = 0; i < line.length; i++) {
      const char = line[i] as string;
      if (open === 0) {
        const link = linkAt(line, i);
        if (link !== null) {
          bare = link.bare;
          i = link.end - 1;
          continue;
        }
      }
      const afterLink = i < bare;
      switch (char) {
        case "\\":
          if (
            i === line.length - 1 ||
            ASCII_PUNCTUATION.test(line[i + 1] ?? "")
          ) {
            escaped.add(i);
          }
          break;
        case "`":
          escaped.add(i);
          break;
        case "<":
          if (!afterLink && matchesAt(OPENS_TAG, line, i)) escaped.add(i);
          break;
        case "&":
          if (!afterLink && matchesAt(CHARACTER_REFERENCE, line, i))
            escaped.add(i);
          break;
        case "[":
          open++;
          break;
        case "]": {
          const next = line[i + 1];
          const links =
            next === "(" || next === "[" || (next === ":" && defines);
          if (open > 0 && links) escaped.add(i);
          else if (open > 0) open--;
          break;
        }
        case "*":
        case "_":
        case "~": {
          let end = i;
          while (line[end + 1] === char) end++;
          const before = sideOf(charBefore(line, i));
          const after = sideOf(charAt(line, end + 1));
          if (!afterLink && delimits(char, before, after)) {
            for (let j = i; j <= end; j++) escaped.add(j);
          }
          i = end;
          break;
        }
      }
    }

    for (let i = start; i < line.length; i++) {
      if (escaped.has(i)) out += "\\";
      out += line[i];
    }
  }
  return out;
}
