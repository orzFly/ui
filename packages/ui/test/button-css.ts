import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { readPart } from "../src/names/index.ts";
import { matches, rulesOf } from "./cascade.ts";
import {
  argumentsOf,
  compareWeights,
  type Weight,
  weigh,
} from "./specificity.ts";

// happy-dom computes no styles: what a Button draws is read here from its CSS, compiled as
// `pnpm build` compiles it, and from the caller's classes on it, compiled as an app's Tailwind
// compiles them. The page orders the layers properties, theme, base, orz.tokens, orz.base,
// orz.default, orz.context, components, utilities, so a caller's utility wins over every Button
// rule whatever either weighs: the layer decides first, as a browser's cascade does.

const CSS = join(import.meta.dirname, "../src/css");
const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

/** Weakest first. The caller's utilities come last of all. */
const LAYERS = ["orz.base", "orz.default", "orz.context", "utilities"];
const UTILITIES = LAYERS.indexOf("utilities");

interface Declaration {
  value: string;
  important: boolean;
}

interface Rule {
  layer: number;
  order: number;
  conditions: string[];
  selector: string;
  after: boolean;
  weight: Weight;
  declarations: Map<string, Declaration>;
}

/** A value's parts split at its top-level spaces. */
function words(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= value.length; i++) {
    const c = value[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if ((c === undefined || /\s/.test(c)) && depth === 0) {
      if (i > start) parts.push(value.slice(start, i));
      start = i + 1;
    }
  }
  return parts;
}

type Side = "top" | "right" | "bottom" | "left";

/**
 * `padding` and `margin`, and their inline and block forms, as the left-to-right longhands they
 * set: Tailwind writes `px-2.5` as `padding-inline` and `pr-2` as `padding-right`, which a browser
 * cascades as one property.
 */
function longhands(property: string, value: string): [string, string][] {
  const found = /^(padding|margin)(?:-(inline|block))?(?:-(start|end))?$/.exec(
    property,
  );
  if (!found) return [[property, value]];
  const [, box, axis, end] = found;
  const sides: Side[] =
    axis === "inline"
      ? ["left", "right"]
      : axis === "block"
        ? ["top", "bottom"]
        : ["top", "right", "bottom", "left"];
  if (end) return [[`${box}-${sides[end === "start" ? 0 : 1]}`, value]];
  const given = words(value);
  // One to four values over the sides, as CSS spreads them.
  const pick =
    sides.length === 2
      ? [0, given.length > 1 ? 1 : 0]
      : [
          [0, 0, 0, 0],
          [0, 1, 0, 1],
          [0, 1, 2, 1],
          [0, 1, 2, 3],
        ][given.length - 1];
  return sides.map((side, k) => [`${box}-${side}`, given[pick[k]]]);
}

function parse(css: string, layer: number, from: number): Rule[] {
  const rules: Rule[] = [];
  // A layer order statement is no block; left in, it would join the next rule's prelude.
  for (const rule of rulesOf(css.replace(/@layer[^{};]*;/g, ""))) {
    const named = rule.conditions.find((c) => c.startsWith("@layer "));
    // Tailwind's fallback for a browser without @property, which every browser here has.
    if (named === "@layer properties") continue;
    const at = named ? LAYERS.indexOf(named.slice(7).trim()) : layer;
    if (at < 0) throw new Error(`unread layer: ${named ?? "none"}`);
    const declarations = new Map<string, Declaration>();
    for (const [property, raw] of Object.entries(rule.declarations)) {
      const important = /!\s*important$/.test(raw);
      const value = raw.replace(/\s*!\s*important$/, "");
      for (const [longhand, each] of longhands(property, value))
        declarations.set(longhand, { value: each, important });
    }
    const conditions = rule.conditions.filter((c) => !c.startsWith("@layer"));
    // Each selector of a list weighs on its own.
    for (const listed of argumentsOf(rule.selector)) {
      const trimmed = listed.trim();
      const after = /::?after$/.test(trimmed);
      const selector = trimmed.replace(/::?after$/, "");
      rules.push({
        layer: at,
        order: from + rules.length,
        conditions,
        selector,
        after,
        weight: weigh(selector),
        declarations,
      });
    }
  }
  return rules;
}

// build-css.ts finds its files with `new URL(…, import.meta.url)`, which Vite rewrites for the
// browser-like environment these tests run in, so Node runs its compileCss here, as `pnpm build`
// does. The script is passed no arguments: given its own path first, it would build dist/.
const [BASE, LOOK] = JSON.parse(
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `const { compileCss } = await import(${JSON.stringify(join(import.meta.dirname, "../scripts/build-css.ts"))});
      const css = [];
      for (const file of ${JSON.stringify(["button.base.css", "button.css"].map((file) => join(CSS, file)))})
        css.push((await compileCss(file)).css);
      process.stdout.write(JSON.stringify(css));`,
    ],
    { encoding: "utf8" },
  ),
) as string[];

