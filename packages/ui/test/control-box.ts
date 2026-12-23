import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PartName } from "../src/contract.ts";
import { readPart } from "../src/names/index.ts";
import { buttonOf } from "./button-css.ts";
import { partCascaded, partLength } from "./part-css.ts";

// happy-dom draws nothing, so a height here is worked out from the classes
// that draw it and the tokens theme.css gives them: the control's own height,
// its padding, and what its words need inside it (its type's line and its own
// padding), which, past the room the control leaves, would make it taller
// than its height. A Button, and each part in `DRAWN`, draws from its CSS,
// not its classes: its box is read from the cascade there, the caller's
// classes on it included.

/** The parts besides Button whose box their look draws: each joins as its look does. */
const DRAWN: readonly PartName[] = [
  "input",
  "highlighted-input",
  "textarea",
  "select-trigger",
  "select-button",
  "segmented-control",
  "segmented-control-items",
  "segmented-control-item",
  "segmented-control-menu",
];

const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

/** A token in px, as theme.css sets it. */
export function token(name: string): number {
  const found = new RegExp(`--orz-${name}:\\s*([\\d.]+)rem;`).exec(THEME);
  if (found) return Number(found[1]) * 16;
  throw new Error(`no --orz-${name}`);
}

/** A field's height on touch: its control height, or 32px if that is less. */
export const FIELD_TOUCH = Math.max(token("spacing-control"), 32);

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
 * The utilities that apply at rest, on a fine pointer, or on a coarse one:
 * the plain ones and those under the element's own `data-[size=…]`, then on
 * touch the `touch:` ones, which win.
 */
function utilities(el: Element, coarse: boolean): string[] {
  const order: string[][] = [[], []];
  const size = el.getAttribute("data-size");
  for (const name of el.className.split(/\s+/).filter(Boolean)) {
    const variants = split(name);
    const utility = variants.pop() ?? "";
    let rank = 0;
    let applies = true;
    for (const variant of variants) {
      if (variant === "touch" && coarse) rank = 1;
      else if (size === null || variant !== `data-[size=${size}]`)
        applies = false;
    }
    if (applies) order[rank]?.push(utility);
  }
  return order.flat();
}

const SPACING: Record<string, number> = { "0": 0, "0.5": 2, "1": 4 };

/** A part's box, from its CSS and the caller's classes on it. */
function cssBox(el: Element, touch: boolean) {
  const looks = { touch };
  const size = partCascaded(el, "font-size", looks) ?? "";
  const type = /var\(--orz-(text-[\w-]+?)[,)]/.exec(size)?.[1];
  return {
    height: partLength(el, "height", looks),
    padding: partLength(el, "padding-top", looks) ?? 0,
    line: partLength(el, "line-height", looks),
    type,
  };
}

export function box(
  el: Element,
  { pointer = "fine" }: { pointer?: "fine" | "coarse" } = {},
) {
  if (buttonOf(el) === el || DRAWN.some((part) => readPart(el, part)))
    return cssBox(el, pointer === "coarse");
  let height: number | undefined;
  let padding = 0;
  let line: number | undefined;
  let type: string | undefined;
  for (const utility of utilities(el, pointer === "coarse")) {
    const [, kind, value = ""] =
      /^(h|size|p|py|text)-(.+)$/.exec(utility) ?? [];
    const less =
      /^\[calc\(var\(--orz-spacing-(control[\w-]*)\)-(\d+)px\)\]$/.exec(value);
    if ((kind === "h" || kind === "size") && value.startsWith("control"))
      height = token(`spacing-${value}`);
    else if ((kind === "h" || kind === "size") && value === "field-touch")
      height = FIELD_TOUCH;
    else if ((kind === "h" || kind === "size") && less)
      height = token(`spacing-${less[1]}`) - Number(less[2]);
    else if (kind === "h" && value === "auto") height = undefined;
    else if ((kind === "p" || kind === "py") && value in SPACING)
      padding = SPACING[value] ?? 0;
    else if (kind === "text" && value.startsWith("ui")) {
      type = utility;
      line = token(`text-${value}--line-height`);
    }
  }
  return { height, padding, line, type };
}

/** The height a segment's words and its own padding take. */
export function needs(segment: Element): number {
  const { line, padding } = box(segment);
  if (line === undefined) throw new Error("a segment with no type");
  return line + 2 * padding;
}
