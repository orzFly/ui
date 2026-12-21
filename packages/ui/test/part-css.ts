import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { CONTRACT, LOOKS, type PartName, partName } from "../src/contract.ts";
import { matches, rulesOf } from "./cascade.ts";
import {
  argumentsOf,
  compareWeights,
  type Weight,
  weigh,
} from "./specificity.ts";

// happy-dom computes no styles: what a part draws is read here from orz's CSS, every look's and
// base's in src/css/, compiled as `pnpm build` compiles them, and from the caller's classes on
// the part and between it and the element read, compiled as an app's Tailwind compiles them. The
// page orders the layers properties, theme, base, orz.tokens, orz.base, orz.default, orz.context,
// components, utilities, so a caller's utility wins over every orz rule whatever either weighs:
// the layer decides first, as a browser's cascade does.

const CSS = join(import.meta.dirname, "../src/css");
const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

/** Weakest first. The caller's utilities come last of all. */
const LAYERS = [
  "orz.tokens",
  "orz.base",
  "orz.default",
  "orz.context",
  "utilities",
];
const UTILITIES = LAYERS.indexOf("utilities");

type Pseudo =
  | "::before"
  | "::after"
  | "::placeholder"
  | "::-webkit-search-cancel-button";

interface Declaration {
  value: string;
  important: boolean;
}

interface Rule {
  layer: number;
  order: number;
  conditions: string[];
  selector: string;
  pseudo: Pseudo | null;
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

const PSEUDO_RE =
  /::?(before|after)$|::(placeholder|-webkit-search-cancel-button)$/;

function parse(css: string, layer: number, from: number): Rule[] {
  const rules: Rule[] = [];
  // A layer order statement is no block; left in, it would join the next rule's prelude.
  for (const rule of rulesOf(css.replace(/@layer[^{};]*;/g, ""))) {
    const named = rule.conditions.find((c) => c.startsWith("@layer "));
    // Tailwind's fallback for a browser without @property, which every browser here has.
    if (named === "@layer properties") continue;
    // A keyframe is no rule an element matches.
    if (rule.conditions.some((c) => c.startsWith("@keyframes"))) continue;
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
      const found = PSEUDO_RE.exec(trimmed);
      const pseudo = found ? (`::${found[1] ?? found[2]}` as Pseudo) : null;
      const selector = trimmed.replace(PSEUDO_RE, "");
      rules.push({
        layer: at,
        order: from + rules.length,
        conditions,
        selector,
        pseudo,
        weight: weigh(selector),
        declarations,
      });
    }
  }
  return rules;
}

// build-css.ts finds its files with `new URL(…, import.meta.url)`, which Vite rewrites for the
// browser-like environment these tests run in, so Node runs its compileCss here, as `pnpm build`
// does. The script is passed no arguments: given its own path first, it would build dist/. The
// files come in all.css's order, each look's base, then the look.
const FILES = LOOKS.flatMap((look) => [`${look}.base.css`, `${look}.css`]);
const COMPILED = JSON.parse(
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `const { compileCss } = await import(${JSON.stringify(join(import.meta.dirname, "../scripts/build-css.ts"))});
      const css = [];
      for (const file of ${JSON.stringify(FILES.map((file) => join(CSS, file)))})
        css.push((await compileCss(file)).css);
      process.stdout.write(JSON.stringify(css));`,
    ],
    { encoding: "utf8" },
  ),
) as string[];

const ORZ = COMPILED.flatMap((css, i) => parse(css, -1, i * 10_000));
const UTILITY_ORDER = COMPILED.length * 10_000;

// The caller's classes are compiled in the vocabulary the looks are written in.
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
    built = { css, rules: parse(flat, UTILITIES, UTILITY_ORDER) };
  }
  return built.rules;
}

const PART_CLASSES = new Set<string>(
  (Object.keys(CONTRACT) as PartName[]).map(partName),
);

/** The nearest element at or above `el` that carries any part's class. */
export function partOf(el: Element): Element | null {
  for (let at: Element | null = el; at; at = at.parentElement)
    for (const name of at.classList) if (PART_CLASSES.has(name)) return at;
  return null;
}

