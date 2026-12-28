import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import { expect } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { optimized } from "../scripts/optimize-css.ts";
import type { PartName } from "../src/contract.ts";
import { partClassName } from "../src/names/shape.ts";
import { matches, rulesOf } from "./cascade.ts";
import { compiledLooks, LOOK_FILES, ROOT } from "./compile-looks.ts";
import {
  argumentsOf,
  compareWeights,
  type Weight,
  weigh,
} from "./specificity.ts";

// happy-dom computes no styles: what a part draws is read here from orz's CSS, every look's and
// base's in the src/css/ of @orz/ui and of the packages the test's own draws with, compiled as
// `pnpm build` compiles them, and from the caller's classes on the part and between it and the
// element read, compiled as an app's Tailwind compiles them. The
// page orders the layers properties, theme, base, orz.tokens, orz.base, orz.default, orz.context,
// components, utilities, orz-over, so a caller's utility wins over every orz rule whatever either
// weighs, as the layer decides first in a browser's cascade, but for the few a look writes in the
// last (a lit menu row's ink over what a caller put in it).

const CSS = join(import.meta.dirname, "../src/css");
const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

/** Weakest first. A caller's utilities are in `utilities`. */
const LAYERS = [
  "orz.tokens",
  "orz.base",
  "orz.default",
  "orz.context",
  "utilities",
  "orz-over",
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
  /** The package whose look writes it; none for a caller's class. */
  package: string | null;
  layer: number;
  order: number;
  conditions: string[];
  selector: string;
  /** The classes it matches nothing without; see `classesNeeded`. */
  needs: string[];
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

/** One to four values over the sides or corners, as CSS spreads them; one or two over an axis. */
function spread<T extends string>(sides: T[], value: string): [T, string][] {
  const given = words(value);
  const pick =
    sides.length === 2
      ? [0, given.length > 1 ? 1 : 0]
      : [
          [0, 0, 0, 0],
          [0, 1, 0, 1],
          [0, 1, 2, 1],
          [0, 1, 2, 3],
        ][given.length - 1];
  return sides.map((side, k) => [side, given[pick[k]]]);
}

const CORNERS = ["top-left", "top-right", "bottom-right", "bottom-left"];
/** A logical corner as the left-to-right one it is: `border-start-end-radius` is top right. */
const LOGICAL_CORNER: Record<string, string> = {
  "start-start": "top-left",
  "start-end": "top-right",
  "end-end": "bottom-right",
  "end-start": "bottom-left",
};

/**
 * `padding` and `margin`, and their inline and block forms, as the left-to-right longhands they
 * set: Tailwind writes `px-2.5` as `padding-inline` and `pr-2` as `padding-right`, which a browser
 * cascades as one property. A border's width, style and colour and its corners are read the
 * same way (`border-e` is `border-inline-end-width`, `border-0` is `border-width`, and
 * lightningcss writes a rule's four corners as one `border-radius`), and `flex` as its grow,
 * shrink and basis; the property as written is kept beside its longhands for these, as a test
 * may read `border-width`, `border-radius` or `flex` whole.
 */
function longhands(property: string, value: string): [string, string][] {
  const found = /^(padding|margin)(?:-(inline|block))?(?:-(start|end))?$/.exec(
    property,
  );
  if (found) {
    const [, box, axis, end] = found;
    const sides: Side[] =
      axis === "inline"
        ? ["left", "right"]
        : axis === "block"
          ? ["top", "bottom"]
          : ["top", "right", "bottom", "left"];
    if (end) return [[`${box}-${sides[end === "start" ? 0 : 1]}`, value]];
    return spread(sides, value).map(([side, each]) => [`${box}-${side}`, each]);
  }
  const border =
    /^border(?:-(top|right|bottom|left|inline|block))?(?:-(start|end))?-(width|style|color)$/.exec(
      property,
    );
  if (border) {
    const [, axis, end, what] = border;
    const sides: Side[] =
      axis === "inline"
        ? ["left", "right"]
        : axis === "block"
          ? ["top", "bottom"]
          : axis === undefined
            ? ["top", "right", "bottom", "left"]
            : [axis as Side];
    if (sides.length === 1) return [[property, value]];
    const own: [string, string][] = end
      ? [[`border-${sides[end === "start" ? 0 : 1]}-${what}`, value]]
      : spread(sides, value).map(([side, each]) => [
          `border-${side}-${what}`,
          each,
        ]);
    return [[property, value], ...own];
  }
  const corner = /^border-(start|end)-(start|end)-radius$/.exec(property);
  if (corner)
    return [
      [property, value],
      [`border-${LOGICAL_CORNER[`${corner[1]}-${corner[2]}`]}-radius`, value],
    ];
  // A stylesheet's own `text-decoration: underline` meets a look's `no-underline`, which Tailwind
  // writes as the line alone.
  if (property === "text-decoration") {
    const line = words(value).filter((each) =>
      /^(none|underline|overline|line-through|inherit)$/.test(each),
    );
    return [
      [property, value],
      ["text-decoration-line", line.join(" ") || "none"],
    ];
  }
  // Tailwind writes `flex-1` as `flex: 1`, which a browser cascades as its three longhands
  // against a `shrink-0`; kept whole beside them too.
  if (property === "flex") return [[property, value], ...flexLonghands(value)];
  if (property === "border-radius") {
    const [across, down] = value.split("/").map((part) => part.trim());
    const vertical = down === undefined ? undefined : spread(CORNERS, down);
    return [
      [property, value],
      ...spread(CORNERS, across).map(([at, each], k): [string, string] => [
        `border-${at}-radius`,
        vertical ? `${each} ${vertical[k][1]}` : each,
      ]),
    ];
  }
  return [[property, value]];
}

/** `flex` as the three longhands it sets: one number grows from nothing, `none` and `auto` as CSS reads them. */
function flexLonghands(value: string): [string, string][] {
  const named: Record<string, string[]> = {
    none: ["0", "0", "auto"],
    auto: ["1", "1", "auto"],
    initial: ["0", "1", "auto"],
  };
  const given = words(value);
  const number = (each: string | undefined) =>
    each !== undefined && /^-?(\d+\.?\d*|\.\d+)$/.test(each);
  const [grow, shrink, basis] =
    named[value] ??
    (number(given[0])
      ? [
          given[0],
          number(given[1]) ? given[1] : "1",
          given.find((each, i) => i > 0 && !number(each)) ?? "0%",
        ]
      : ["1", "1", given[0]]);
  return [
    ["flex-grow", grow as string],
    ["flex-shrink", shrink as string],
    ["flex-basis", basis as string],
  ];
}

/** The classes a selector names outside any parentheses: with one of them nowhere on the page, it matches nothing. */
function classesNeeded(selector: string): string[] {
  const names: string[] = [];
  let depth = 0;
  for (const [token, name] of selector.matchAll(
    /\.((?:\\.|[\w-])+)|\\.|"[^"]*"|[()[\]]/g,
  )) {
    if (token === "(" || token === "[") depth++;
    else if (token === ")" || token === "]") depth--;
    else if (name !== undefined && depth === 0)
      names.push(name.replace(/\\(.)/g, "$1"));
  }
  return names;
}