const BUTTON = [...parse(BASE, -1, 0), ...parse(LOOK, -1, 10_000)];

// The caller's classes are compiled in the vocabulary the Button's own CSS is written in.
const VOCABULARY = readFileSync(join(CSS, "button.css"), "utf8")
  .split("\n")
  .filter((line) => /^@(import|reference)\b/.test(line))
  .join("\n");
const utilities = await compile(`${VOCABULARY}\n@tailwind utilities;`, {
  base: CSS,
  onDependency() {},
});
// Tailwind's compiler keeps every class it has been given and builds them all each time, so one
// parse serves until a new class comes.
let built = { css: "", rules: [] as Rule[] };
function utilityRules(classes: string[]): Rule[] {
  const css = utilities.build(classes);
  if (css !== built.css) {
    const flat = optimize(css, { minify: false }).code;
    built = { css, rules: parse(flat, UTILITIES, 20_000) };
  }
  return built.rules;
}

/** The Button `el` is or is inside, by its classes. */
export function buttonOf(el: Element): Element | null {
  for (let at: Element | null = el; at; at = at.parentElement)
    if (readPart(at, "button")) return at;
  return null;
}

export interface ButtonLooks {
  /** A coarse primary pointer: `touch:` rules hold, `(hover: hover)` ones do not. */
  touch?: boolean;
  /** The pointer over the Button (and so over every element around it). */
  hover?: boolean;
  /** The Button held down (and so every element around it). */
  active?: boolean;
  /** The Button focused from the keyboard. */
  focusVisible?: boolean;
}

export interface ButtonQuery extends ButtonLooks {
  /** The `::after` of `el` rather than `el`. */
  after?: boolean;
  /** `false` reads the Button's CSS alone, without the caller's classes. */
  utilities?: boolean;
}

/** Whether an at-rule around a rule holds; no `data-pointer` stands anywhere here. */
function holds(condition: string, looks: ButtonLooks): boolean {
  const c = condition.replace(/\s+/g, " ").replace(/:\s*/g, ": ");
  if (c === "@media (pointer: coarse)") return looks.touch === true;
  if (c === "@media (hover: hover)") return looks.touch !== true;
  if (c === "@media (hover: none)") return looks.touch === true;
  if (/^@container not style\(--orz-pointer: (fine|coarse)\)$/.test(c))
    return true;
  if (/^@container style\(--orz-pointer: (fine|coarse)\)$/.test(c))
    return false;
  if (c === "@supports (color: color-mix(in lab, red, red))") return true;
  // Tailwind's fallback for a browser without @property, which every browser here has.
  if (c.startsWith("@supports ((-webkit-hyphens: none)")) return false;
  throw new Error(`unread condition: ${condition}`);
}

/** Which of two declarations the cascade keeps: important, then layer, then weight, then order. */
function beats(
  a: { rule: Rule; important: boolean },
  b: { rule: Rule; important: boolean },
): boolean {
  if (a.important !== b.important) return a.important;
  // An important declaration in an earlier layer wins, as CSS reverses the layers for them.
  if (a.rule.layer !== b.rule.layer)
    return a.important
      ? a.rule.layer < b.rule.layer
      : a.rule.layer > b.rule.layer;
  return (
    (compareWeights(a.rule.weight, b.rule.weight) ||
      a.rule.order - b.rule.order) > 0
  );
}

/**
 * Sets the attributes `matches` reads for the looks' states on the Button and, for the pointer,
 * around it, for as long as `read` runs; a state a test has set itself stays.
 */
function inState<T>(button: Element, looks: ButtonLooks, read: () => T): T {
  const set: [Element, string][] = [];
  const mark = (el: Element, name: string) => {
    if (el.hasAttribute(name)) return;
    el.setAttribute(name, "");
    set.push([el, name]);
  };
  for (let at: Element | null = button; at; at = at.parentElement) {
    if (looks.hover) mark(at, "data-hover");
    if (looks.active) mark(at, "data-active");
  }
  if (looks.focusVisible) mark(button, "data-focus-visible");
  try {
    return read();
  } finally {
    for (const [el, name] of set) el.removeAttribute(name);
  }
}

export interface Won extends Declaration {
  /** `orz.base`, `orz.default`, `orz.context`, or `utilities` for the caller's classes. */
  layer: string;
  selector: string;
  weight: Weight;
}

/**
 * The declaration the cascade picks for a longhand `property` of `el`, a Button or an element
 * inside one, from the Button's CSS and the classes from `el` up to the Button, which are
 * the caller's and win over every Button rule that matches. `undefined` when nothing sets it.
 */