export interface PartLooks {
  /** A coarse primary pointer: `touch:` rules hold, `(hover: hover)` ones do not. */
  touch?: boolean;
  /** The pointer over the part (and so over every element around it). */
  hover?: boolean;
  /** The part held down (and so every element around it). */
  active?: boolean;
  /** The part focused from the keyboard. */
  focusVisible?: boolean;
  /** A viewport at least `md` wide, where `md:` and `sm:` rules hold. */
  wide?: boolean;
}

export interface PartQuery extends PartLooks {
  /** A pseudo-element of `el` rather than `el`. */
  pseudo?: Pseudo;
  /** `false` reads orz's CSS alone, without the caller's classes. */
  utilities?: boolean;
}

/**
 * Whether an at-rule around a rule holds; no `data-pointer` stands anywhere here, the scheme is
 * light, no motion is reduced, and the viewport is narrower than `md` unless `wide`. A style
 * query on another custom property, one a part sets for what is inside it (a lit menu row's
 * `--menu-item-lit`), holds where `el`'s parent has that value: it reads the parent, and the
 * property inherits.
 */
function holds(condition: string, looks: PartLooks, el: Element): boolean {
  const c = condition.replace(/\s+/g, " ").replace(/:\s*/g, ": ");
  if (c === "@media (pointer: coarse)") return looks.touch === true;
  // `md:`, as the optimizer writes it and as Tailwind does.
  if (c === "@media (min-width: 48rem)" || c === "@media (width >= 48rem)")
    return looks.wide === true;
  // `sm:`, narrower than `md`: it holds wherever `md:` does.
  if (c === "@media (min-width: 40rem)" || c === "@media (width >= 40rem)")
    return looks.wide === true;
  if (c === "@media (hover: hover)") return looks.touch !== true;
  if (c === "@media (hover: none)") return looks.touch === true;
  if (/^@container not style\(--orz-pointer: (fine|coarse)\)$/.test(c))
    return true;
  if (/^@container style\(--orz-pointer: (fine|coarse)\)$/.test(c))
    return false;
  if (c === "@container style(--orz-scheme: dark)") return false;
  const [, name = "", value = ""] =
    /^@container style\((--[\w-]+): (.+)\)$/.exec(c) ?? [];
  if (name !== "" && !name.startsWith("--orz-"))
    return inherited(el.parentElement, name, looks) === value;
  if (c === "@media (prefers-reduced-motion: reduce)") return false;
  if (c === "@media (prefers-reduced-motion: no-preference)") return true;
  if (c === "@starting-style") return false;
  if (c === "@supports (color: color-mix(in lab, red, red))") return true;
  // `supports-backdrop-filter:`, which every browser here has.
  if (
    c ===
    "@supports ((-webkit-backdrop-filter: var(--tw)) or (backdrop-filter: var(--tw)))"
  )
    return true;
  // Tailwind's fallback for a browser without @property, which every browser here has.
  if (c.startsWith("@supports ((-webkit-hyphens: none)")) return false;
  throw new Error(`unread condition: ${condition}`);
}

/**
 * The value a custom property takes on `el`: the cascade's on it, else on the nearest element up
 * to the outermost part around it that sets one.
 */
