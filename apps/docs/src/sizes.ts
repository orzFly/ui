// The numbers the guideline pages quote for @orz/ui's components, and how those move, read off the
// classes that draw them as a page renders, so a page cannot keep a size, a duration or a motion
// the component has dropped.
// The classes come from @orz/ui's source through `virtual:orz-ui-source`, which fails the build
// when it cannot find one: a part's class string, or for `Button` the classes its stylesheets
// write. The
// readers here know the few utilities those classes use; a shape they do not know throws. A
// class that names a style token (`h-control`) reads the token's value in theme.css, or a look's
// own token's (`h-row-head`) in the look's base file.

import source from "virtual:orz-ui-source";
import type { ButtonSize } from "@orz/ui/components/button";

/**
 * Lengths from the stylesheets that no class carries: `radius` in rem, `pressSink` in px,
 * `headerSettle`, `pressTime` and `themeFade` in ms, `anchorFlash` and tw-animate-css's `animateDefault` in s.
 */
export const css = source.css;

/**
 * P, the touch spacing, in px: the side of a hit area, the height of a row or a strip a finger
 * taps, and the least distance between the centres of two neighbouring targets on touch.
 */
export const touchSpacing = (() => {
  const found = source.tokens.spacing.touch;
  if (found === undefined)
    throw new Error("no --orz-spacing-touch in theme.css");
  return found;
})();

/** `--orz-radius`, the theme's corner and `rounded-lg`, in px. */
export const radius = css.radius * 16;

export type Pointer = "fine" | "coarse";

export interface Options {
  /** Which set of sizes: a mouse's, or what `touch:` gives a coarse pointer. */
  pointer?: Pointer;
  /** The value a `data-[size=…]:` variant matches, as the component sets `data-size`. */
  size?: string;
}

/** The class strings of `@orz/ui`'s parts, by the part. */
export const classes = source.classes;

/** Tailwind's own text steps: font size and line height. */
const TEXT: Record<string, [size: number, line: number]> = {
  xs: [12, 16],
  sm: [14, 20],
  base: [16, 24],
  lg: [18, 28],
};

/**
 * A text step, Tailwind's or a style token's, in px. A token without a line height of its own
 * leaves the inherited one, which no class here says: its line is NaN, and a height that
 * needs it throws.
 */
function textStep(value: string): [size: number, line: number] | undefined {
  const size = source.tokens.text[value];
  if (size === undefined) return TEXT[value];
  return [size, source.tokens.leading[value] ?? Number.NaN];
}

/**
 * A spacing step in px: `8` is 32px, `[18px]` is 18px, `control` the style token's value,
 * `[calc(var(--orz-spacing-touch)-1rem)]` a token less or more a length; null for `full`, `fit` and
 * the like.
 */
function spacing(value: string): number | null {
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * 4;
  const token = source.tokens.spacing[value];
  if (token !== undefined) return token;
  const px = /^\[(\d+)px\]$/.exec(value);
  if (px) return Number(px[1]);
  const offset =
    /^\[calc\(var\(--orz-spacing-([\w-]+)\)([+-])(\d*\.?\d+)(px|rem)\)\]$/.exec(
      value,
    );
  if (!offset) return null;
  const base = source.tokens.spacing[offset[1] ?? ""];
  if (base === undefined)
    throw new Error(`no token --orz-spacing-${offset[1]}`);
  const length = Number(offset[3]) * (offset[4] === "rem" ? 16 : 1);
  return offset[2] === "-" ? base - length : base + length;
}