/** Every class in the tree `el` stands in. */
function classesRound(el: Element): Set<string> {
  let root = el;
  while (root.parentElement) root = root.parentElement;
  const names = new Set<string>();
  const walk = (at: Element) => {
    for (const name of at.getAttribute("class")?.split(/\s+/) ?? [])
      names.add(name);
    for (const child of at.children) walk(child);
  };
  walk(root);
  return names;
}

const PSEUDO_RE =
  /::?(before|after)$|::(placeholder|-webkit-search-cancel-button)$/;

function parse(
  css: string,
  layer: number,
  from: number,
  of: string | null = null,
): Rule[] {
  const rules: Rule[] = [];
  // Neither a layer order statement nor the import of another library's stylesheet
  // (asciinema-player's), which no part's class reads, is a block; left in, it would join the next
  // rule's prelude.
  for (const rule of rulesOf(
    css.replace(/@layer[^{};]*;|@import[^;]*;/g, ""),
  )) {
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
        package: of,
        layer: at,
        order: from + rules.length,
        conditions,
        selector,
        needs: classesNeeded(selector),
        pseudo,
        weight: weigh(selector),
        declarations,
      });
    }
  }
  return rules;
}

/**
 * Rules by each property they set, so a read goes through only the rules that set it: a scan of
 * every look's rules, for every property a test reads in every state, grew with each look that
 * joined until a test ran into its timeout.
 */
