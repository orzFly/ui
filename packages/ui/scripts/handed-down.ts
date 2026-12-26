// What the looks hand down to whatever stands in their parts: the theme's tokens a surface sets
// again for what is inside it, its own fill as the ground (`--orz-background`) above all. A look turned
// off hands down nothing, so a skin that fills the surface sets them itself: contract.json lists
// them (build-css.ts), for `orzui skin lint` to remind a skin of, and so does the guide
// (own-look.mdx), both from here. Read from the looks' sources, which the docs site has without a
// build, and test/handed-down.test.ts holds to what they compile to.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import postcss, {
  type AtRule,
  type ChildNode,
  type Container,
  type Root,
} from "postcss";
import selectorParser from "postcss-selector-parser";
import {
  CONTRACTS,
  type WorkspaceContract,
} from "../../../scripts/contracts.ts";
import {
  dimensionsIn,
  lookIn,
  modifierClassName,
  partClassName,
} from "../src/names/shape.ts";
import type { ContractInput } from "../src/vite/contracts.ts";
import { GROUNDS, type HandedDown } from "../src/vite/grounds.ts";
import { themeTokens } from "./contract-data.ts";

const ROOT = join(import.meta.dirname, "../../..");
const UI = join(ROOT, "packages/ui");

type Utilities = ReadonlyMap<string, ReadonlyMap<string, string>>;

const NO_UTILITIES: Utilities = new Map();

/** The custom properties a rule sets, itself or through an `@apply`, but for what its nested rules do. */
function customProperties(
  rule: Container<ChildNode>,
  utilities: Utilities,
): Map<string, string> {
  const set = new Map<string, string>();
  rule.each((node) => {
    if (node.type === "decl" && node.prop.startsWith("--"))
      set.set(node.prop, node.value);
    else if (node.type === "atrule" && node.name === "apply")
      for (const word of node.params.split(/\s+/)) {
        const [, name, value] = /\[(--[\w-]+):(.+)\]$/.exec(word) ?? [];
        if (name && value) set.set(name, value);
        const utility = utilities.get(word.split(":").at(-1) ?? "");
        for (const [prop, given] of utility ?? []) set.set(prop, given);
      }
    else if (node.type === "atrule" && node.nodes)
      for (const [prop, value] of customProperties(node, utilities))
        set.set(prop, value);
  });
  return set;
}

/** What each `@utility` the looks may `@apply` sets, itself or through one it applies in turn. */
export function lookUtilities(): Utilities {
  const shared = join(UI, "src/css/shared");
  const rules = new Map<string, AtRule>();
  for (const file of [
    join(UI, "theme.css"),
    ...readdirSync(shared).map((name) => join(shared, name)),
  ])
    postcss.parse(readFileSync(file, "utf8")).walkAtRules("utility", (rule) => {
      rules.set(rule.params, rule);
    });
  const found = new Map<string, Map<string, string>>();
  // One applied by another is read first; no utility applies itself, which Tailwind refuses.
  const read = (name: string, rule: AtRule) => {
    if (found.has(name)) return;
    rule.walkAtRules("apply", ({ params }) => {
      for (const word of params.split(/\s+/)) {
        const inner = word.split(":").at(-1) ?? "";
        const applied = rules.get(inner);
        if (applied) read(inner, applied);
      }
    });
    found.set(name, customProperties(rule, found));
  };
  for (const [name, rule] of rules) read(name, rule);
  return found;
}

/** What a class of a contract names. */
interface ContractClass {
  part: string;
  /** For a value's class, that of its whole dimension: `orz-card--intent-*`. */
  dimension?: string;
}

type ContractClasses = ReadonlyMap<string, ContractClass>;

/** Every class of the contracts: a look is read beside all of them, as its rules name others' parts. */
export function contractClasses(
  contracts: readonly ContractInput[] = CONTRACTS,
): ContractClasses {
  const classes = new Map<string, ContractClass>();
  for (const { CONTRACT } of contracts)
    for (const part of Object.keys(CONTRACT)) {
      classes.set(partClassName(part), { part });
      for (const [dimension, { values }] of dimensionsIn(CONTRACT, part))
        for (const value of values)
          classes.set(modifierClassName(part, dimension, value), {
            part,
            dimension: modifierClassName(part, dimension, "*"),
          });
    }
  return classes;
}

const THEME: ReadonlySet<string> = new Set(themeTokens());

/** The classes a compound asks of its element, `:is()` and `:where()` read through. */
function classesOf(compound: readonly selectorParser.Node[]): string[] {
  return compound.flatMap((node) => {
    if (node.type === "class") return node.value;
    return node.type === "pseudo" && /^:(?:is|where)$/.test(node.value)
      ? node.nodes.flatMap((inner) => classesOf(inner.nodes))
      : [];
  });
}

