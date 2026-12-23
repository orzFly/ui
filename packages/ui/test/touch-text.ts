import { readFileSync } from "node:fs";
import { join } from "node:path";
import { partCascaded, partOf, px } from "./part-css.ts";

// happy-dom draws nothing, so the size a field's text takes on touch is worked
// out from the classes: the field's own, else the nearest ancestor's that
// sets one, as the text inherits it. Under touch `touch:` wins over `md:`,
// which wins over a plain size, as Tailwind writes the custom variant's rules
// after the breakpoint's; `wide` is a tablet's width, where `md:` applies. A
// part that draws from its own CSS is read from the cascade there, its
// caller's classes on it included (part-css.ts).

const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

/** Tailwind's own steps, which theme.css does not restate. */
const STEPS: Record<string, number> = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  "2xl": 24,
};

/** A text utility's size in px, `"inherit"`, or undefined for a colour or anything else. */
function textSize(utility: string): number | "inherit" | undefined {
  const [, value = ""] = /^text-(.+)$/.exec(utility) ?? [];
  if (value === "") return undefined;
  if (value === "[length:inherit]") return "inherit";
  const px = /^\[(\d+(?:\.\d+)?)px\]$/.exec(value);
  if (px) return Number(px[1]);
  if (value in STEPS) return STEPS[value];
  const token = new RegExp(
    `--orz-text-${value.replace(/[-]/g, "\\-")}:\\s*([\\d.]+)rem;`,
  ).exec(THEME);
  return token ? Number(token[1]) * 16 : undefined;
}

/** `touch:md:text-ui` as its variants and its utility, split outside brackets. */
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

/** What an element's own classes set its text to on touch, if anything. */
function own(el: Element, wide: boolean): number | "inherit" | undefined {
  let plain: number | "inherit" | undefined;
  let md: number | "inherit" | undefined;
  let touch: number | "inherit" | undefined;
  for (const name of (el.getAttribute("class") ?? "").split(/\s+/)) {
    const variants = split(name);
    const size = textSize(variants.pop() ?? "");
    if (size === undefined) continue;
    const key = variants.join(":");
    if (key === "") plain = size;
    else if (key === "md") md = size;
    else if (key === "touch") touch = size;
  }
  return touch ?? (wide ? md : undefined) ?? plain;
}

/** What a part's own CSS and classes set its text to on touch, if anything. */
function drawn(el: Element, wide: boolean): number | "inherit" | undefined {
  const size = partCascaded(el, "font-size", { touch: true, wide });
  if (size === undefined) return undefined;
  if (size === "inherit") return "inherit";
  return px(size);
}

/** The size in px a field's text is drawn at on touch, at a tablet's width or a phone's. */
export function touchTextPx(field: Element, { wide = true } = {}): number {
  for (let el: Element | null = field; el; el = el.parentElement) {
    const size = partOf(el) === el ? drawn(el, wide) : own(el, wide);
    if (typeof size === "number") return size;
  }
  return 16;
}

/**
 * Every field a part draws that takes typing: text inputs, text areas and
 * editable content, whatever their type says they hold.
 */
export const TYPED =
  'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=hidden]):not([type=color]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image]), textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