function byProperty(rules: Rule[]): Map<string, Rule[]> {
  const index = new Map<string, Rule[]>();
  for (const rule of rules)
    for (const property of rule.declarations.keys()) {
      const set = index.get(property);
      if (set) set.push(rule);
      else index.set(property, [rule]);
    }
  return index;
}

const looksRead = new Map<string, Map<string, Rule[]>>();

/**
 * Reads the looks of `packages` not read yet, together, by the properties their rules set. Another
 * process compiles them, which takes seconds on a busy machine: a test file reads those its tests
 * need as it loads, since inside a test it would run into the timeout.
 */
export function readLooks(packages: readonly string[]) {
  const missing = packages.filter((name) => !looksRead.has(name));
  if (missing.length === 0) return;
  if (expect.getState().currentTestName !== undefined)
    throw new Error(
      `a test may not wait for looks to compile: call readLooks(${JSON.stringify(missing)}) where its file loads`,
    );
  const rules = new Map<string, Rule[]>(missing.map((name) => [name, []]));
  for (const [each, css] of compiledLooks(missing))
    rules
      .get(each.package)
      ?.push(
        ...parse(css, -1, LOOK_FILES.indexOf(each) * 10_000, each.package),
      );
  for (const [name, all] of rules) looksRead.set(name, byProperty(all));
}

/** The package of each part, by the part's class. */
const PART_PACKAGE = new Map(
  CONTRACTS.flatMap((contract) =>
    Object.keys(contract.CONTRACT).map(
      (part) => [partClassName(part), contract.package] as const,
    ),
  ),
);

/** The packages whose looks the package this test is of draws with: its own and those its package.json depends on. */
function drawnWith(): string[] {
  const own = CONTRACTS.find((contract) =>
    expect.getState().testPath?.startsWith(join(ROOT, contract.dir, "/")),
  );
  if (own === undefined) return [];
  const { dependencies, peerDependencies } = JSON.parse(
    readFileSync(join(ROOT, own.dir, "package.json"), "utf8"),
  );
  const listed = { ...dependencies, ...peerDependencies };
  return CONTRACTS.map((contract) => contract.package).filter(
    (name) => name === own.package || name in listed,
  );
}

// All of these are matched against every element, as a look reaches one through
// a part inside it (`:has()`) or beside it as well as through one round it.
readLooks([...new Set(["@orz/ui", ...drawnWith()])]);

/**
 * A look's file (`board.css`) as the build compiles it, for a test that reads a rule as written:
 * the index above keeps each declaration under the longhands it sets.
 */
export function compiledFile(file: string): string {
  const look = LOOK_FILES.find((each) => each.file === file);
  if (look === undefined) throw new Error(`${file}: no look's file`);
  return compiledLooks([look.package]).get(look) as string;
}

const UTILITY_ORDER = LOOK_FILES.length * 10_000;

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
let built = { css: "", rules: new Map<string, Rule[]>() };
function utilityRules(classes: string[], property: string): Rule[] {
  const css = utilities.build(classes);
  if (css !== built.css) {
    const flat = optimized(css);
    built = { css, rules: byProperty(parse(flat, UTILITIES, UTILITY_ORDER)) };
  }
  return built.rules.get(property) ?? [];
}

/** The nearest element at or above `el` that carries any part's class. */
export function partOf(el: Element): Element | null {
  for (let at: Element | null = el; at; at = at.parentElement)
    for (const name of at.classList) if (PART_PACKAGE.has(name)) return at;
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
  /**
   * The breakpoint the viewport is as wide as: its rules and every narrower one's hold, a wider
   * one's do not (`"md"`: `sm:` and `md:`, not `lg:`). Narrower than `sm` unless given.
   */
  width?: Breakpoint;
  /** A viewport `md` wide, `width: "md"`. */
  wide?: boolean;
  /**
   * How wide, in rem, the content box of each named size container round the part is
   * (`{ "media-controls": 20 }`): a `@container <name> (width < W)` rule holds where it is
   * narrower than W. A container not named here is wider than any rule asks. A container without
   * a name of its own goes by `""`, the nearest one a rule asks of.
   */
  container?: Readonly<Record<string, number>>;
  /** Reduced motion asked for: `motion-reduce:` rules hold, `motion-safe:` ones do not. */
  reduce?: boolean;
  /**
   * The style the part starts from as it is first drawn (`@starting-style`), which a transition
   * then leaves: `starting:` rules hold.
   */
  starting?: boolean;
  /** Printed rather than on a screen: `print:` rules hold. */
  print?: boolean;
  /** Under a dark root: `dark:` rules hold. */
  dark?: boolean;
}

