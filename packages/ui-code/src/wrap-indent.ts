import {
  hangLength,
  leadingIndent,
  WRAP_MARKER,
  WRAP_MARKER_FORCED,
} from "@orz/ui/lib/wrap-hang";
import type { CSSProperties } from "react";

// pierre's lines hang their continuation rows by `@orz/ui`'s rule. They get
// it through `unsafeCSS` and a custom property set on each line after it
// renders, and the plain text drawn until pierre has takes the same values
// inline: the two must agree to the pixel, or the text jumps when the
// highlighting lands (UI-227).

/** Set on each line: how far its leading whitespace reaches, as a CSS length. */
const INDENT = "--orz-wrap-indent";

/** pierre's own tab stops, which the leading whitespace is laid out at. */
const TAB = "var(--diffs-tab-size, 2) * 1ch";

// pierre's [data-line] padding, at each end.
const PAD = "1ch";

// `text-indent` takes a percentage of the line's own text width, an absolute
// box one of the padding box around it.
const HANG = hangLength(`var(${INDENT}, 0ch)`, "50%");
const MARKER_LEFT = `calc(${PAD} + ${hangLength(`var(${INDENT}, 0ch)`, `calc((100% - 2 * ${PAD}) / 2)`)} - 2ch)`;

/** The line itself: `position` holds its marker, which pierre's lines already set. */
export const WRAP_LINE_STYLE = {
  display: "block",
  position: "relative",
  paddingInline: PAD,
  textIndent: `${HANG} hanging`,
} satisfies CSSProperties;

const { position, top, bottom, maskImage, ...marker } = WRAP_MARKER;

/**
 * The ↳ down the continuation rows, standing 2ch before where they hang, but for the picture of it,
 * which is a stylesheet's: written on every line of a text, the browser takes it for a picture of
 * its own each time, and 5,000 lines took two seconds more to style (`WrapMarker`).
 */
export const WRAP_MARKER_STYLE = {
  position,
  top,
  bottom,
  left: MARKER_LEFT,
  ...marker,
} satisfies CSSProperties;

/** The line style for `line`: its indentation, set as the custom property. */
export function wrapLineStyle(line: string): CSSProperties {
  const indent = leadingIndent(line, TAB);
  return indent === null
    ? WRAP_LINE_STYLE
    : ({ ...WRAP_LINE_STYLE, [INDENT]: indent } as CSSProperties);
}

const kebab = (name: string) =>
  name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const declarations = (style: CSSProperties) =>
  Object.entries(style)
    .map(([name, value]) => `${kebab(name)}: ${value};`)
    .join(" ");

/**
 * The same, for pierre's shadow root, where its lines already have their
 * block, position and padding. pierre also keeps a scroll bar's gutter, which
 * in Firefox, where bars take room, narrows the lines by a bar down their side
 * that never comes: a line then wrapped a few characters before its plain text.
 */
export const WRAP_INDENT_CSS = `
[data-overflow=wrap] [data-code] { scrollbar-gutter: auto; }
[data-overflow=wrap] [data-line] { text-indent: ${WRAP_LINE_STYLE.textIndent}; }
[data-overflow=wrap] [data-line]::after { content: ""; ${declarations({ ...WRAP_MARKER_STYLE, maskImage })} }
@media (forced-colors: active) {
  [data-overflow=wrap] [data-line]::after { ${declarations(WRAP_MARKER_FORCED)} }
}
`;

// Lines already measured; pierre renders a line anew, unmarked, when its
// text or its highlighting changes.
const MEASURED = "data-orz-wrap-indent";

/**
 * Gives each line pierre has drawn wrapped since the last call its
 * indentation. Run after every render: pierre measures a wrapped line's
 * height after it notifies, so the line has its hang by then.
 */
export function indentWrappedLines(root: ParentNode): void {
  for (const line of root.querySelectorAll<HTMLElement>(
    `[data-overflow=wrap] [data-line]:not([${MEASURED}])`,
  )) {
    line.setAttribute(MEASURED, "");
    const indent = leadingIndent(line.textContent ?? "", TAB);
    if (indent !== null) line.style.setProperty(INDENT, indent);
  }
}