/** `touch:data-[size=sm]:h-7` as its variants and its utility, split outside brackets. */
function split(token: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i++) {
    const char = token[i];
    if (char === "[") depth++;
    else if (char === "]") depth--;
    else if (char === ":" && depth === 0) {
      parts.push(token.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(token.slice(start));
  return parts;
}

/**
 * The utilities that apply at this pointer and size, on a wide screen, unconditional ones
 * first: Tailwind writes a variant's rule after the plain one, so it wins.
 */
function applying(
  text: string,
  { pointer = "fine", size = "default" }: Options,
) {
  const plain: string[] = [];
  const varied: string[] = [];
  for (const token of text.split(/\s+/).filter(Boolean)) {
    const variants = split(token);
    const utility = variants.pop() ?? "";
    const applies = variants.every(
      (variant) =>
        (variant === "touch" && pointer === "coarse") ||
        variant === `data-[size=${size}]` ||
        variant === "md",
    );
    if (applies) (variants.length > 0 ? varied : plain).push(utility);
  }
  return [...plain, ...varied];
}

interface Box {
  height: number;
  width: number | null;
  /** The least width a `min-w-*` holds it to, or 0. */
  minWidth: number;
  /** The height of the target a tap lands on. */
  hit: number;
  font: number;
  gap: number | null;
}

function box(text: string, options: Options = {}): Box {
  let height: number | null = null;
  let width: number | null = null;
  let min = 0;
  let minWide = 0;
  let padding = 0;
  let border = 0;
  let hitArea = false;
  let gap: number | null = null;
  let type = TEXT.sm;
  for (const utility of applying(text, options)) {
    const [, name = "", value = ""] =
      /^(min-h|min-w|h|w|size|py|gap-y|gap|text)-(.+)$/.exec(utility) ?? [];
    // `w-full`, `h-px` and the like size by their container, not by a step.
    const length = spacing(value);
    if (utility === "border") border = 1;
    else if (utility === "hit-area" || utility === "hit-area-inline")
      hitArea = true;
    else if (name === "text") type = textStep(value) ?? type;
    else if (length === null) {
      // A height from a variable or a sum (`min-h-[var(--orz-modal-page-min-height,100dvh)]`) has
      // no number here; left out, the line and its padding would stand in for it unnoticed.
      if (/^(?:h|min-h|size)$/.test(name) && /^[[(]/.test(value))
        throw new Error(`no length in "${utility}"`);
    } else if (name === "h") height = length;
    else if (name === "w") width = length;
    else if (name === "size") height = width = length;
    else if (name === "min-h") min = length;
    else if (name === "min-w") minWide = length;
    else if (name === "py") padding = length;
    else if (name === "gap" || name === "gap-y") gap = length;
  }
  const [font, line] = type ?? [14, 20];
  const drawn = Math.max(height ?? line + 2 * padding + 2 * border, min);
  if (Number.isNaN(drawn)) throw new Error(`no line height in "${text}"`);
  return {
    height: drawn,
    width,
    minWidth: minWide,
    hit: hitArea ? Math.max(drawn, touchSpacing) : drawn,
    font,
    gap,
  };
}

/** Drawn height in px, for a mouse unless `pointer` says otherwise. */
export const px = (text: string, options?: Options) =>
  box(text, options).height;

/** Drawn width in px. */
export function width(text: string, options?: Options): number {
  const found = box(text, options).width;
  if (found === null) throw new Error(`no width in "${text}"`);
  return found;
}

/** The least width a `min-w-*` draws it at in px; throws where none applies. */
export function leastWidth(text: string, options?: Options): number {
  const found = box(text, options).minWidth;
  if (found === 0) throw new Error(`no min-w in "${text}"`);
  return found;
}

/** Drawn height on a coarse pointer, or "unchanged" when `touch:` leaves it as it is. */
export function touch(text: string, options?: Options): number | "unchanged" {
  const coarse = px(text, { ...options, pointer: "coarse" });
  return coarse === px(text, options) ? "unchanged" : coarse;
}

/** The height a finger can land on, with the `hit-area` around a control drawn smaller. */
export const hit = (text: string, options?: Options) =>
  box(text, { ...options, pointer: "coarse" }).hit;

/** Font size in px. */
export const font = (text: string, options?: Options) =>
  box(text, options).font;

/** The gap between rows (`gap-*` or `gap-y-*`) in px. */
export function gap(text: string, options?: Options): number {
  const found = box(text, options).gap;
  if (found === null) throw new Error(`no gap in "${text}"`);
  return found;
}

/** The variant a part sizes the icons inside it with, which leaves an icon's own size alone. */
const UNSIZED_ICON = "[&_svg:not([class*='size-'])]";

/**
 * The side in px a part draws an icon that sets no size of its own at: its last
 * `[&_svg:not([class*='size-'])]:size-*`, the last of two, which wins.
 */
export function icon(text: string): number {
  const sides = text.split(/\s+/).flatMap((token) => {
    const [variant, utility = "", ...rest] = split(token);
    if (variant !== UNSIZED_ICON || rest.length > 0) return [];
    const value = /^size-(.+)$/.exec(utility)?.[1];
    const side = value === undefined ? null : spacing(value);
    return side === null ? [] : [side];
  });
  const found = sides.at(-1);
  if (found === undefined) throw new Error(`no icon size in "${text}"`);
  return found;
}

function match(pattern: RegExp, text: string): number {
  const found = pattern.exec(text)?.[1];
  if (found === undefined) throw new Error(`no ${pattern} in "${text}"`);
  return Number(found);
}

/**
 * The `duration-*` in ms, a style token's (`duration-(--orz-duration-overlay)`) included, or
 * tw-animate-css's own for an `animate-in` that sets none.
 */
export function ms(text: string): number {
  if (/(?:^|\s)duration-\d/.test(text)) {
    return match(/(?:^|\s)duration-(\d+)(?:\s|$)/, text);
  }
  const token = /(?:^|\s)duration-\(--orz-duration-([\w-]+)\)(?:\s|$)/.exec(
    text,
  );
  if (token) {
    const found = source.tokens.duration[token[1] ?? ""];
    if (found === undefined)
      throw new Error(`no token --orz-duration-${token[1]}`);
    return found;
  }
  if (/(?:^|:)animate-(?:in|out)(?:\s|$)/.test(text)) {
    return Math.round(css.animateDefault * 1000);
  }
  throw new Error(`no duration in "${text}"`);
}

/** How long a part waits before it appears, from its `delay-*`, in ms. */
export function delay(text: string): number {
  return match(/(?:^|\s)delay-(\d+)(?:\s|$)/, text);
}

/** The utilities of `text` that match `pattern`, under whatever variants. */
function utilities(text: string, pattern: RegExp): RegExpExecArray[] {
  return text.split(/\s+/).flatMap((token) => {
    const found = pattern.exec(split(token).pop() ?? "");
    return found ? [found] : [];
  });
}

/**
 * The scale a part zooms in from, from its `zoom-in-*`, a style token's
 * (`zoom-in-(--orz-overlay-zoom)`) included: 1 where it has none.
 */
export function zoom(text: string): number {
  const scales = utilities(text, /^zoom-in(?:-(.+))?$/).map(([, value]) => {
    if (value === undefined) return 0;
    if (/^\d+$/.test(value)) return Number(value) / 100;
    const token = /^\(--orz-([\w-]+)-zoom\)$/.exec(value)?.[1];
    const found = token === undefined ? undefined : source.tokens.zoom[token];
    if (found === undefined) throw new Error(`no scale in "zoom-in-${value}"`);
    return found;
  });
  const [first = 1, ...rest] = scales;
  return same(first, ...rest);
}

/**
 * How far in px a part slides in, from its `slide-in-from-*`, a style token's
 * (`slide-in-from-top-overlay`) included: 0 where it has none. Every side it comes in from has
 * to give the one distance.
 */
export function slide(text: string): number {
  const distances = utilities(
    text,
    /^slide-in-from-(?:top|bottom|left|right|start|end)(?:-(.+))?$/,
  ).map(([utility, value]) => {
    const found =
      value === undefined
        ? undefined
        : (source.tokens.translate[value] ??
          (/^\d+$/.test(value) ? Number(value) * 4 : undefined));
    if (found === undefined) throw new Error(`no distance in "${utility}"`);
    return found;
  });
  const [first = 0, ...rest] = distances;
  return same(first, ...rest);
}

/**
 * How parts come in, as the Motion page's table words it: a fade, then the scale they zoom from
 * and the distance they slide `from` (`"out of its trigger"`), each left out where they do not.
 * Several parts have to come in alike.
 */
export function entrance(parts: string | string[], from?: string): string {
  const phrases = [parts].flat().map((text) => {
    if (utilities(text, /^fade-in(?:-0)?$/).length === 0) {
      throw new Error(`no fade-in in "${text}"`);
    }
    const scale = zoom(text);
    const distance = slide(text);
    if (distance !== 0 && from === undefined) {
      throw new Error(`no words for where "${text}" slides from`);
    }
    const moves = [
      ...(scale === 1 ? [] : [`zooms from ${Math.round(scale * 100)}%`]),
      ...(distance === 0 ? [] : [`slides ${distance}px ${from}`]),
    ];
    if (moves.length === 0) return "Fades in where it stands";
    if (moves.length === 1) return `Fades in and ${moves[0]}`;
    return `Fades in, ${moves.join(" and ")}`;
  });
  const [first = "", ...rest] = phrases;
  return same(first, ...rest);
}

/** The options for a coarse pointer's sizes. */
export const coarse: Options = { pointer: "coarse" };

/** The classes that draw a default `Button` at a size. */
export function button(size: ButtonSize = "default"): string {
  const found = source.button[size];
  if (found === undefined) throw new Error(`no Button size ${size}`);
  return found;
}

/** The one value a sentence gives for several things; throws when they part. */
export function same<T>(first: T, ...rest: T[]): T {
  const other = rest.find((value) => value !== first);
  if (other !== undefined) {
    throw new Error(`expected the same value, got ${first} and ${other}`);
  }
  return first;
}

/** The smallest and largest of several values, as `24–36`. */
export const range = (...values: number[]) =>
  `${Math.min(...values)}–${Math.max(...values)}`;

/** The width in px a `(min-width: …)` query starts at. */
export const minWidth = (query: string) => match(/min-width: (\d+)px/, query);