type Breakpoint = keyof typeof BREAKPOINTS;

/** Tailwind's breakpoints, in rem, as a look's `@media (width >= …)` names them. */
const BREAKPOINTS = { sm: 40, md: 48, lg: 64, xl: 80 } as const;

/** How wide the viewport is, in rem. */
function viewportRem(looks: PartLooks): number {
  const at = looks.width ?? (looks.wide ? "md" : undefined);
  return at === undefined ? 0 : BREAKPOINTS[at];
}

/** `supports-backdrop-filter:` and `supports-[backdrop-filter]:`, each feature `backdrop-filter`. */
const BACKDROP_FILTER =
  /^@supports\s*(?:(?:or\s*)?\(*\s*(?:-webkit-)?backdrop-filter: var\(--tw\)\s*\)+\s*)+$/;

export interface PartQuery extends PartLooks {
  /** A pseudo-element of `el` rather than `el`. */
  pseudo?: Pseudo;
  /** `false` reads orz's CSS alone, without the caller's classes. */
  utilities?: boolean;
}

/**
 * Whether an at-rule around a rule holds; no `data-pointer` stands anywhere here, the scheme is
 * dark, motion is reduced and the part is first drawn only where `dark`, `reduce` and `starting` say
 * so, the viewport is narrower than `sm` unless `width` or `wide` says how wide it is, and a
 * named size container is as wide as `container` says. A style query on another custom
 * property, one a part sets for what is inside it (a lit menu row's `--orz-menu-item-lit`), holds
 * where `el`'s parent has that value: it reads the parent, and the property inherits.
 */
function holds(condition: string, looks: PartLooks, el: Element): boolean {
  const c = condition.replace(/\s+/g, " ").replace(/:\s*/g, ": ");
  if (c === "@media print") return looks.print === true;
  if (c === "@media (pointer: coarse)") return looks.touch === true;
  // A breakpoint, `sm:` to `xl:` or one of the looks' own, as the optimizer writes it and as
  // Tailwind does.
  const [, from] =
    /^@media \((?:min-width: |width >= )(\d+(?:\.\d+)?)rem\)$/.exec(c) ?? [];
  if (from !== undefined) return viewportRem(looks) >= Number(from);
  // The other side of one, `max-sm:`.
  const [, below] =
    /^@media (?:\(width < |not (?:all and )?\((?:min-width: |width >= ))(\d+(?:\.\d+)?)rem\)$/.exec(
      c,
    ) ?? [];
  if (below !== undefined) return viewportRem(looks) < Number(below);
  if (c === "@media (hover: hover)") return looks.touch !== true;
  if (c === "@media (hover: none)") return looks.touch === true;
  if (/^@container not style\(--orz-pointer: (fine|coarse)\)$/.test(c))
    return true;
  if (/^@container style\(--orz-pointer: (fine|coarse)\)$/.test(c))
    return false;
  if (c === "@container style(--orz-scheme: dark)") return looks.dark === true;
  // A size query on a container (`@max-[24rem]/name:`, `@max-[24rem]:`), as the optimizer writes it,
  // `not (min-width: 24rem)`, or as Tailwind does, `(width < 24rem)`.
  const size =
    /^@container (?:(?!not\b)([\w-]+) )?(not )?\((?:(min|max)-width: |width (<|>=) )([\d.]+)rem\)$/.exec(
      c,
    );
  if (size) {
    const [, box = "", not, bound, sign, rem = ""] = size;
    const at = looks.container?.[box] ?? Number.POSITIVE_INFINITY;
    const w = Number(rem);
    const held =
      bound === "min" || sign === ">="
        ? at >= w
        : bound === "max"
          ? at <= w
          : at < w;
    return not ? !held : held;
  }
  const [, first = "", second = ""] =
    /^@container (style\([^)]+\)) and \(?not (style\([^)]+\))\)?$/.exec(c) ??
    [];
  if (first !== "")
    return (
      holds(`@container ${first}`, looks, el) &&
      !holds(`@container ${second}`, looks, el)
    );
  const [, name = "", value = ""] =
    /^@container style\((--[\w-]+): (.+)\)$/.exec(c) ?? [];
  if (name !== "" && !/^--orz-(?:scheme|pointer)$/.test(name))
    return inherited(el.parentElement, name, looks) === value;
  if (c === "@media (prefers-reduced-motion: reduce)")
    return looks.reduce === true;
  if (c === "@media (prefers-reduced-motion: no-preference)")
    return looks.reduce !== true;
  // A contrast theme, which every colour a test reads is drawn without.
  if (c === "@media (forced-colors: active)") return false;
  if (c === "@starting-style") return looks.starting === true;
  if (c === "@supports (color: color-mix(in lab, red, red))") return true;
  // A blur behind, which every browser here has.
  if (BACKDROP_FILTER.test(c)) return true;
  // Tailwind's fallback for a browser without @property, which every browser here has.
  if (c.startsWith("@supports ((-webkit-hyphens: none)")) return false;
  // Firefox's own.
  if (/^@supports \(+-moz-appearance: none\)+$/.test(c)) return false;
  throw new Error(`unread condition: ${condition}`);
}

