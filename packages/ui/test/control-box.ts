import { readFileSync } from "node:fs";
import { join } from "node:path";

// happy-dom draws nothing, so a height here is worked out from the classes
// that draw it and the tokens each style's stylesheet gives them: the
// control's own height, its padding, and what its words need inside it (its
// type's line and its own padding), which, past the room the control leaves,
// would make it taller than its height.

const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), "utf8");
const SHEETS = {
  default: [read("../theme.css")],
  raymond: [read("../styles/raymond.css"), read("../theme.css")],
};
export type Style = keyof typeof SHEETS;
export const STYLES = Object.keys(SHEETS) as Style[];

/** A token in px, as the style sets it, or theme.css where it sets none. */
export function token(style: Style, name: string): number {
  for (const sheet of SHEETS[style]) {
    const found = new RegExp(`--${name}:\\s*([\\d.]+)rem;`).exec(sheet);
    if (found) return Number(found[1]) * 16;
  }
  throw new Error(`no --${name}`);
}

/** A field's height on touch under the style: its control height, or 32px if that is less. */
export const fieldTouch = (style: Style) =>
  Math.max(token(style, "spacing-control"), 32);

/** `touch:data-[size=sm]:h-7` as its variants and its utility, split outside brackets. */
function split(name: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < name.length; i++) {
    const char = name[i];
    if (char === "[") depth++;
    else if (char === "]") depth--;
    else if (char === ":" && depth === 0) {
      parts.push(name.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(name.slice(start));
  return parts;
}

/**
 * The utilities that apply under the style, at rest, on a fine pointer, or
 * on a coarse one: the plain ones and those under the element's own
 * `data-[size=…]`, then on touch the `touch:` ones, then the style's own,
 * which win, as the stylesheet writes a style's variant after `touch:`.
 */
function utilities(el: Element, style: Style, coarse: boolean): string[] {
  const order: string[][] = [[], [], [], []];
  const size = el.getAttribute("data-size");
  for (const name of el.className.split(/\s+/).filter(Boolean)) {
    const variants = split(name);
    const utility = variants.pop() ?? "";
    let rank = 0;
    let applies = true;
    for (const variant of variants) {
      if (variant === "touch" && coarse) rank |= 1;
      else if (variant === style) rank |= 2;
      else if (size === null || variant !== `data-[size=${size}]`)
        applies = false;
    }
    if (applies) order[rank]?.push(utility);
  }
  return order.flat();
}

const SPACING: Record<string, number> = { "0": 0, "0.5": 2, "1": 4 };

export function box(
  el: Element,
  style: Style,
  { pointer = "fine" }: { pointer?: "fine" | "coarse" } = {},
) {
  let height: number | undefined;
  let padding = 0;
  let line: number | undefined;
  let type: string | undefined;
  for (const utility of utilities(el, style, pointer === "coarse")) {
    const [, kind, value = ""] =
      /^(h|size|p|py|text)-(.+)$/.exec(utility) ?? [];
    const less = /^\[calc\(var\(--spacing-(control[\w-]*)\)-(\d+)px\)\]$/.exec(
      value,
    );
    if ((kind === "h" || kind === "size") && value.startsWith("control"))
      height = token(style, `spacing-${value}`);
    else if ((kind === "h" || kind === "size") && value === "field-touch")
      height = fieldTouch(style);
    else if ((kind === "h" || kind === "size") && less)
      height = token(style, `spacing-${less[1]}`) - Number(less[2]);
    else if (kind === "h" && value === "auto") height = undefined;
    else if ((kind === "p" || kind === "py") && value in SPACING)
      padding = SPACING[value] ?? 0;
    else if (kind === "text" && value.startsWith("ui")) {
      type = utility;
      line = token(style, `text-${value}--line-height`);
    }
  }
  return { height, padding, line, type };
}

/** The height a segment's words and its own padding take. */
export function needs(segment: Element, style: Style): number {
  const { line, padding } = box(segment, style);
  if (line === undefined) throw new Error("a segment with no type");
  return line + 2 * padding;
}
