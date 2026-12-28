import "#base/matched-text.css";
import "#look/matched-text.css";
import { isolates } from "../lib/bidi.ts";
import { partClass, slotOf } from "../names/index.ts";

/** Case-folded, with diacritics dropped, so `frappe` finds `Frappé`. */
function fold(text: string): string {
  // A final sigma lowers to ς only at a word's end, which a single character
  // folded on its own never is; σ for both keeps a text matching itself.
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ς/g, "σ");
}

/**
 * Where `query` occurs in `text`, folded as above, as a range of `text`'s own
 * indices; `null` when it does not. An empty query matches at 0 with nothing
 * to mark.
 */
export function matchText(
  text: string,
  query: string,
): { start: number; end: number } | null {
  const needle = fold(query);
  if (needle === "") return { start: 0, end: 0 };
  // Folding changes lengths (é is one unit, then two, then one), so each
  // folded unit remembers the source character it came from.
  let folded = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let at = 0;
  for (const char of text) {
    const part = fold(char);
    if (part === "" && ends.length > 0) {
      // A combining mark already in the source joins its base letter's range.
      ends[ends.length - 1] = at + char.length;
    }
    for (let i = 0; i < part.length; i++) {
      starts.push(at);
      ends.push(at + char.length);
    }
    folded += part;
    at += char.length;
  }
  const hit = folded.indexOf(needle);
  if (hit < 0) return null;
  return {
    start: starts[hit] as number,
    end: ends[hit + needle.length - 1] as number,
  };
}

/**
 * `text`, with the part `query` matched in a `<mark>`. One element, so a
 * flex row lays it out as one item rather than three.
 */
export function MatchedText({ text, query }: { text: string; query: string }) {
  const range = matchText(text, query);
  const own = {
    className: partClass("matched-text"),
    "data-apart": isolates(text) ? "" : undefined,
  };
  if (!range || range.start === range.end) return <span {...own}>{text}</span>;
  return (
    <span {...own}>
      {text.slice(0, range.start)}
      <mark
        data-slot={slotOf("matched-text-mark")}
        className={partClass("matched-text-mark")}
      >
        {text.slice(range.start, range.end)}
      </mark>
      {text.slice(range.end)}
    </span>
  );
}