function inherited(
  el: Element | null,
  name: string,
  looks: PartLooks,
): string | undefined {
  for (let at = el; at && partOf(at); at = at.parentElement) {
    const set = partDeclaration(at, name, { ...looks, pseudo: undefined });
    if (set !== undefined) return set.value;
  }
  return undefined;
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
 * Sets the attributes `matches` reads for the looks' states on the part and, for the pointer,
 * around it, for as long as `read` runs; a state a test has set itself stays.
 */
function inState<T>(part: Element, looks: PartLooks, read: () => T): T {
  const set: [Element, string][] = [];
  const mark = (el: Element, name: string) => {
    if (el.hasAttribute(name)) return;
    el.setAttribute(name, "");
    set.push([el, name]);
  };
  for (let at: Element | null = part; at; at = at.parentElement) {
    if (looks.hover) mark(at, "data-hover");
    if (looks.active) mark(at, "data-active");
  }
  if (looks.focusVisible) mark(part, "data-focus-visible");
  try {
    return read();
  } finally {
    for (const [el, name] of set) el.removeAttribute(name);
  }
}

export interface Won extends Declaration {
  /** `orz.tokens`, `orz.base`, `orz.default`, `orz.context`, or `utilities` for the caller's classes. */
  layer: string;
  selector: string;
  weight: Weight;
}

/**
 * The declaration the cascade picks for a longhand `property` of `el`, a part or an element
 * inside one, from orz's CSS and the classes from `el` up to the part (`partOf`), which are the
 * caller's and win over every orz rule that matches. The looks' states are the part's.
 * `undefined` when nothing sets it.
 */
export function partDeclaration(
  el: Element,
  property: string,
  query: PartQuery = {},
): Won | undefined {
  const part = partOf(el);
  if (part === null) throw new Error("not a part, nor inside one");
  const classes: string[] = [];
  for (let at: Element | null = el; at; at = at.parentElement) {
    for (const name of at.classList)
      if (!name.startsWith("orz-")) classes.push(name);
    if (at === part) break;
  }
  const rules =
    query.utilities === false || classes.length === 0
      ? ORZ
      : [...ORZ, ...utilityRules(classes)];
  const pseudo = query.pseudo ?? null;
  return inState(part, query, () => {
    let best: { rule: Rule; important: boolean; value: string } | undefined;
    for (const rule of rules) {
      const declared = rule.declarations.get(property);
      if (declared === undefined) continue;
      if (rule.pseudo !== pseudo) continue;
      if (!matches(el, rule.selector)) continue;
      if (!rule.conditions.every((c) => holds(c, query, el))) continue;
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

/** The value the cascade gives a longhand `property` of `el`; see `partDeclaration`. */
export function partCascaded(
  el: Element,
  property: string,
  query: PartQuery = {},
): string | undefined {
  return partDeclaration(el, property, query)?.value;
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
 * on `el` and on each element up to its part; `undefined` when nothing sets it or it is `auto`.
 */
export function partLength(
  el: Element,
  property: string,
  query: PartQuery = {},
): number | undefined {
  const value = partCascaded(el, property, query);
  if (value === undefined || value === "auto") return undefined;
  const part = partOf(el);
  return px(value, (name) => {
    for (let at: Element | null = el; at; at = at.parentElement) {
      const set = partCascaded(at, name, { ...query, pseudo: undefined });
      if (set !== undefined) return set;
      if (at === part) break;
    }
    return undefined;
  });
}

/** `property` of `el` in px, as `partLength` reads it; throws when nothing sets it or it is `auto`. */
export function partPx(
  el: Element,
  property: string,
  query: PartQuery = {},
): number {
  const length = partLength(el, property, query);
  if (length === undefined)
    throw new Error(`nothing gives ${property} a length here`);
  return length;
}

export interface DrawnQuery extends PartLooks {
  /** Attributes the element carries for the read (`aria-pressed`, `aria-expanded`). */
  attributes?: Record<string, string>;
  /** Read an element of this tag inside the part rather than the part. */
  inside?: string;
  /** The part's own tag; `div` unless given. */
  tag?: string;
  pseudo?: PartQuery["pseudo"];
}

/**
 * What `classes`, given a bare element of `part` as a caller's utilities, give its `property`: a
 * look's value as orz's Tailwind compiles that class, so a part's CSS is held to the classes it
 * was written in rather than to a copy of their values. Throws when the classes set no
 * `property`.
 */
export function drawn(
  part: PartName,
  classes: string,
  property: string,
  { attributes = {}, inside, tag = "div", ...query }: DrawnQuery = {},
): string {
  const el = document.createElement(tag);
  el.className = `${partName(part)} ${classes}`;
  for (const [name, value] of Object.entries(attributes))
    el.setAttribute(name, value);
  const target = inside
    ? el.appendChild(
        inside === "svg"
          ? document.createElementNS("http://www.w3.org/2000/svg", "svg")
          : document.createElement(inside),
      )
    : el;
  document.body.append(el);
  try {
    const won = partDeclaration(target, property, query);
    if (won?.layer !== "utilities")
      throw new Error(`${classes} sets no ${property}`);
    return won.value;
  } finally {
    el.remove();
  }
}