/**
 * The value a custom property takes on `el`: its own style's, else the cascade's on it, else on the
 * nearest element up to the outermost part around it that sets one.
 */
function inherited(
  el: Element | null,
  name: string,
  looks: PartLooks,
): string | undefined {
  for (let at = el; at && partOf(at); at = at.parentElement) {
    const own = (at as HTMLElement).style?.getPropertyValue(name);
    if (own) return own;
    const set = partDeclaration(at, name, { ...looks, pseudo: undefined });
    if (set !== undefined) return set.value;
  }
  return undefined;
}

type Candidate = { rule: Rule; important: boolean; value: string };

/** Which of two declarations the cascade keeps: important, then layer, then weight, then order. */
function beats(a: Candidate, b: Candidate): boolean {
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
 * Throws when only the order they load in puts `won` over the declaration another package's own
 * cascade ends on: two packages' stylesheets load in no order a look may count on.
 */
function settled(won: Candidate, all: readonly Candidate[]) {
  const winners = new Map<string | null, Candidate>();
  for (const each of all) {
    const best = winners.get(each.rule.package);
    if (best === undefined || beats(each, best))
      winners.set(each.rule.package, each);
  }
  for (const other of winners.values())
    if (
      other.rule.package !== won.rule.package &&
      other.value !== won.value &&
      other.important === won.important &&
      other.rule.layer === won.rule.layer &&
      compareWeights(other.rule.weight, won.rule.weight) === 0
    )
      throw new Error(
        `${won.rule.selector} (${won.rule.package}, ${won.value}) and ${other.rule.selector} (${other.rule.package}, ${other.value}) tie in ${LAYERS[won.rule.layer]}: one has to weigh more`,
      );
}

/** The look file a rule is in, `LOOK_FILES`' order being the first part of the rule's. */
const fileOf = (rule: Rule) =>
  LOOK_FILES[Math.floor(rule.order / 10_000)]?.file;

/**
 * The selector of a rule in another look's file that weighs what `won` weighs in its layer and
 * sets another value: only the order the files load in puts one over the other. In one file the
 * later rule is meant to win.
 */
function tiedWith(
  won: Candidate,
  all: readonly Candidate[],
): string | undefined {
  return all.find(
    (each) =>
      each.rule.package !== null &&
      fileOf(each.rule) !== fileOf(won.rule) &&
      each.value !== won.value &&
      each.important === won.important &&
      each.rule.layer === won.rule.layer &&
      compareWeights(each.rule.weight, won.rule.weight) === 0,
  )?.rule.selector;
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
  /** `orz.tokens`, `orz.base`, `orz.default`, `orz.context`, `utilities` for a caller's class, or `orz-over` for a look's rule over one. */
  layer: string;
  selector: string;
  weight: Weight;
  /** A rule of another look's file that only the files' order puts this one over. */
  tied?: string;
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
  return partDeclarations(el, [property], query).get(property);
}

/**
 * What reading any element of one tree has in common: the classes in it, and the looks' rules for
 * a property that name no other. A test that reads many elements hands `partDeclarations` one for
 * them all, for as long as it changes no class in the tree and moves nothing into or out of it.
 */
export class StillTree {
  private readonly classes: Set<string>;
  private readonly rules = new Map<string, Rule[]>();

  constructor(el: Element) {
    this.classes = classesRound(el);
    // The looks of every part here, whichever package's it is.
    readLooks([
      ...new Set([...this.classes].flatMap((c) => PART_PACKAGE.get(c) ?? [])),
    ]);
  }

  has(rule: Rule): boolean {
    return rule.needs.every((name) => this.classes.has(name));
  }

  /** The looks' rules that set `property` and could match something here. */
  rulesFor(property: string): Rule[] {
    let rules = this.rules.get(property);
    if (rules === undefined) {
      rules = [...looksRead.values()].flatMap((look) =>
        (look.get(property) ?? []).filter((rule) => this.has(rule)),
      );
      this.rules.set(property, rules);
    }
    return rules;
  }
}

/**
 * `partDeclaration` of each of `properties`, those nothing sets left out. A rule that sets
 * several of them is matched once, and one that names a class nothing here has, as nearly every
 * other part's does, not at all: matching is nearly all a read costs, so a test that reads many
 * properties in one state reads them together.
 */
export function partDeclarations(
  el: Element,
  properties: readonly string[],
  query: PartQuery = {},
  tree: StillTree = new StillTree(el),
): Map<string, Won> {
  const part = partOf(el);
  if (part === null) throw new Error("not a part, nor inside one");
  const classes: string[] = [];
  for (let at: Element | null = el; at; at = at.parentElement) {
    for (const name of at.classList)
      if (!name.startsWith("orz-")) classes.push(name);
    if (at === part) break;
  }
  const pseudo = query.pseudo ?? null;
  const applied = new Map<Rule, boolean>();
  const applies = (rule: Rule) => {
    let applying = applied.get(rule);
    if (applying === undefined) {
      applying =
        rule.pseudo === pseudo &&
        matches(el, rule.selector) &&
        rule.conditions.every((c) => holds(c, query, el));
      applied.set(rule, applying);
    }
    return applying;
  };
  return inState(part, query, () => {
    const won = new Map<string, Won>();
    for (const property of properties) {
      const orz = tree.rulesFor(property);
      const rules =
        query.utilities === false || classes.length === 0
          ? orz
          : [
              ...orz,
              ...utilityRules(classes, property).filter((r) => tree.has(r)),
            ];
      let best: Candidate | undefined;
      const all: Candidate[] = [];
      for (const rule of rules) {
        const declared = rule.declarations.get(property);
        if (declared === undefined || !applies(rule)) continue;
        const next = { rule, ...declared };
        all.push(next);
        if (best === undefined || beats(next, best)) best = next;
      }
      if (best === undefined) continue;
      settled(best, all);
      won.set(property, {
        value: best.value,
        important: best.important,
        layer: LAYERS[best.rule.layer],
        selector: best.rule.selector,
        weight: best.rule.weight,
        tied: best.rule.package === null ? undefined : tiedWith(best, all),
      });
    }
    return won;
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

/**
 * Whether orz puts `el` away: out of the flow and out of sight, so it takes no room, no press and
 * no focus, and no screen reader finds it. Never by `display`, which a skin's own on the host
 * part would undo (test/put-away.test.ts).
 */
export function putAway(el: Element, query: PartQuery = {}): boolean {
  const won = partDeclarations(el, ["position", "visibility"], query);
  return (
    won.get("visibility")?.value === "hidden" &&
    won.get("position")?.value === "absolute"
  );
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
  part: PartName | (string & {}),
  classes: string,
  property: string,
  { attributes = {}, inside, tag = "div", ...query }: DrawnQuery = {},
): string {
  const el = document.createElement(tag);
  el.className = `${partClassName(part)} ${classes}`;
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
