import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "tailwindcss";
import { expect } from "vitest";
import { weigh } from "./icon-size.ts";

// happy-dom computes no styles: a test that must know what a part draws compiles its classes as
// an app compiles them and reads the cascade here, the heaviest rule that holds, the last of
// those.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class.
const read = (path: string) =>
  readFileSync(join(import.meta.dirname, "..", path), "utf8");
const THEME = read("theme.css");
const RAYMOND = read("styles/raymond.css");
// theme.css imports it, so an app's build has its variants: its `data-selected:` reads
// `[data-selected="true"]` alone, where Tailwind's own reads the attribute whatever its value.
const SHADCN = read("vendor/shadcn-tailwind.css");

export interface Rule {
  conditions: string[];
  selector: string;
  declarations: Record<string, string>;
}

export function rulesOf(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const walk = (from: number, to: number, conditions: string[]) => {
    let head = "";
    for (let i = from; i < to; i++) {
      const c = text[i];
      if (c !== "{") {
        head += c;
        continue;
      }
      let end = i + 1;
      for (let open = 1; open > 0; end++) {
        if (text[end] === "{") open++;
        if (text[end] === "}") open--;
      }
      const prelude = head.trim();
      head = "";
      if (prelude.startsWith("@")) {
        walk(i + 1, end - 1, [...conditions, prelude]);
      } else {
        const declarations: Record<string, string> = {};
        for (const part of text.slice(i + 1, end - 1).split(";")) {
          const colon = part.indexOf(":");
          if (colon > 0)
            declarations[part.slice(0, colon).trim()] = part
              .slice(colon + 1)
              .trim();
        }
        rules.push({ conditions, selector: prelude, declarations });
      }
      i = end - 1;
    }
  };
  walk(0, text.length, []);
  return rules;
}

/** A block of `css` that starts with `head`, braces balanced. */
function blockOf(css: string, head: string): string {
  const start = css.indexOf(head);
  expect(start, head).toBeGreaterThanOrEqual(0);
  let end = css.indexOf("{", start) + 1;
  for (let open = 1; open > 0; end++) {
    if (css[end] === "{") open++;
    if (css[end] === "}") open--;
  }
  return css.slice(start, end);
}

export interface Looks {
  /** prefers-reduced-motion: reduce */
  reduce?: boolean;
  raymond?: boolean;
  /** A coarse primary pointer, which no `data-pointer` here overrides. */
  touch?: boolean;
  /** The style an element starts from as it is first drawn, which a transition leaves. */
  starting?: boolean;
}

/** Whether an at-rule around a rule holds under `looks`; the pointer hovers nothing here. */
function holds(condition: string, looks: Looks): boolean {
  if (condition.startsWith("@layer")) return true;
  if (condition === "@media (prefers-reduced-motion: reduce)")
    return looks.reduce === true;
  // Tailwind's own spacing, or none, as a class's `[@media(hover:hover)]:` writes it.
  if (condition.replace(/:\s*/, ": ") === "@media (hover: hover)") return true;
  if (condition === "@media (pointer: coarse)") return looks.touch === true;
  // No `data-pointer` stands above anything here to force a pointer either way.
  if (condition === "@container not style(--orz-pointer: fine)") return true;
  if (condition === "@container style(--orz-pointer: coarse)") return false;
  // Tailwind's fallback for a browser without @property, which every browser here has.
  if (condition.startsWith("@supports ((-webkit-hyphens: none)")) return false;
  if (condition === "@container style(--orz-style: raymond)")
    return looks.raymond === true;
  if (condition === "@starting-style") return looks.starting === true;
  throw new Error(`unread condition: ${condition}`);
}

/**
 * A selector's `:hover` and `:focus-visible`, which happy-dom never matches, as attributes a test
 * sets where the pointer rests or the keyboard's focus is: `data-hover`, `data-focus-visible`.
 * An escaped colon is a class name's.
 */
function stated(selector: string): string {
  return selector
    .replace(/(?<!\\):hover\b/g, "[data-hover]")
    .replace(/(?<!\\):focus-visible\b/g, "[data-focus-visible]");
}

/**
 * `el.matches(selector)`, reading each `:is(A *)` or `:not(A *)` in it (a `group-` variant's,
 * raymond's `:root`) against the ancestors here: happy-dom matches a descendant combinator inside
 * them as if it were not there.
 */
function matches(el: Element, selector: string): boolean {
  let rest = selector;
  for (;;) {
    const pseudo = /:(is|not)\(/g;
    let found:
      | { from: number; to: number; not: boolean; ancestor: string }
      | undefined;
    for (let m = pseudo.exec(rest); m && !found; m = pseudo.exec(rest)) {
      let end = m.index + m[0].length;
      for (let depth = 1; depth > 0; end++) {
        if (rest[end] === "(") depth++;
        if (rest[end] === ")") depth--;
      }
      const inside = rest.slice(m.index + m[0].length, end - 1);
      if (inside.endsWith(" *"))
        found = {
          from: m.index,
          to: end,
          not: m[1] === "not",
          ancestor: inside.slice(0, -2),
        };
    }
    if (!found) return el.matches(stated(rest));
    let inside = false;
    for (let at = el.parentElement; at; at = at.parentElement)
      if (at.matches(found.ancestor)) inside = true;
    if (inside === found.not) return false;
    rest = rest.slice(0, found.from) + rest.slice(found.to);
  }
}

/** The value the cascade gives `el` for `property`, from the heaviest rule, then the last. */
export function cascaded(
  rules: readonly Rule[],
  el: Element,
  property: string,
  looks: Looks = {},
): string | undefined {
  let best: { weight: ReturnType<typeof weigh>; value: string } | undefined;
  for (const rule of rules) {
    const value = rule.declarations[property];
    if (value === undefined) continue;
    if (!rule.conditions.every((c) => holds(c, looks))) continue;
    if (!matches(el, rule.selector)) continue;
    const weight = weigh(rule.selector);
    const heavier =
      best &&
      (weight[0] - best.weight[0] ||
        weight[1] - best.weight[1] ||
        weight[2] - best.weight[2]);
    // Of two that weigh the same, the later in the stylesheet.
    if (heavier === undefined || heavier >= 0) best = { weight, value };
  }
  return best?.value;
}

/**
 * Compiles `classes` as an app's build does, with the variants and utilities the board's classes
 * read, and returns their rules.
 */
export async function compiledRules(classes: string): Promise<Rule[]> {
  const source = [
    SHADCN,
    blockOf(RAYMOND, "@custom-variant raymond {"),
    blockOf(THEME, "@custom-variant touch {"),
    ...[...THEME.matchAll(/@utility (shadow-[\w-]+) \{/g)].map((m) =>
      blockOf(THEME, m[0]),
    ),
    // Tailwind's own theme, which an app imports, holds it.
    "@theme { --ease-out: cubic-bezier(0, 0, 0.2, 1); }",
    "@tailwind utilities;",
  ].join("\n");
  const compiler = await compile(source, { base: import.meta.dirname });
  return rulesOf(compiler.build(classes.split(/\s+/).filter(Boolean)));
}
