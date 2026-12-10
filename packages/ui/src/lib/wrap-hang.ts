import type { CSSProperties } from "react";

// A wrapped line's continuation rows hang 2ch past the line's own
// indentation, behind a faint ↳: at the indentation alone they read as new
// statements, and at 2ch alone, in code indented two spaces a level, as
// statements nested one level in (UI-251). `@orz/ui-code`'s blocks and
// `@orz/ui-codemirror`'s code editor draw their long lines by these, so a
// file reads the same whether it is being edited or read.

/**
 * Where the leading whitespace of `line` ends, as a CSS length, or null when
 * it has none. `tab` is one tab stop's width as a CSS expression: the caller
 * lays out tabs, so it alone knows their width (pierre reads it from a custom
 * property an app may set, an editor from its state).
 */
export function leadingIndent(line: string, tab: string): string | null {
  // A tab stop, once reached; tabs and spaces after it.
  let stop: string | null = null;
  let tabs = 0;
  let spaces = 0;
  const reach = () =>
    [
      stop,
      tabs > 0 ? `${tabs} * ${tab}` : null,
      spaces > 0 ? `${spaces}ch` : null,
    ]
      .filter((part) => part !== null)
      .join(" + ");
  for (const char of line) {
    if (char === " ") spaces++;
    else if (char !== "\t") break;
    else if (spaces === 0) tabs++;
    // A tab after spaces runs on to the next stop past them.
    else {
      stop = `round(up, ${reach()} + 0.5ch, ${tab})`;
      tabs = 0;
      spaces = 0;
    }
  }
  if (stop === null && tabs === 0 && spaces === 0) return null;
  return `calc(${reach()})`;
}

/**
 * How far a line indented `indent` hangs its continuation rows: 2ch past the
 * indentation, capped at `cap` so that on a narrow screen a deeply indented
 * line keeps room for its continuation; past the cap the ↳ alone says what
 * the row is. The cap is half the line's text width, which only the caller
 * can write: a percentage means another box to each property that takes one
 * (`text-indent` the line's own text width, an absolute box the padding box
 * around it), and an editor that pads its lines measures the width instead.
 */
export function hangLength(indent: string, cap: string): string {
  return `min(calc(${indent} + 2ch), ${cap})`;
}

// One 1ch-by-1lh cell per row, the arrow standing on the text's baseline.
const ARROW = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 20'%3E%3Cpath d='M2 5v5.5h6M5.5 8l2.5 2.5-2.5 2.5' fill='none' stroke='black' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`;

/**
 * The ↳ down a line's continuation rows, from its second row to its last, on
 * a box the line positions; the caller sets its `left`, a ch-wide column 2ch
 * before where the rows hang. A mask over the text colour, faint on any row
 * tint, and nothing a selection copies or a screen reader reads.
 */
export const WRAP_MARKER = {
  position: "absolute",
  top: "1lh",
  bottom: 0,
  width: "1ch",
  backgroundColor: "color-mix(in srgb, currentColor 30%, transparent)",
  maskImage: ARROW,
  maskSize: "1ch 1lh",
  maskRepeat: "repeat-y",
  pointerEvents: "none",
} satisfies CSSProperties;

/**
 * The marker under forced colours, which would paint its background in the
 * page's own background and hide it.
 */
export const WRAP_MARKER_FORCED = {
  forcedColorAdjust: "none",
  backgroundColor: "GrayText",
} satisfies CSSProperties;