export function buttonDeclaration(
  el: Element,
  property: string,
  query: ButtonQuery = {},
): Won | undefined {
  const button = buttonOf(el);
  if (button === null) throw new Error("not a Button, nor inside one");
  const classes: string[] = [];
  for (let at: Element | null = el; at; at = at.parentElement) {
    for (const name of at.classList)
      if (!name.startsWith("orz-")) classes.push(name);
    if (at === button) break;
  }
  const rules =
    query.utilities === false || classes.length === 0
      ? BUTTON
      : [...BUTTON, ...utilityRules(classes)];
  return inState(button, query, () => {
    let best: { rule: Rule; important: boolean; value: string } | undefined;
    for (const rule of rules) {
      const declared = rule.declarations.get(property);
      if (declared === undefined) continue;
      if (rule.after !== (query.after === true)) continue;
      if (!matches(el, rule.selector)) continue;
      if (!rule.conditions.every((c) => holds(c, query))) continue;
      const next = { rule, ...declared };
      if (best === undefined || beats(next, best)) best = next;
    }
    return (
      best && {
        value: best.value,
        important: best.important,
        layer: LAYERS[best.rule.layer],
        selector: best.rule.selector,
        weight: best.rule.weight,
      }
    );
  });
}

/** The value the cascade gives a longhand `property` of `el`; see `buttonDeclaration`. */
export function buttonCascaded(
  el: Element,
  property: string,
  query: ButtonQuery = {},
): string | undefined {
  return buttonDeclaration(el, property, query)?.value;
}

/** theme.css's value for a custom property, its first. */
function themed(name: string): string | undefined {
  return new RegExp(`(?<![\\w-])${name}:\\s*([^;]+);`).exec(THEME)?.[1];
}

/**
 * A length in px: numbers in px and rem (16px), `calc()`, `min()`, `max()`, and `var()`, read
 * from `read`, then theme.css, then its fallback.
 */
export function px(
  value: string,
  read: (name: string) => string | undefined = () => undefined,
): number {
  let i = 0;
  const space = () => {
    while (/\s/.test(value[i] ?? "")) i++;
  };
  const close = () => {
    space();
    if (value[i] !== ")") throw new Error(`unread length: ${value}`);
    i++;
  };
  const sum = (): number => {
    let total = product();
    for (space(); ; space()) {
      const c = value[i];
      // A sign written against a number is the number's, not a subtraction.
      if (c !== "+" && !(c === "-" && /\s/.test(value[i + 1] ?? ""))) break;
      i++;
      total += (c === "+" ? 1 : -1) * product();
    }
    return total;
  };
  const product = (): number => {
    let total = atom();
    for (space(); value[i] === "*" || value[i] === "/"; space()) {
      const c = value[i++];
      const next = atom();
      total = c === "*" ? total * next : total / next;
    }
    return total;
  };
  const atom = (): number => {
    space();
    if (value[i] === "(") {
      i++;
      const inside = sum();
      close();
      return inside;
    }
    const fn = /^(calc|min|max|var)\(/.exec(value.slice(i));
    if (fn?.[1] === "var") {
      i += fn[0].length;
      space();
      const name = /^--[\w-]+/.exec(value.slice(i))?.[0];
      if (!name) throw new Error(`unread length: ${value}`);
      i += name.length;
      space();
      let fallback: string | undefined;
      if (value[i] === ",") {
        const start = ++i;
        for (let depth = 0; depth > 0 || value[i] !== ")"; i++) {
          if (i >= value.length) throw new Error(`unread length: ${value}`);
          if (value[i] === "(") depth++;
          else if (value[i] === ")") depth--;
        }
        fallback = value.slice(start, i);
      }
      close();
      const found = read(name) ?? themed(name) ?? fallback;
      if (found === undefined) throw new Error(`nothing sets ${name}`);
      return px(found, read);
    }
    if (fn) {
      i += fn[0].length;
      const args = [sum()];
      for (space(); value[i] === ","; space()) {
        i++;
        args.push(sum());
      }
      close();
      return fn[1] === "min"
        ? Math.min(...args)
        : fn[1] === "max"
          ? Math.max(...args)
          : args[0];
    }
    const number = /^(-?(?:\d+\.?\d*|\.\d+))(rem|px)?/.exec(value.slice(i));
    if (!number) throw new Error(`unread length: ${value}`);
    i += number[0].length;
    return Number(number[1]) * (number[2] === "rem" ? 16 : 1);
  };
  const result = sum();
  space();
  if (i !== value.length) throw new Error(`unread length: ${value}`);
  return result;
}

/**
 * `property` of `el` in px, its `var()`s read first from the custom properties the cascade sets
 * on `el` and on each element up to its Button; `undefined` when nothing sets it or it is `auto`.
 */
export function buttonPx(
  el: Element,
  property: string,
  query: ButtonQuery = {},
): number | undefined {
  const value = buttonCascaded(el, property, query);
  if (value === undefined || value === "auto") return undefined;
  const button = buttonOf(el);
  return px(value, (name) => {
    for (let at: Element | null = el; at; at = at.parentElement) {
      const set = buttonCascaded(at, name, { ...query, after: false });
      if (set !== undefined) return set;
      if (at === button) break;
    }
    return undefined;
  });
}
