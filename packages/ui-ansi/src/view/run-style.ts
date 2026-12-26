import type { CSSProperties } from "react";
import { PALETTE_NAMES, xterm256 } from "../parse/palette.ts";
import type { AnsiColor, AnsiStyle, UnderlineStyle } from "../parse/types.ts";

// A log is read on a block of the page's (css/ansi-view.css).
const FOREGROUND = "var(--orz-foreground)";
const BACKGROUND = "var(--orz-card)";

const DECORATION_STYLE: Record<
  UnderlineStyle,
  CSSProperties["textDecorationStyle"]
> = {
  single: "solid",
  double: "double",
  curly: "wavy",
  dotted: "dotted",
  dashed: "dashed",
};

function colorCss(color: AnsiColor): string {
  if (color.kind === "rgb") return `rgb(${color.r} ${color.g} ${color.b})`;
  // 0–15 stay theme variables, so switching the palette needs no re-render.
  // The page's own, which the store writes beside a terminal theme the reader picked.
  if (color.index < 16) {
    const name = PALETTE_NAMES[color.index];
    return `var(--orz-page-ansi-${name}, var(--orz-ansi-${name}))`;
  }
  const { r, g, b } = xterm256(color.index);
  return `rgb(${r} ${g} ${b})`;
}

/**
 * A run's inline style. Its colours are handed to the look (css/ansi-view.css) rather than set, so
 * a level's word and a search's match can be drawn over them with no `!important`.
 */
export type RunStyle = CSSProperties & {
  "--orz-ansi-run-fg"?: string;
  "--orz-ansi-run-bg"?: string;
  /** Set where the text is one of the terminal's blacks or whites, on a ground of the run's own. */
  "--orz-ansi-run-bw"?: "100%";
};

// Black, white and the bright pair, whose colours a theme picks for its own page.
const BLACK_OR_WHITE = new Set([0, 7, 8, 15]);

function isBlackOrWhite(fg: AnsiColor, bg: AnsiColor): boolean {
  if (fg.kind !== "palette" || !BLACK_OR_WHITE.has(fg.index)) return false;
  // Text in its ground's own colour is there to be hidden.
  return !(bg.kind === "palette" && bg.index === fg.index);
}

/** The inline style for a run. Without a colour of its own it takes the row's. */
export function styleToCss(style: AnsiStyle, boldIsBright: boolean): RunStyle {
  const css: RunStyle = {};
  let { fg, bg } = style;
  if (boldIsBright && style.bold && fg?.kind === "palette" && fg.index < 8) {
    fg = { kind: "palette", index: fg.index + 8 };
  }
  let color = fg && colorCss(fg);
  let background = bg && colorCss(bg);
  if (style.inverse) {
    [fg, bg] = [bg, fg];
    [color, background] = [background ?? BACKGROUND, color ?? FOREGROUND];
  }
  if (style.hidden) {
    color = "transparent";
  } else if (style.dim) {
    // Mixing the colour, unlike opacity, leaves the run's background undimmed.
    color = `color-mix(in oklab, ${color ?? FOREGROUND} 60%, ${BACKGROUND})`;
  }
  if (color) css["--orz-ansi-run-fg"] = color;
  if (background) css["--orz-ansi-run-bg"] = background;
  if (fg && bg && !style.hidden && !style.dim && isBlackOrWhite(fg, bg)) {
    css["--orz-ansi-run-bw"] = "100%";
  }
  if (style.bold) css.fontWeight = 700;
  if (style.italic) css.fontStyle = "italic";

  const lines: string[] = [];
  if (style.underline) {
    lines.push("underline");
    css.textDecorationStyle = DECORATION_STYLE[style.underline];
    // CSS has one decoration colour for every line; SGR 58 is meant for the underline.
    if (style.underlineColor)
      css.textDecorationColor = colorCss(style.underlineColor);
  } else if (style.href) {
    lines.push("underline");
    css.textDecorationStyle = "dotted";
  }
  if (style.strike) lines.push("line-through");
  if (style.overline) lines.push("overline");
  if (lines.length > 0) css.textDecorationLine = lines.join(" ");
  return css;
}

/**
 * A memoised {@link styleToCss} over a parse's interned styles, keyed by style
 * id and `boldIsBright`. `styles` is read on each miss, so it may grow while a
 * stream is parsed.
 */
export function createStyleCache(
  styles: readonly AnsiStyle[],
): (id: number, boldIsBright: boolean) => RunStyle {
  const cache = new Map<number, RunStyle>();
  return (id, boldIsBright) => {
    const key = id * 2 + (boldIsBright ? 1 : 0);
    let css = cache.get(key);
    if (css) return css;
    const style = styles[id];
    css = styleToCss(style ?? {}, boldIsBright);
    // An id the parse has not interned yet must not pin the empty style.
    if (style) cache.set(key, css);
    return css;
  };
}