/** Each part a compound names, as a selector: with the value it asks for, or `*` for a choice of one dimension's. */
function named(
  compound: readonly selectorParser.Node[],
  known: ContractClasses,
): { part: string; selector: string; valued: boolean }[] {
  const parts = new Map<string, Map<string, string[]>>();
  for (const name of classesOf(compound)) {
    const { part, dimension } = known.get(name) ?? {};
    if (part === undefined) continue;
    const dimensions = parts.get(part) ?? new Map<string, string[]>();
    parts.set(part, dimensions);
    if (dimension !== undefined)
      dimensions.set(dimension, [...(dimensions.get(dimension) ?? []), name]);
  }
  return [...parts].map(([part, dimensions]) => {
    const one = [...dimensions.values()].filter((names) => names.length === 1);
    const values = one.length > 0 ? one.flat() : [...dimensions.keys()];
    return {
      part,
      selector: `.${values.length > 0 ? values.join(".") : partClassName(part)}`,
      valued: values.length > 0,
    };
  });
}

/** A part a selector is about, and the selector that says which of it. */
interface Landing {
  part: string;
  on: string;
}

/**
 * The parts a selector lands on: those of its last compound that names one, what the part holds
 * counting as the part's. A part named without a value takes the nearest one asked for above it.
 */
function landings(
  selector: selectorParser.Selector,
  known: ContractClasses,
): Landing[] {
  const compounds: selectorParser.Node[][] = [[]];
  for (const node of selector.nodes)
    if (node.type === "combinator") compounds.unshift([]);
    else compounds[0]?.push(node);
  const parts = compounds.map((compound) => named(compound, known));
  const at = parts.findIndex((each) => each.length > 0);
  const above = parts
    .slice(at + 1)
    .flat()
    .find(({ valued }) => valued);
  return (parts[at] ?? []).map(({ part, selector: own, valued }) => ({
    part,
    on: valued || !above ? own : `${above.selector} ${own}`,
  }));
}

/** What the rules of a look's stylesheet, its source or what it compiles to, set again for what its parts hold. */
export function handedDownIn(
  root: Root,
  contract: ContractInput,
  look: string,
  known: ContractClasses,
  utilities: Utilities = NO_UTILITIES,
): HandedDown[] {
  const found = new Map<string, Set<string>>();
  root.walkRules((rule) => {
    const tokens = [...customProperties(rule, utilities)]
      // `inherit` gives a token back.
      .filter(([name, value]) => THEME.has(name) && value !== "inherit")
      .map(([name]) => name);
    if (tokens.length === 0) return;
    for (const selector of selectorParser().astSync(rule.selector).nodes)
      for (const { part, on } of landings(selector, known)) {
        // Another look's part is this look's to tweak, and that look's to hand down from.
        if (!(part in contract.CONTRACT) || lookIn(contract, part) !== look)
          continue;
        const set = found.get(on) ?? new Set<string>();
        for (const token of tokens) set.add(token);
        found.set(on, set);
      }
  });
  // What a part hands down anyway is not said again of one of its values.
  for (const [on, tokens] of found) {
    const always = on.includes(" ")
      ? undefined
      : found.get(on.split("--")[0] ?? on);
    if (always && always !== tokens)
      for (const token of always) tokens.delete(token);
  }
  const rows = new Map<string, HandedDown>();
  for (const [on, tokens] of found) {
    if (tokens.size === 0) continue;
    const sorted = [...tokens].sort(
      (a, b) =>
        Number(GROUNDS.includes(b)) - Number(GROUNDS.includes(a)) ||
        a.localeCompare(b),
    );
    const row = rows.get(sorted.join());
    if (row) row.on.push(on);
    else rows.set(sorted.join(), { look, on: [on], tokens: sorted });
  }
  return [...rows.values()];
}

/**
 * Whether a look is a surface's, which gives what stands on it a ground. Any other sets a token
 * again to draw itself, as a button's intent sets `--orz-primary`, and its skin draws that directly.
 */
export const isSurface = (rows: readonly HandedDown[]) =>
  rows.some(({ tokens }) => tokens.some((token) => GROUNDS.includes(token)));

/**
 * What each look sets again, by look: `@orz/ui`'s first, then each package's. `of` are the packages
 * whose looks are read, and `beside` every contract their stylesheets may name a part of.
 */
export function resetTokens(
  of: readonly WorkspaceContract[] = CONTRACTS,
  beside: readonly ContractInput[] = of,
): { look: string; rows: HandedDown[] }[] {
  const utilities = lookUtilities();
  const known = contractClasses(beside);
  return of.flatMap((contract) =>
    [...contract.LOOKS].sort().map((look) => {
      const file = resolve(ROOT, contract.dir, `src/css/${look}.css`);
      const root = postcss.parse(readFileSync(file, "utf8"));
      return {
        look,
        rows: handedDownIn(root, contract, look, known, utilities),
      };
    }),
  );
}

/** What each surface hands down. */
export const handedDown = (
  ...packages: Parameters<typeof resetTokens>
): HandedDown[] =>
  resetTokens(...packages).flatMap(({ rows }) => (isSurface(rows) ? rows : []));
