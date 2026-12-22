// The state-shadow inventory: where a caller's class takes a state's look away from a part.
//
// Under orz's layers a caller's class beats a part's own CSS in every state, so a caller utility
// that sets a property the part's CSS sets under :hover, aria-expanded, touch, inside another
// part, … takes that state's look away. This lists every such pair, one line each:
//
//   <file>:<line>  <utility or rule> shadows <selector> on <property>
//
// then, marked (rest), each caller utility that sets a property a part sets with no state, for
// reference:
//
//   <file>:<line>  (rest) <utility or rule> sets <property>, as <selector> does
//
// A pair is left out when the same class list writes the state back: a utility under the
// state's variant (hover:, aria-expanded:, touch:, has-data-[icon=…]:, in-data-[slot=…]:, …)
// that sets the same property, and that the list carries whenever it carries the utility (a
// write-back in the other branch of a ternary does not count).
//
// The parts are those of every package with a contract (scripts/contracts.ts), so a caller of
// @orz/ui-hex's is found as one of @orz/ui's is, and so is a part one package attaches to
// another's.
//
// What counts as a caller, in packages/*/src and apps/docs/src (tests and stories left out):
//
//   1. `<C className>`, where C renders a part: the element whose class list joins the part's
//      class (`partClass(…)`, `cls(…)`) to C's `className`, followed through every component
//      that hands its className, or a dimension's prop, on to one (found, not listed);
//   2. a helper that returns a part's classes, `buttonVariants({ className })`;
//   3. a descendant variant in any class list that names a part, `[&_[data-slot=p]]:…`;
//   4. a rule of a workspace stylesheet that names a part (`[data-slot=p]`, `.orz-p`) outside
//      orz's layers and the layers before them (ui-markdown's `@layer components`);
//   5. a part attached to another, `cls("orz-q")` in the className handed to a component that
//      draws part p: q's rules are the caller's declarations against p's.
//
// Each line not marked (rest) is either written back at the caller or listed, with why, in the
// accepted list (default scripts/state-shadow-accepted.txt): one entry a line, five tab-separated
// columns, `<file>`, `<utility or rule>`, `<selector>`, `<property>`, `# <reason>`, and no line
// number, so an edit elsewhere leaves it standing. An entry no line matches any more is stale.
//
//   node scripts/state-shadow.ts [--look <name>]… [--out <file> | --out -]
//        [--accepted <file>] [--replace <repo path>=<scratch file>] [--sites]
//
//   --look       only the parts these looks draw, of whichever package; every look by default
//   --out        where to write the lines, .tmp/state-shadow/state-shadow.txt by default; `-`
//                for nowhere (the default under --replace)
//   --accepted   the accepted list
//   --replace    scans the scratch copy in the repo file's place (imports resolve from it)
//   --sites      prints each resolved path (site > … > part, its dimensions) and the parts of a
//                class list it could not read, to stderr
//
// Exits 0 when every line not marked (rest) is accepted and no entry is stale, 1 when one is
// not or one is, 2 when an input cannot be read. Not a test: it compiles every look and parses
// the whole workspace, too slow for `pnpm test`.
//
// Node strips types only outside node_modules, so the script lives here and reaches @orz/ui's
// dependencies (vite's parser, @tailwindcss/node, postcss) through a require rooted at
// packages/ui/package.json.

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type ContractParts, lookIn } from "../packages/ui/src/names/shape.ts";
import { CONTRACTS } from "./contracts.ts";

// ESTree from oxc and postcss's nodes, walked generically.
// biome-ignore lint/suspicious/noExplicitAny: see above
type Node = any;

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const UI = join(ROOT, "packages/ui");
const requireUi = createRequire(join(UI, "package.json"));
const { parseSync } = requireUi("vite");
const { compile, optimize } = requireUi("@tailwindcss/node");
const postcss = requireUi("postcss");
const selectorParser = requireUi("postcss-selector-parser");
const { compileCss } = await import(
  pathToFileURL(join(UI, "scripts/build-css.ts")).href
);
/** Every package's parts together: no two packages name one alike (contracts.test.ts). */
const CONTRACT: ContractParts = Object.assign(
  {},
  ...CONTRACTS.map((contract) => contract.CONTRACT),
);
/** Each look and the directory its two files are in, its own package's. */
const LOOKS = new Map(
  CONTRACTS.flatMap((contract) =>
    contract.LOOKS.map(
      (look) => [look, join(ROOT, contract.dir, "src/css")] as const,
    ),
  ),
);

// ---------------------------------------------------------------- arguments

const USAGE =
  "usage: state-shadow.ts [--look <name>]… [--out <file> | --out -] [--accepted <file>] [--replace <repo path>=<scratch file>] [--sites]";

const replaced = new Map<string, string>();
let out: string | null = join(ROOT, ".tmp/state-shadow/state-shadow.txt");
let outGiven = false;
let showSites = false;
let acceptedFile = join(ROOT, "scripts/state-shadow-accepted.txt");
const looks = new Set<string>();

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

{
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--replace") {
      const [from, to] = (argv[++i] ?? "").split("=");
      if (!from || !to) fail(`--replace <repo path>=<scratch file>\n${USAGE}`);
      replaced.set(resolve(ROOT, from), resolve(process.cwd(), to));
    } else if (arg === "--out") {
      const to = argv[++i];
      if (to === undefined) fail(USAGE);
      out = to === "-" ? null : resolve(process.cwd(), to);
      outGiven = true;
    } else if (arg === "--accepted") {
      const to = argv[++i];
      if (to === undefined) fail(USAGE);
      acceptedFile = resolve(process.cwd(), to);
    } else if (arg === "--look") {
      const look = argv[++i];
      if (!LOOKS.has(look))
        fail(
          `unknown look "${look}" (looks: ${[...LOOKS.keys()].sort().join(", ")})`,
        );
      looks.add(look);
    } else if (arg === "--sites") {
      showSites = true;
    } else {
      fail(`unknown argument ${arg}\n${USAGE}`);
    }
  }
  if (replaced.size > 0 && !outGiven) out = null;
  if (looks.size === 0) for (const look of LOOKS.keys()) looks.add(look);
}

/** The parts the looks looked at draw. */
const PARTS = new Set(
  CONTRACTS.flatMap((contract) =>
    Object.keys(contract.CONTRACT).filter((part) =>
      looks.has(lookIn(contract, part)),
    ),
  ),
);
/** Every part of every contract, for telling a part's class from another class. */
const ALL_PARTS = new Set(Object.keys(CONTRACT));

const readSource = (abs: string) =>
  readFileSync(replaced.get(abs) ?? abs, "utf8");
// A scratch copy is shown, and matched against the accepted list, as the file it stands in for.
const display = (abs: string) => relative(ROOT, abs);

// ---------------------------------------------------------------- properties and their overlap

const SIDES = ["top", "right", "bottom", "left"];
// Logical sides and corners read as a left-to-right, top-to-bottom page.
const LOGICAL_SIDE: Record<string, string[]> = {
  inline: ["left", "right"],
  block: ["top", "bottom"],
  "inline-start": ["left"],
  "inline-end": ["right"],
  "block-start": ["top"],
  "block-end": ["bottom"],
  top: ["top"],
  right: ["right"],
  bottom: ["bottom"],
  left: ["left"],
};
const CORNERS: Record<string, string> = {
  "start-start": "top-left",
  "start-end": "top-right",
  "end-start": "bottom-left",
  "end-end": "bottom-right",
};
const CORNER_LIST = ["top-left", "top-right", "bottom-right", "bottom-left"];
const SHORTHANDS: Record<string, string[]> = {
  outline: ["outline-width", "outline-style", "outline-color"],
  gap: ["row-gap", "column-gap"],
  "grid-gap": ["row-gap", "column-gap"],
  flex: ["flex-grow", "flex-shrink", "flex-basis"],
  "flex-flow": ["flex-direction", "flex-wrap"],
  "place-items": ["align-items", "justify-items"],
  "place-content": ["align-content", "justify-content"],
  "place-self": ["align-self", "justify-self"],
  overflow: ["overflow-x", "overflow-y"],
  background: [
    "background-color",
    "background-image",
    "background-position",
    "background-size",
    "background-repeat",
    "background-attachment",
    "background-origin",
    "background-clip",
  ],
  font: [
    "font-style",
    "font-variant",
    "font-weight",
    "font-stretch",
    "font-size",
    "line-height",
    "font-family",
  ],
  "text-decoration": [
    "text-decoration-line",
    "text-decoration-style",
    "text-decoration-color",
    "text-decoration-thickness",
  ],
  transition: [
    "transition-property",
    "transition-duration",
    "transition-timing-function",
    "transition-delay",
    "transition-behavior",
  ],
  "white-space": ["white-space-collapse", "text-wrap-mode"],
  "text-wrap": ["text-wrap-mode", "text-wrap-style"],
  "inline-size": ["width"],
  "block-size": ["height"],
  "min-inline-size": ["min-width"],
  "min-block-size": ["min-height"],
  "max-inline-size": ["max-width"],
  "max-block-size": ["max-height"],
};

/** The longhands a declared property sets, so `rounded-e-none` meets `border-radius`. */
function longhands(declared: string): string[] {
  if (declared.startsWith("--")) return [declared];
  const prop = declared.toLowerCase().replace(/^-(webkit|moz|ms)-/, "");
  if (SHORTHANDS[prop]) return SHORTHANDS[prop];
  let m = prop.match(
    /^(margin|padding|scroll-margin|scroll-padding)(?:-(.+))?$/,
  );
  if (m) {
    const sides = m[2] === undefined ? SIDES : LOGICAL_SIDE[m[2]];
    if (sides) return sides.map((side) => `${m?.[1]}-${side}`);
  }
  m = prop.match(/^inset(?:-(.+))?$/);
  if (m) {
    const sides = m[1] === undefined ? SIDES : LOGICAL_SIDE[m[1]];
    if (sides) return sides;
  }
  if (prop === "border-radius")
    return CORNER_LIST.map((corner) => `border-${corner}-radius`);
  m = prop.match(/^border-(start-start|start-end|end-start|end-end)-radius$/);
  if (m) return [`border-${CORNERS[m[1]]}-radius`];
  m = prop.match(
    /^border(?:-(top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?(?:-(width|style|color))?$/,
  );
  if (m) {
    const sides = m[1] === undefined ? SIDES : LOGICAL_SIDE[m[1]];
    const parts = m[2] === undefined ? ["width", "style", "color"] : [m[2]];
    return sides.flatMap((side) =>
      parts.map((part) => `border-${side}-${part}`),
    );
  }
  return [prop];
}

function overlaps(a: string, b: string): boolean {
  const left = new Set(longhands(a));
  return longhands(b).some((p) => left.has(p));
}

// ---------------------------------------------------------------- selectors and states

const PSEUDO_ELEMENTS = new Set([
  ":after",
  "::after",
  ":before",
  "::before",
  "::placeholder",
  "::selection",
  "::marker",
  "::backdrop",
  ":first-line",
  "::first-line",
  ":first-letter",
  "::first-letter",
  "::file-selector-button",
]);

const normalizeHas = (text: string) => text.replace(/["'\s]/g, "");

function compoundsOf(selector: Node): Node[][] {
  const compounds: Node[][] = [[]];
  for (const node of selector.nodes) {
    if (node.type === "combinator") compounds.push([]);
    else if (node.type !== "comment")
      compounds[compounds.length - 1].push(node);
  }
  return compounds;
}

/** The state an attribute selector stands for: `aria-expanded`, `data-state=open`, `data-inset`. */
function attributeState(attribute: string, value: string | undefined): string {
  if (attribute.startsWith("aria-")) return attribute;
  const unquoted = value?.replace(/^["']|["']$/g, "");
  return unquoted === undefined ? attribute : `${attribute}=${unquoted}`;
}

/** A part a class names: `orz-button` and `orz-button--size-sm` both name `button`. */
function partOfClass(name: string): string | null {
  if (!name.startsWith("orz-")) return null;
  const part = name.slice(4).split("--")[0];
  return ALL_PARTS.has(part) ? part : null;
}

/** A part an attribute selector names, `[data-slot=p]`. */
function partOfAttribute(node: Node): string | null {
  if (node.type !== "attribute" || node.attribute !== "data-slot") return null;
  const value = node.value?.replace(/^["']|["']$/g, "");
  return value && ALL_PARTS.has(value) ? value : null;
}

/**
 * The states a compound adds, as the variants that write them back are named: each pseudo-class
 * (`hover`, `focus-visible`), each attribute (`aria-expanded`, `data-state=open`), and `has:…`.
 * `:not()` adds none; a `:where()` or `:is()` adds what its subjects do. The part's own class and
 * data-slot add none.
 */
function statesOf(compound: Node[], into: Set<string>) {
  for (const node of compound) {
    if (node.type === "pseudo") {
      if (PSEUDO_ELEMENTS.has(node.value) || node.value === ":not") continue;
      if (node.value === ":has") {
        for (const arg of node.nodes)
          into.add(`has:${normalizeHas(String(arg))}`);
      } else if (node.value === ":is" || node.value === ":where") {
        for (const arg of node.nodes) {
          const compounds = compoundsOf(arg);
          statesOf(compounds[compounds.length - 1], into);
        }
      } else {
        into.add(node.value.replace(/^:+/, ""));
      }
    } else if (node.type === "attribute") {
      if (partOfAttribute(node) === null)
        into.add(attributeState(node.attribute, node.value));
    }
  }
}

/** What an ancestor compound adds: `in:<part>` for a part's class or slot, `in:<text>` otherwise. */
function ancestorState(compound: Node[]): string | null {
  for (const node of compound) {
    const part =
      node.type === "class" ? partOfClass(node.value) : partOfAttribute(node);
    if (part) return `in:${part}`;
  }
  const text = compound
    .map(String)
    .join("")
    .trim()
    .replace(/:(not|is)\(\[data-pointer\] \*\)/g, "");
  return text === "" || text === "*" ? null : `in:${text}`;
}

/**
 * The part classes a compound needs, each an alternative set (a class, or a `:where()` list of
 * them), and the parts they name; null when it needs none.
 */
function needsOf(
  compound: Node[],
): { needs: string[][]; parts: Set<string> } | null {
  const needs: string[][] = [];
  const parts = new Set<string>();
  for (const node of compound) {
    if (node.type === "class") {
      const part = partOfClass(node.value);
      if (part) parts.add(part);
      needs.push([node.value]);
    } else if (
      node.type === "pseudo" &&
      (node.value === ":is" || node.value === ":where")
    ) {
      const alternatives: string[] = [];
      let plain = true;
      for (const arg of node.nodes) {
        const own = arg.nodes.filter((n: Node) => n.type !== "comment");
        if (own.length === 1 && own[0].type === "class")
          alternatives.push(own[0].value);
        else plain = false;
      }
      if (plain && alternatives.length > 0) {
        for (const name of alternatives) {
          const part = partOfClass(name);
          if (part) parts.add(part);
        }
        needs.push(alternatives);
      }
    }
  }
  return parts.size > 0 ? { needs, parts } : null;
}

/** The state an at-rule around a rule stands for, and how a line shows it; null for neither. */
function conditionOf(at: Node): { state: string; shown: string | null } | null {
  if (at.name === "layer") return null;
  const params = at.params.replace(/\s+/g, " ").replace(/:\s*/g, ": ").trim();
  if (at.name === "supports" && params.startsWith("(color: color-mix"))
    return null;
  const touch = { state: "touch", shown: "@media (pointer: coarse)" };
  const canHover = { state: "can-hover", shown: "@media (hover: hover)" };
  if (at.name === "media") {
    if (params === "(pointer: coarse)") return touch;
    // Tailwind's hover: holds only where the pointer can hover; the :hover inside shows it.
    if (params === "(hover: hover)") return { state: "can-hover", shown: null };
    if (params === "(hover: none)")
      return { state: "no-hover", shown: "@media (hover: none)" };
    // A breakpoint, however the build spelt it, so `md:` at a caller writes it back.
    const width = params.match(/^\((?:min-width: |width >= )([\d.]+rem)\)$/);
    if (width)
      return {
        state: `min-width ${width[1]}`,
        shown: `@media (min-width: ${width[1]})`,
      };
  }
  if (at.name === "container") {
    if (
      params === "not style(--orz-pointer: fine)" ||
      params === "style(--orz-pointer: coarse)"
    )
      return touch;
    if (
      params === "style(--orz-pointer: fine)" ||
      params === "not style(--orz-pointer: coarse)"
    )
      return canHover;
    if (params === "style(--orz-scheme: dark)")
      return { state: "dark", shown: "dark" };
  }
  const text = `@${at.name} ${params}`;
  return { state: text, shown: text };
}

interface Conditions {
  states: Set<string>;
  shown: string[];
}

function conditionsOf(rule: Node): Conditions {
  const states = new Set<string>();
  const shown: string[] = [];
  for (let at = rule.parent; at && at.type !== "root"; at = at.parent) {
    if (at.type !== "atrule") continue;
    const found = conditionOf(at);
    if (!found) continue;
    states.add(found.state);
    if (found.shown && !shown.includes(found.shown)) shown.unshift(found.shown);
  }
  return { states, shown };
}

const bareSelector = (text: string) =>
  text.replace(/:(not|is)\(\[data-pointer\] \*\)|:is\(:root \*\)/g, "");

// ---------------------------------------------------------------- the parts' rules

interface PartRule {
  /** The selector as written, the pointer and scheme guards left out, its conditions in front. */
  shown: string;
  states: Set<string>;
  props: string[];
  /** Classes the element must carry, each an alternative set (a class, or a `:where()` list). */
  needs: string[][];
  /** The parts the rule's subject names. */
  parts: Set<string>;
}

const COMPILED = new Map<string, string>();

async function lookCss(look: string): Promise<string[]> {
  const css: string[] = [];
  const dir = LOOKS.get(look) as string;
  for (const file of [`${look}.base.css`, `${look}.css`]) {
    const path = join(dir, file);
    if (!existsSync(path)) fail(`no ${relative(ROOT, path)}`);
    let compiled = COMPILED.get(path);
    if (compiled === undefined) {
      compiled = (await compileCss(path)).css as string;
      COMPILED.set(path, compiled);
    }
    css.push(compiled);
  }
  return css;
}

/** Every rule of the looks looked at that sets something on a part's element, by part. */
async function partRules(): Promise<Map<string, PartRule[]>> {
  const byPart = new Map<string, PartRule[]>();
  for (const look of looks) {
    for (const css of await lookCss(look)) {
      postcss.parse(css).walkRules((rule: Node) => {
        const props = rule.nodes
          .filter((n: Node) => n.type === "decl")
          .map((d: Node) => d.prop);
        if (props.length === 0) return;
        const conditions = conditionsOf(rule);
        for (const text of rule.selectors) {
          const selector = selectorParser().astSync(text).nodes[0];
          const compounds = compoundsOf(selector);
          const subject = compounds[compounds.length - 1];
          // A rule for what is inside the part (its icons) or its pseudo-elements sets nothing on
          // the part a caller's class could reach.
          if (
            subject.some(
              (n) => n.type === "pseudo" && PSEUDO_ELEMENTS.has(n.value),
            )
          )
            continue;
          const needed = needsOf(subject);
          if (!needed) continue;
          const states = new Set(conditions.states);
          statesOf(subject, states);
          for (const ancestor of compounds.slice(0, -1)) {
            const state = ancestorState(ancestor);
            if (state) states.add(state);
          }
          const bare = bareSelector(text);
          const entry: PartRule = {
            shown: [...conditions.shown, bare].join(" "),
            states,
            props,
            needs: needed.needs,
            parts: needed.parts,
          };
          for (const part of needed.parts) {
            const list = byPart.get(part) ?? [];
            list.push(entry);
            byPart.set(part, list);
          }
        }
      });
    }
  }
  return byPart;
}

type Dims = Record<string, Set<string> | null>;

/** Whether a rule can match the element of `part` with `dims`, carrying `attached` too. */
function ruleApplies(
  rule: PartRule,
  part: string,
  dims: Dims,
  attached: ReadonlySet<string>,
): boolean {
  const possible = (cls: string) => {
    const named = partOfClass(cls);
    if (named === null) return true;
    if (named !== part) return attached.has(named);
    const m = cls.match(/^orz-[\w-]+?--([\w]+)-(.+)$/);
    if (!m || !cls.startsWith(`orz-${part}--`)) return true;
    const values = dims[m[1]];
    return values === null || values === undefined || values.has(m[2]);
  };
  return rule.needs.every((alternatives) => alternatives.some(possible));
}

// ---------------------------------------------------------------- a utility's properties

// Every look's file opens with the same vocabulary, Tailwind's theme read inline and orz's own.
const VOCABULARY = (() => {
  const css = readFileSync(join(UI, "src/css/button.css"), "utf8");
  return css.slice(0, css.search(/^@layer [^;{]*\{/m));
})();
const rulesCache = new Map<string, Promise<CompiledRule[]>>();

interface CompiledRule {
  selector: Node;
  text: string;
  conditions: Conditions;
  props: string[];
}

/** The rules one candidate compiles to, as orz's Tailwind compiles it. */
function rulesOfCandidate(candidate: string): Promise<CompiledRule[]> {
  let cached = rulesCache.get(candidate);
  if (!cached) {
    cached = (async () => {
      // A compiler of its own: Tailwind's keeps every class it has been given.
      const fresh = await compile(`${VOCABULARY}\n@tailwind utilities;\n`, {
        base: join(UI, "src/css"),
        onDependency() {},
      });
      const css = optimize(fresh.build([candidate]), { minify: false }).code;
      const rules: CompiledRule[] = [];
      postcss.parse(css).walkRules((rule: Node) => {
        for (let at = rule.parent; at && at.type !== "root"; at = at.parent)
          if (
            at.type === "atrule" &&
            (at.name === "property" ||
              (at.name === "layer" && at.params === "properties"))
          )
            return;
        const props = rule.nodes
          .filter((n: Node) => n.type === "decl")
          .map((n: Node) => n.prop);
        if (props.length === 0) return;
        const conditions = conditionsOf(rule);
        for (const text of rule.selectors) {
          const selectors = selectorParser().astSync(text).nodes;
          if (selectors.length !== 1) continue;
          rules.push({ selector: selectors[0], text, conditions, props });
        }
      });
      return rules;
    })();
    rulesCache.set(candidate, cached);
  }
  return cached;
}

/** The properties one candidate sets on the element that carries it. */
async function propsOf(candidate: string): Promise<string[]> {
  const props = new Set<string>();
  for (const rule of await rulesOfCandidate(candidate)) {
    const nodes = rule.selector.nodes;
    if (
      nodes.some((n: Node) => n.type === "combinator") ||
      nodes.some(
        (n: Node) => n.type === "pseudo" && PSEUDO_ELEMENTS.has(n.value),
      ) ||
      !nodes.some((n: Node) => n.type === "class" && n.value === candidate)
    )
      continue;
    for (const prop of rule.props) props.add(prop);
  }
  return [...props];
}

/** A candidate's variants and its utility: `hover:aria-expanded:text-x` → [hover, aria-expanded], text-x. */
function splitVariants(candidate: string): {
  variants: string[];
  base: string;
} {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < candidate.length; i++) {
    const c = candidate[i];
    if (c === "[" || c === "(") depth++;
    else if (c === "]" || c === ")") depth--;
    else if (c === ":" && depth === 0) {
      parts.push(candidate.slice(start, i));
      start = i + 1;
    }
  }
  return { variants: parts, base: candidate.slice(start) };
}

/**
 * The states a variant writes back, in the names `PartRule.states` uses, any of which it may
 * stand for: a variant that holds whenever the state does (`focus:` whenever `:focus-visible`,
 * `can-hover:` whenever `:hover`). Null for one that writes back none.
 */
function variantStates(variant: string): string[] | null {
  const pseudo: Record<string, string[]> = {
    hover: ["hover"],
    active: ["active"],
    "focus-visible": ["focus-visible"],
    focus: ["focus", "focus-visible"],
    "focus-within": ["focus-within"],
    disabled: ["disabled"],
    enabled: ["enabled"],
    checked: ["checked"],
    first: ["first-child"],
    last: ["last-child"],
    only: ["only-child"],
    odd: ["nth-child(odd)"],
    even: ["nth-child(even)"],
    empty: ["empty"],
    "placeholder-shown": ["placeholder-shown"],
    invalid: ["invalid"],
    "read-only": ["read-only"],
    open: ["open"],
    touch: ["touch"],
    "pointer-coarse": ["touch"],
    "can-hover": ["hover", "can-hover"],
    "no-hover": ["no-hover"],
    dark: ["dark"],
  };
  if (pseudo[variant]) return pseudo[variant];
  // Tailwind's own breakpoints, which theme.css keeps.
  const breakpoints: Record<string, string> = {
    sm: "40rem",
    md: "48rem",
    lg: "64rem",
    xl: "80rem",
    "2xl": "96rem",
  };
  if (breakpoints[variant]) return [`min-width ${breakpoints[variant]}`];
  let m = variant.match(/^aria-(?:\[)?([\w-]+?)(?:=[^\]]*)?(?:\])?$/);
  if (m) return [`aria-${m[1]}`];
  m = variant.match(/^data-\[([\w-]+)(?:=([^\]]*))?\]$/);
  if (m)
    return [
      m[2] === undefined
        ? `data-${m[1]}`
        : `data-${m[1]}=${m[2].replace(/^["']|["']$/g, "")}`,
    ];
  m = variant.match(/^data-([\w-]+)$/);
  if (m) return [`data-${m[1]}`];
  // Inside another part: `in-data-[slot=p]`, `group-data-[slot=p]/…`, `in-[.orz-p]`.
  m = variant.match(/^(?:in|group)-data-\[slot=["']?([\w-]+)["']?\]/);
  if (m) return [`in:${m[1]}`];
  m = variant.match(/^in-\[\.orz-([\w-]+?)(?:--[\w-]+)?\]$/);
  if (m) return [`in:${m[1]}`];
  m = variant.match(/^has-data-\[([^=\]]+)(?:=([^\]]*))?\]$/);
  if (m)
    return [
      `has:${normalizeHas(m[2] === undefined ? `[data-${m[1]}]` : `[data-${m[1]}=${m[2]}]`)}`,
    ];
  m = variant.match(/^has-aria-\[([^=\]]+)(?:=([^\]]*))?\]$/);
  if (m)
    return [
      `has:${normalizeHas(m[2] === undefined ? `[aria-${m[1]}]` : `[aria-${m[1]}=${m[2]}]`)}`,
    ];
  m = variant.match(/^has-\[(.*)\]$/);
  if (m) return [`has:${normalizeHas(m[1].replace(/_/g, " "))}`];
  return null;
}

/** Whether a write-back under `states` holds whenever `rule` does. */
const writesBack = (states: (string[] | null)[], rule: Set<string>) =>
  states.every((any) => any?.some((state) => rule.has(state)) === true);

// ---------------------------------------------------------------- modules

interface Mod {
  abs: string;
  shown: string;
  program: Node;
  parent: Map<Node, Node>;
  lineStarts: number[];
  imports: Map<string, { spec: string; name: string }>;
  decls: Map<string, Node>;
  exported: Map<string, string>;
  reexports: Map<string, { spec: string; name: string }>;
  stars: string[];
}

const packageDirs = new Map<string, string>();
for (const dir of readdirSync(join(ROOT, "packages"))) {
  const file = join(ROOT, "packages", dir, "package.json");
  if (existsSync(file))
    packageDirs.set(
      JSON.parse(readFileSync(file, "utf8")).name,
      join(ROOT, "packages", dir),
    );
}

function withExtension(path: string): string | null {
  for (const candidate of [
    path,
    `${path}.ts`,
    `${path}.tsx`,
    join(path, "index.ts"),
    join(path, "index.tsx"),
  ])
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  return null;
}

function resolveSpec(from: string, spec: string): string | null {
  if (spec.startsWith(".")) return withExtension(resolve(dirname(from), spec));
  const m = spec.match(/^(@orz\/[^/]+)(\/.*)?$/);
  const dir = m ? packageDirs.get(m[1]) : undefined;
  if (!m || !dir) return null;
  const sub = `.${m[2] ?? ""}`;
  const exports =
    JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).exports ?? {};
  for (const [key, value] of Object.entries<Node>(exports)) {
    const target = typeof value === "object" ? value["@orz/source"] : undefined;
    if (typeof target !== "string") continue;
    if (key === sub) return join(dir, target);
    const star = key.indexOf("*");
    if (star !== -1) {
      const before = key.slice(0, star);
      const after = key.slice(star + 1);
      if (
        sub.startsWith(before) &&
        sub.endsWith(after) &&
        sub.length >= key.length - 1
      )
        return join(
          dir,
          target.replace(
            "*",
            sub.slice(before.length, sub.length - after.length),
          ),
        );
    }
  }
  return null;
}

function walk(
  node: Node,
  parent: Node,
  visit: (node: Node, parent: Node) => void,
) {
  visit(node, parent);
  for (const key of Object.keys(node)) {
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value)
        if (child && typeof child.type === "string") walk(child, node, visit);
    } else if (
      value &&
      typeof value === "object" &&
      typeof value.type === "string"
    ) {
      walk(value, node, visit);
    }
  }
}

const modules = new Map<string, Mod>();

function load(abs: string): Mod {
  let mod = modules.get(abs);
  if (mod) return mod;
  let source: string;
  try {
    source = readSource(abs);
  } catch (error) {
    fail(`cannot read ${display(abs)}: ${(error as Error).message}`);
  }
  const { program, errors } = parseSync(abs, source);
  if (errors.length > 0) fail(`${display(abs)}: ${errors[0].message}`);
  const lineStarts = [0];
  for (let i = 0; i < source.length; i++)
    if (source[i] === "\n") lineStarts.push(i + 1);
  mod = {
    abs,
    shown: display(abs),
    program,
    parent: new Map(),
    lineStarts,
    imports: new Map(),
    decls: new Map(),
    exported: new Map(),
    reexports: new Map(),
    stars: [],
  };
  const m = mod;
  walk(program, null, (node, parent) => {
    if (parent) m.parent.set(node, parent);
  });
  const declare = (declaration: Node, exported: boolean) => {
    if (declaration.type === "FunctionDeclaration" && declaration.id) {
      m.decls.set(declaration.id.name, declaration);
      if (exported) m.exported.set(declaration.id.name, declaration.id.name);
    } else if (declaration.type === "VariableDeclaration") {
      for (const d of declaration.declarations) {
        if (d.id.type !== "Identifier") continue;
        m.decls.set(d.id.name, d);
        if (exported) m.exported.set(d.id.name, d.id.name);
      }
    }
  };
  const nameOf = (node: Node) =>
    node.type === "Identifier" ? node.name : String(node.value);
  for (const statement of program.body) {
    if (statement.type === "ImportDeclaration") {
      if (statement.importKind === "type") continue;
      for (const s of statement.specifiers) {
        if (s.importKind === "type") continue;
        const name =
          s.type === "ImportDefaultSpecifier"
            ? "default"
            : s.type === "ImportNamespaceSpecifier"
              ? "*"
              : nameOf(s.imported);
        m.imports.set(s.local.name, { spec: statement.source.value, name });
      }
    } else if (statement.type === "ExportNamedDeclaration") {
      if (statement.declaration) declare(statement.declaration, true);
      for (const s of statement.specifiers ?? []) {
        if (statement.source)
          m.reexports.set(nameOf(s.exported), {
            spec: statement.source.value,
            name: nameOf(s.local),
          });
        else m.exported.set(nameOf(s.exported), nameOf(s.local));
      }
    } else if (statement.type === "ExportDefaultDeclaration") {
      declare(statement.declaration, false);
      if (statement.declaration.id)
        m.exported.set("default", statement.declaration.id.name);
    } else if (statement.type === "ExportAllDeclaration") {
      if (!statement.exported) m.stars.push(statement.source.value);
    } else {
      declare(statement, false);
    }
  }
  modules.set(abs, mod);
  return mod;
}

interface Def {
  mod: Mod;
  name: string;
  node: Node;
}
const defKey = (def: { mod: Mod; name: string }) =>
  `${def.mod.abs}#${def.name}`;

function resolveExport(mod: Mod, name: string, depth = 0): Def | null {
  if (depth > 20) return null;
  const local = mod.exported.get(name);
  if (local !== undefined) return resolveTop(mod, local, depth + 1);
  const re = mod.reexports.get(name);
  if (re) {
    const target = resolveSpec(mod.abs, re.spec);
    return target ? resolveExport(load(target), re.name, depth + 1) : null;
  }
  for (const spec of mod.stars) {
    const target = resolveSpec(mod.abs, spec);
    const found = target ? resolveExport(load(target), name, depth + 1) : null;
    if (found) return found;
  }
  return null;
}

function resolveTop(mod: Mod, name: string, depth = 0): Def | null {
  const node = mod.decls.get(name);
  if (node) return { mod, name, node };
  const imported = mod.imports.get(name);
  if (!imported || imported.name === "*") return null;
  const target = resolveSpec(mod.abs, imported.spec);
  return target ? resolveExport(load(target), imported.name, depth + 1) : null;
}

// ---------------------------------------------------------------- scopes and props

const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);
const WRAPPERS = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "ParenthesizedExpression",
  "ChainExpression",
]);
const unwrap = (node: Node): Node =>
  node && WRAPPERS.has(node.type) ? unwrap(node.expression) : node;

function binds(pattern: Node, name: string): boolean {
  if (!pattern) return false;
  switch (pattern.type) {
    case "Identifier":
      return pattern.name === name;
    case "ObjectPattern":
      return pattern.properties.some((p: Node) =>
        binds(p.type === "RestElement" ? p.argument : p.value, name),
      );
    case "ArrayPattern":
      return pattern.elements.some((e: Node) => binds(e, name));
    case "AssignmentPattern":
      return binds(pattern.left, name);
    case "RestElement":
      return binds(pattern.argument, name);
    case "TSParameterProperty":
      return binds(pattern.parameter, name);
    default:
      return false;
  }
}

type Binding =
  | { kind: "param"; mod: Mod; fn: Node; index: number; pattern: Node }
  | { kind: "var"; mod: Mod; declarator: Node }
  | { kind: "fn"; mod: Mod; node: Node }
  | { kind: "def"; def: Def }
  | null;

function lookup(mod: Mod, from: Node, name: string): Binding {
  for (let up = mod.parent.get(from); up; up = mod.parent.get(up)) {
    if (FUNCTION_TYPES.has(up.type)) {
      const index = up.params.findIndex((p: Node) => binds(p, name));
      if (index !== -1)
        return { kind: "param", mod, fn: up, index, pattern: up.params[index] };
    }
    if (
      up.type === "BlockStatement" ||
      up.type === "Program" ||
      up.type === "StaticBlock"
    ) {
      for (const raw of up.body) {
        const statement =
          raw.type === "ExportNamedDeclaration" && raw.declaration
            ? raw.declaration
            : raw;
        if (statement.type === "VariableDeclaration") {
          for (const d of statement.declarations)
            if (binds(d.id, name)) return { kind: "var", mod, declarator: d };
        } else if (
          statement.type === "FunctionDeclaration" &&
          statement.id?.name === name
        ) {
          return { kind: "fn", mod, node: statement };
        }
      }
      if (up.type === "Program") break;
    }
  }
  const def = resolveTop(mod, name);
  return def ? { kind: "def", def } : null;
}

const PART_CALLS = new Set(["partClass", "cls"]);

/**
 * The part a `partClass("p", …)` or `cls("orz-p…")` call names, or null. Either goes by the name
 * its module exports it under: a file that takes a sibling package's own and @orz/ui's has to
 * rename one.
 */
function partOfCall(mod: Mod, node: Node): string | null {
  if (node?.type !== "CallExpression") return null;
  const callee = unwrap(node.callee);
  if (callee.type !== "Identifier") return null;
  const name = mod.imports.get(callee.name)?.name ?? callee.name;
  if (!PART_CALLS.has(name)) return null;
  const first = unwrap(node.arguments[0]);
  if (first?.type !== "Literal" || typeof first.value !== "string") return null;
  return name === "partClass"
    ? ALL_PARTS.has(first.value)
      ? first.value
      : null
    : partOfClass(first.value);
}

/** Whether a function's body calls `partClass` or `cls`: a helper that hands out a part's classes. */
const helpers = new Map<Node, boolean>();
function isPartHelper(mod: Mod, fn: Node): boolean {
  let found = helpers.get(fn);
  if (found === undefined) {
    found = false;
    walk(fn.body, null, (node) => {
      if (partOfCall(mod, node) !== null) found = true;
    });
    helpers.set(fn, found);
  }
  return found;
}

/** The top-level component a function is, or a top-level helper that hands out a part's classes; or null. */
function componentOf(mod: Mod, fn: Node): string | null {
  if (fn.type === "FunctionDeclaration") {
    const up = mod.parent.get(fn);
    const top =
      up?.type === "Program" ||
      up?.type === "ExportNamedDeclaration" ||
      up?.type === "ExportDefaultDeclaration";
    return top && fn.id && (/^[A-Z]/.test(fn.id.name) || isPartHelper(mod, fn))
      ? fn.id.name
      : null;
  }
  let up = mod.parent.get(fn);
  while (up && (up.type === "CallExpression" || WRAPPERS.has(up.type)))
    up = mod.parent.get(up);
  if (
    up?.type !== "VariableDeclarator" ||
    up.id.type !== "Identifier" ||
    !(/^[A-Z]/.test(up.id.name) || isPartHelper(mod, fn))
  )
    return null;
  const declaration = mod.parent.get(up);
  const at = mod.parent.get(declaration);
  return at?.type === "Program" || at?.type === "ExportNamedDeclaration"
    ? up.id.name
    : null;
}

function enclosingComponent(mod: Mod, node: Node): string | null {
  let found: string | null = null;
  for (let up = mod.parent.get(node); up; up = mod.parent.get(up)) {
    if (FUNCTION_TYPES.has(up.type)) found = componentOf(mod, up) ?? found;
  }
  return found;
}

type PropRef =
  | { kind: "props"; component: string }
  | { kind: "rest"; component: string; excluded: Set<string> }
  | { kind: "prop"; component: string; key: string; fallback: Node | null };

const keyName = (property: Node) =>
  property.computed
    ? null
    : property.key.type === "Identifier"
      ? property.key.name
      : String(property.key.value);

/** How `name`, bound by `pattern` out of a component's props, reads them. */
function fromPattern(
  pattern: Node,
  name: string,
  component: string,
): PropRef | null {
  if (pattern.type === "Identifier")
    return pattern.name === name ? { kind: "props", component } : null;
  if (pattern.type === "AssignmentPattern")
    return fromPattern(pattern.left, name, component);
  if (pattern.type !== "ObjectPattern") return null;
  const excluded = new Set<string>();
  for (const p of pattern.properties)
    if (p.type === "Property" && keyName(p)) excluded.add(keyName(p) as string);
  for (const p of pattern.properties) {
    if (p.type === "RestElement") {
      if (p.argument.type === "Identifier" && p.argument.name === name)
        return { kind: "rest", component, excluded };
      continue;
    }
    const key = keyName(p);
    const value = p.value;
    if (key && value.type === "Identifier" && value.name === name)
      return { kind: "prop", component, key, fallback: null };
    if (
      key &&
      value.type === "AssignmentPattern" &&
      value.left.type === "Identifier" &&
      value.left.name === name
    )
      return { kind: "prop", component, key, fallback: value.right };
  }
  return null;
}

/** What `name` at `at` is, read out of the props of the component it sits in. */
function propRef(mod: Mod, at: Node, name: string, depth = 0): PropRef | null {
  if (depth > 8) return null;
  const binding = lookup(mod, at, name);
  if (!binding) return null;
  if (binding.kind === "param") {
    if (binding.index !== 0) return null;
    const component = componentOf(mod, binding.fn);
    return component ? fromPattern(binding.pattern, name, component) : null;
  }
  if (binding.kind !== "var" || !binding.declarator.init) return null;
  const init = unwrap(binding.declarator.init);
  const source = propsSource(mod, init, depth + 1);
  return source ? fromPattern(binding.declarator.id, name, source) : null;
}

/** The component whose props `expr` is, whole or nearly (`withName(props)`, `{ ...props, x }`). */
function propsSource(mod: Mod, expr: Node, depth: number): string | null {
  const at = unwrap(expr);
  if (!at) return null;
  if (at.type === "Identifier") {
    const ref = propRef(mod, at, at.name, depth);
    return ref?.kind === "props" ? ref.component : null;
  }
  if (at.type === "CallExpression") {
    for (const arg of at.arguments) {
      const found = propsSource(mod, arg, depth);
      if (found) return found;
    }
  }
  if (at.type === "ObjectExpression") {
    for (const p of at.properties) {
      if (p.type !== "SpreadElement") continue;
      const found = propsSource(mod, p.argument, depth);
      if (found) return found;
    }
  }
  return null;
}

// ---------------------------------------------------------------- class lists and dimensions

const CLASS_JOINERS = new Set([
  "cn",
  "clsx",
  "cx",
  "classNames",
  "twMerge",
  "twJoin",
]);

interface Classes {
  /**
   * Each class and the branches it sits under, once per place it is written: `a ? "x" : "y"`
   * puts x under one choice of that ternary and y under the other, `a && "x"` x under a's being
   * true. A class written outside every branch has an empty list. A part's class handed out by
   * `partClass` or `cls` is written `cls:orz-<part>`.
   */
  tokens: Map<string, string[][]>;
  /** Parts of the expression the script could not read down to strings. */
  unread: Set<string>;
  /** The component's own `className` ends up in the list. */
  forwards: boolean;
}

const newClasses = (): Classes => ({
  tokens: new Map(),
  unread: new Set(),
  forwards: false,
});
const branch = (mod: Mod, node: Node, choice: string) =>
  `${mod.abs}@${node.start}:${choice}`;

function addWord(word: string, into: Classes, under: string[]) {
  const places = into.tokens.get(word) ?? [];
  places.push(under);
  into.tokens.set(word, places);
}

function addWords(
  text: string,
  into: Classes,
  under: string[],
  cutStart: boolean,
  cutEnd: boolean,
) {
  const words = text.split(/\s+/);
  if (cutStart && !/^\s/.test(text)) words.shift();
  if (cutEnd && !/\s$/.test(text)) words.pop();
  for (const word of words) if (word) addWord(word, into, under);
}

/** Whether a call is to a top-level helper that hands out a part's classes, a site of its own. */
function callsPartHelper(mod: Mod, call: Node): boolean {
  const callee = unwrap(call.callee);
  if (callee.type !== "Identifier") return false;
  const binding = lookup(mod, callee, callee.name);
  const node =
    binding?.kind === "def"
      ? binding.def.node
      : binding?.kind === "fn"
        ? binding.node
        : binding?.kind === "var"
          ? binding.declarator
          : null;
  if (!node) return false;
  const fn = node.type === "VariableDeclarator" ? unwrap(node.init) : node;
  const owner = binding?.kind === "def" ? binding.def.mod : mod;
  return Boolean(fn && FUNCTION_TYPES.has(fn.type) && isPartHelper(owner, fn));
}

function collect(
  mod: Mod,
  node: Node,
  component: string | null,
  into: Classes,
  depth = 0,
  under: string[] = [],
) {
  const expr = unwrap(node);
  if (!expr || depth > 12) return;
  const at = (choice: string) => [...under, branch(mod, expr, choice)];
  switch (expr.type) {
    case "Literal":
      if (typeof expr.value === "string")
        addWords(expr.value, into, under, false, false);
      return;
    case "TemplateLiteral":
      expr.quasis.forEach((q: Node, i: number) => {
        addWords(
          q.value.cooked ?? q.value.raw,
          into,
          under,
          i > 0,
          i < expr.quasis.length - 1,
        );
      });
      for (const e of expr.expressions)
        collect(mod, e, component, into, depth + 1, under);
      return;
    case "JSXExpressionContainer":
      collect(mod, expr.expression, component, into, depth, under);
      return;
    case "ConditionalExpression":
      collect(mod, expr.consequent, component, into, depth + 1, at("then"));
      collect(mod, expr.alternate, component, into, depth + 1, at("else"));
      return;
    case "LogicalExpression":
      if (expr.operator !== "&&")
        collect(mod, expr.left, component, into, depth + 1, at("left"));
      collect(mod, expr.right, component, into, depth + 1, at("right"));
      return;
    case "BinaryExpression":
      if (expr.operator === "+") {
        collect(mod, expr.left, component, into, depth + 1, under);
        collect(mod, expr.right, component, into, depth + 1, under);
      }
      return;
    case "ArrayExpression":
      for (const e of expr.elements)
        if (e)
          collect(
            mod,
            e.type === "SpreadElement" ? e.argument : e,
            component,
            into,
            depth + 1,
            under,
          );
      return;
    case "ObjectExpression":
      for (const p of expr.properties) {
        if (p.type === "SpreadElement")
          collect(mod, p.argument, component, into, depth + 1, under);
        else if (keyName(p))
          addWords(
            keyName(p) as string,
            into,
            [...under, branch(mod, p, "key")],
            false,
            false,
          );
      }
      return;
    case "Identifier": {
      const ref = component ? propRef(mod, expr, expr.name) : null;
      if (ref && ref.component === component) {
        if (ref.kind === "prop" && ref.key === "className")
          into.forwards = true;
        return;
      }
      if (expr.name === "undefined") return;
      const binding = lookup(mod, expr, expr.name);
      if (
        binding?.kind === "var" &&
        binding.declarator.id.type === "Identifier" &&
        binding.declarator.init
      )
        collect(
          mod,
          binding.declarator.init,
          component,
          into,
          depth + 1,
          under,
        );
      else if (
        binding?.kind === "def" &&
        binding.def.node.type === "VariableDeclarator" &&
        binding.def.node.init
      )
        collect(
          binding.def.mod,
          binding.def.node.init,
          null,
          into,
          depth + 1,
          under,
        );
      else
        into.unread.add(`${mod.shown}:${lineOf(mod, expr.start)} ${expr.name}`);
      return;
    }
    case "MemberExpression": {
      const object = unwrap(expr.object);
      const key = memberKey(expr);
      if (
        component &&
        key === "className" &&
        object.type === "Identifier" &&
        propsSource(mod, object, 0) === component
      ) {
        into.forwards = true;
        return;
      }
      // `name.className` out of an object a constant or a helper (`nameState(level)`) builds;
      // `NARROW[size]` reads each property, one branch apiece.
      let read = false;
      for (const found of objectsOf(mod, object, 0)) {
        for (const p of found.expr.properties) {
          if (p.type === "Property" && (key === null || keyName(p) === key)) {
            read = true;
            collect(
              found.mod,
              p.value,
              null,
              into,
              depth + 1,
              key === null ? at(`[${keyName(p)}]`) : under,
            );
          }
        }
      }
      if (!read)
        into.unread.add(
          `${mod.shown}:${lineOf(mod, expr.start)} ${key ?? "[…]"}`,
        );
      return;
    }
    case "CallExpression": {
      const callee = unwrap(expr.callee);
      const part = partOfCall(mod, expr);
      if (part !== null) {
        addWord(`cls:orz-${part}`, into, under);
        return;
      }
      if (callsPartHelper(mod, expr)) return; // a site of its own
      if (callee.type === "Identifier" && CLASS_JOINERS.has(callee.name)) {
        for (const arg of expr.arguments)
          collect(mod, arg, component, into, depth + 1, under);
        return;
      }
      // A helper that builds the list from what it is handed: its returns, and the component's
      // className if it is handed in.
      for (const arg of expr.arguments) {
        const probe = newClasses();
        collect(mod, arg, component, probe, depth + 1);
        if (probe.forwards) into.forwards = true;
      }
      const returns = callReturns(mod, expr);
      if (returns.length === 0)
        into.unread.add(
          `${mod.shown}:${lineOf(mod, expr.start)} ${callee.name ?? callee.type}()`,
        );
      returns.forEach((found, i) => {
        collect(
          found.mod,
          found.expr,
          null,
          into,
          depth + 1,
          returns.length > 1 ? at(`return${i}`) : under,
        );
      });
      return;
    }
    default:
      into.unread.add(`${mod.shown}:${lineOf(mod, expr.start)} ${expr.type}`);
      return;
  }
}

/** A member read's key, or null when it is computed from something other than a literal. */
const memberKey = (expr: Node): string | null =>
  expr.computed
    ? expr.property.type === "Literal"
      ? String(expr.property.value)
      : null
    : expr.property.name;

/** What a call to a helper of the workspace returns: each return of its own body. */
function callReturns(mod: Mod, call: Node): { mod: Mod; expr: Node }[] {
  const callee = unwrap(call.callee);
  if (callee.type !== "Identifier" || /^[A-Z][a-z]/.test(callee.name))
    return [];
  const binding = lookup(mod, callee, callee.name);
  let owner = mod;
  let fn: Node = null;
  if (binding?.kind === "fn") fn = binding.node;
  else if (binding?.kind === "var") fn = unwrap(binding.declarator.init);
  else if (binding?.kind === "def") {
    owner = binding.def.mod;
    fn =
      binding.def.node.type === "VariableDeclarator"
        ? unwrap(binding.def.node.init)
        : binding.def.node;
  }
  if (!fn || !FUNCTION_TYPES.has(fn.type)) return [];
  if (fn.body.type !== "BlockStatement") return [{ mod: owner, expr: fn.body }];
  const found: { mod: Mod; expr: Node }[] = [];
  const visit = (node: Node) => {
    if (!node || typeof node.type !== "string" || FUNCTION_TYPES.has(node.type))
      return;
    if (node.type === "ReturnStatement" && node.argument)
      found.push({ mod: owner, expr: node.argument });
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) for (const child of value) visit(child);
      else if (value && typeof value === "object") visit(value);
    }
  };
  for (const statement of fn.body.body) visit(statement);
  return found;
}

/** The object literals an expression may be: a constant's, or what a helper returns. */
function objectsOf(
  mod: Mod,
  node: Node,
  depth: number,
): { mod: Mod; expr: Node }[] {
  const expr = unwrap(node);
  if (!expr || depth > 6) return [];
  switch (expr.type) {
    case "ObjectExpression":
      return [{ mod, expr }];
    case "ConditionalExpression":
      return [
        ...objectsOf(mod, expr.consequent, depth + 1),
        ...objectsOf(mod, expr.alternate, depth + 1),
      ];
    case "CallExpression":
      return callReturns(mod, expr).flatMap((found) =>
        objectsOf(found.mod, found.expr, depth + 1),
      );
    case "LogicalExpression":
      return [
        ...(expr.operator === "&&" ? [] : objectsOf(mod, expr.left, depth + 1)),
        ...objectsOf(mod, expr.right, depth + 1),
      ];
    case "MemberExpression": {
      const key = memberKey(expr);
      return objectsOf(mod, expr.object, depth + 1).flatMap((found) =>
        found.expr.properties
          .filter(
            (p: Node) =>
              p.type === "Property" && (key === null || keyName(p) === key),
          )
          .flatMap((p: Node) => objectsOf(found.mod, p.value, depth + 1)),
      );
    }
    case "Identifier": {
      const binding = lookup(mod, expr, expr.name);
      if (
        binding?.kind === "var" &&
        binding.declarator.id.type === "Identifier" &&
        binding.declarator.init
      )
        return objectsOf(mod, binding.declarator.init, depth + 1);
      if (
        binding?.kind === "def" &&
        binding.def.node.type === "VariableDeclarator" &&
        binding.def.node.init
      )
        return objectsOf(binding.def.mod, binding.def.node.init, depth + 1);
      return [];
    }
    default:
      return [];
  }
}

/** A dimension's value at a site: values (and whether it may be left out), any, or one of the props. */
type DimExpr =
  | { kind: "values"; values: Set<string>; absent: boolean }
  | { kind: "any" }
  | { kind: "param"; key: string; fallback: string | null };
type DimValue = Exclude<DimExpr, { kind: "param" }>;

const ABSENT: DimValue = { kind: "values", values: new Set(), absent: true };
const ANY: DimValue = { kind: "any" };

function union(a: DimExpr, b: DimExpr): DimExpr {
  if (
    a.kind === "any" ||
    b.kind === "any" ||
    a.kind === "param" ||
    b.kind === "param"
  )
    return ANY;
  return {
    kind: "values",
    values: new Set([...a.values, ...b.values]),
    absent: a.absent || b.absent,
  };
}

function dimOf(
  mod: Mod,
  node: Node,
  component: string | null,
  depth = 0,
): DimExpr {
  const expr = unwrap(node);
  if (!expr || depth > 8) return ANY;
  switch (expr.type) {
    case "JSXExpressionContainer":
      return dimOf(mod, expr.expression, component, depth);
    case "Literal":
      if (typeof expr.value === "string")
        return { kind: "values", values: new Set([expr.value]), absent: false };
      return expr.value === null ? ABSENT : ANY;
    case "ConditionalExpression":
      return union(
        dimOf(mod, expr.consequent, component, depth + 1),
        dimOf(mod, expr.alternate, component, depth + 1),
      );
    case "LogicalExpression": {
      if (expr.operator === "&&")
        return union(ABSENT, dimOf(mod, expr.right, component, depth + 1));
      const left = dimOf(mod, expr.left, component, depth + 1);
      const right = dimOf(mod, expr.right, component, depth + 1);
      // `variant ?? "ghost"`: the prop, or the component's own default.
      if (
        left.kind === "param" &&
        left.fallback === null &&
        right.kind === "values" &&
        right.values.size === 1 &&
        !right.absent
      )
        return { kind: "param", key: left.key, fallback: [...right.values][0] };
      return union(left, right);
    }
    case "Identifier": {
      if (expr.name === "undefined") return ABSENT;
      const ref = component ? propRef(mod, expr, expr.name) : null;
      if (ref?.kind === "prop" && ref.component === component) {
        const fallback = unwrap(ref.fallback);
        return {
          kind: "param",
          key: ref.key,
          fallback:
            fallback?.type === "Literal" && typeof fallback.value === "string"
              ? fallback.value
              : null,
        };
      }
      const binding = lookup(mod, expr, expr.name);
      if (
        binding?.kind === "var" &&
        binding.declarator.id.type === "Identifier" &&
        binding.declarator.init
      )
        return dimOf(mod, binding.declarator.init, component, depth + 1);
      return ANY;
    }
    case "MemberExpression": {
      const object = unwrap(expr.object);
      if (
        component &&
        !expr.computed &&
        object.type === "Identifier" &&
        propsSource(mod, object, 0) === component
      )
        return { kind: "param", key: expr.property.name, fallback: null };
      return ANY;
    }
    default:
      return ANY;
  }
}

// ---------------------------------------------------------------- sites

interface Site {
  mod: Mod;
  line: number;
  /** A component's or helper's def key, or `part:<p>` for where a part's class is handed out. */
  target: string;
  component: string | null;
  classes: Classes;
  attrs: Map<string, DimExpr>;
  /** The component's props are spread onto the element, all but `excluded`. */
  spread: { excluded: Set<string> } | null;
}

const PART_TARGET = "part:";

const lineOf = (mod: Mod, offset: number) => {
  let lo = 0;
  let hi = mod.lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (mod.lineStarts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
};

function sourceFiles(dir: string, into: string[]) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) sourceFiles(path, into);
    else if (
      /\.tsx?$/.test(entry.name) &&
      !/\.d\.ts$/.test(entry.name) &&
      !/\.(test|stories)\.tsx?$/.test(entry.name)
    )
      into.push(path);
  }
}

const files: string[] = [];
for (const dir of readdirSync(join(ROOT, "packages"))) {
  const src = join(ROOT, "packages", dir, "src");
  if (existsSync(src)) sourceFiles(src, files);
}
sourceFiles(join(ROOT, "apps/docs/src"), files);
files.sort();

/** A JSX element's class sink: the className attribute of the element it is on. */
function jsxElementOf(mod: Mod, attr: Node): Node | null {
  const opening = mod.parent.get(attr);
  return opening?.type === "JSXOpeningElement" ? opening : null;
}

/**
 * Where the classes a part's call hands out land: the className attribute of the element they
 * are on, or the return of the helper they are built in, or, through a variable, wherever it is
 * used. Each is the top of a class list, and the element it is on, null for a helper's return.
 */
function sinksOf(
  mod: Mod,
  node: Node,
  depth = 0,
): { top: Node; element: Node | null }[] {
  if (depth > 6) return [];
  let at = node;
  for (let up = mod.parent.get(at); up; at = up, up = mod.parent.get(up)) {
    if (
      up.type === "TemplateLiteral" ||
      up.type === "BinaryExpression" ||
      up.type === "ConditionalExpression" ||
      up.type === "LogicalExpression" ||
      up.type === "ArrayExpression" ||
      up.type === "SpreadElement" ||
      WRAPPERS.has(up.type) ||
      (up.type === "CallExpression" &&
        unwrap(up.callee).type === "Identifier" &&
        CLASS_JOINERS.has(unwrap(up.callee).name))
    )
      continue;
    if (up.type === "JSXExpressionContainer") {
      const attr = mod.parent.get(up);
      if (attr?.type === "JSXAttribute" && attr.name.name === "className")
        return [{ top: up, element: jsxElementOf(mod, attr) }];
      return [];
    }
    if (up.type === "ReturnStatement" || FUNCTION_TYPES.has(up.type))
      return [{ top: at, element: null }];
    if (
      up.type === "VariableDeclarator" &&
      up.init === at &&
      up.id.type === "Identifier"
    ) {
      const name = up.id.name;
      const scope = mod.parent.get(mod.parent.get(up));
      const found: { top: Node; element: Node | null }[] = [];
      walk(scope, null, (ref) => {
        if (
          ref.type === "Identifier" &&
          ref.name === name &&
          ref !== up.id &&
          lookup(mod, ref, name)?.kind === "var"
        )
          found.push(...sinksOf(mod, ref, depth + 1));
      });
      return found;
    }
    return [];
  }
  return [];
}

/** Every element that renders a component (`<X …>`), every call to a helper, every part's call. */
interface Candidate {
  mod: Mod;
  node: Node;
  target: string;
  /** For a part's call, where its classes land. */
  sink?: { top: Node; element: Node | null };
}
const candidates: Candidate[] = [];

/** The top-level def a name at `node` stands for, in the workspace. */
function defOf(
  mod: Mod,
  node: Node,
  name: string,
): { mod: Mod; name: string } | null {
  const binding = lookup(mod, node, name);
  return binding?.kind === "def"
    ? binding.def
    : binding?.kind === "fn"
      ? { mod, name }
      : binding?.kind === "var" &&
          binding.declarator.id.type === "Identifier" &&
          mod.decls.get(name) === binding.declarator
        ? { mod, name }
        : null;
}

/** The def a JSX element's name renders, when it is a component of the workspace. */
function jsxDef(mod: Mod, node: Node): { mod: Mod; name: string } | null {
  if (node.name.type !== "JSXIdentifier" || !/^[A-Z]/.test(node.name.name))
    return null;
  return defOf(mod, node, node.name.name);
}

for (const file of files) {
  const mod = load(file);
  walk(mod.program, null, (node) => {
    if (node.type === "JSXOpeningElement") {
      const def = jsxDef(mod, node);
      if (def) candidates.push({ mod, node, target: defKey(def) });
    } else if (node.type === "CallExpression") {
      const part = partOfCall(mod, node);
      if (part !== null) {
        if (!PARTS.has(part)) return;
        for (const sink of sinksOf(mod, node)) {
          // A part's class handed to a component of the workspace is attached to the part that
          // component draws (5), not that part's own element.
          if (sink.element && jsxDef(mod, sink.element)) continue;
          candidates.push({
            mod,
            node,
            target: `${PART_TARGET}${part}`,
            sink,
          });
        }
        return;
      }
      const callee = unwrap(node.callee);
      if (callee.type !== "Identifier") return;
      const def = defOf(mod, node, callee.name);
      if (def) candidates.push({ mod, node, target: defKey(def) });
    }
  });
}

function siteOf(candidate: Candidate): Site {
  const { mod, node, target } = candidate;
  const component = enclosingComponent(mod, node);
  const classes = newClasses();
  const attrs = new Map<string, DimExpr>();
  let spread: Site["spread"] = null;
  let line = lineOf(mod, node.start);
  const spreadOf = (argument: Node) => {
    if (!component) return;
    const arg = unwrap(argument);
    if (arg.type !== "Identifier") return;
    const ref = propRef(mod, arg, arg.name);
    if (ref?.component !== component) return;
    if (ref.kind === "props") spread = { excluded: new Set() };
    else if (ref.kind === "rest") spread = { excluded: ref.excluded };
  };
  let classNameGiven = false;
  if (target.startsWith(PART_TARGET)) {
    // Its dimensions are the call's input; the rest of the list it lands in is on the same element.
    const input = unwrap(node.arguments[1]);
    if (input?.type === "ObjectExpression") {
      for (const p of input.properties) {
        if (p.type === "SpreadElement") spreadOf(p.argument);
        else if (keyName(p))
          attrs.set(keyName(p) as string, dimOf(mod, p.value, component));
      }
    } else if (input) spreadOf(input);
    const sink = candidate.sink;
    if (sink) {
      line = lineOf(mod, sink.top.start);
      collect(mod, sink.top, component, classes);
      // The part's own class is no caller's.
      classes.tokens.delete(`cls:orz-${target.slice(PART_TARGET.length)}`);
    }
    classNameGiven = true;
  } else if (node.type === "JSXOpeningElement") {
    for (const attr of node.attributes) {
      if (attr.type === "JSXSpreadAttribute") {
        spreadOf(attr.argument);
        continue;
      }
      if (attr.name.type !== "JSXIdentifier") continue;
      const name = attr.name.name;
      if (name === "className") {
        classNameGiven = true;
        line = lineOf(mod, attr.start);
        if (attr.value) collect(mod, attr.value, component, classes);
      } else if (attr.value) {
        attrs.set(name, dimOf(mod, attr.value, component));
      } else {
        attrs.set(name, ANY);
      }
    }
    // With asChild, Slot merges the child's className into the element's.
    if (attrs.has("asChild")) {
      const children = (mod.parent.get(node)?.children ?? []).filter(
        (c: Node) =>
          c.type === "JSXElement" ||
          (c.type === "JSXText" ? c.value.trim() !== "" : c.type !== "JSXText"),
      );
      const child =
        children.length === 1 && children[0].type === "JSXElement"
          ? children[0].openingElement
          : null;
      for (const attr of child?.attributes ?? []) {
        if (
          attr.type === "JSXAttribute" &&
          attr.name.name === "className" &&
          attr.value
        ) {
          if (!classNameGiven) line = lineOf(mod, attr.start);
          collect(mod, attr.value, component, classes);
        }
      }
    }
  } else {
    const options = unwrap(node.arguments[0]);
    if (options?.type === "ObjectExpression") {
      for (const p of options.properties) {
        if (p.type === "SpreadElement") {
          spreadOf(p.argument);
          continue;
        }
        const key = keyName(p);
        if (!key) continue;
        if (key === "className") {
          classNameGiven = true;
          line = lineOf(mod, p.start);
          collect(mod, p.value, component, classes);
        } else {
          attrs.set(key, dimOf(mod, p.value, component));
        }
      }
    }
    // `cn(buttonVariants({ … }), "more")`: the rest of the list lands on the same element.
    const up = mod.parent.get(node);
    const outer = up && WRAPPERS.has(up.type) ? mod.parent.get(up) : up;
    if (
      outer?.type === "CallExpression" &&
      unwrap(outer.callee).type === "Identifier" &&
      CLASS_JOINERS.has(unwrap(outer.callee).name)
    ) {
      for (const arg of outer.arguments)
        if (unwrap(arg) !== node) collect(mod, arg, component, classes);
    }
  }
  const s = spread as Site["spread"];
  if (!classNameGiven && s && !s.excluded.has("className"))
    classes.forwards = true;
  return { mod, line, target, component, classes, attrs, spread: s };
}

// A component forwards a prop when an element it renders hands it on to a key that reaches a
// part: the className, or a dimension, of where a part's class is handed out, or a key another
// forwarder hands on. The keys grow until none is added; a forwarder's inner sites are the
// elements that hand one on.
const forwarders = new Map<string, Site[]>();
const sites: Site[] = [];
{
  const keys = new Map<string, Set<string>>();
  for (const part of PARTS)
    keys.set(
      `${PART_TARGET}${part}`,
      new Set(["className", ...Object.keys(CONTRACT[part])]),
    );
  const built = new Map<Candidate, Site>();
  const handsOn = (site: Site, target: Set<string>) => {
    const on = new Set<string>();
    if (site.classes.forwards && target.has("className")) on.add("className");
    for (const [key, expr] of site.attrs)
      if (target.has(key) && expr.kind === "param") on.add(expr.key);
    if (site.spread) {
      for (const key of target) {
        if (
          key !== "className" &&
          !site.attrs.has(key) &&
          !site.spread.excluded.has(key)
        )
          on.add(key);
      }
    }
    return on;
  };
  let grew = true;
  while (grew) {
    grew = false;
    for (const candidate of candidates) {
      const target = keys.get(candidate.target);
      if (!target) continue;
      let site = built.get(candidate);
      if (!site) {
        site = siteOf(candidate);
        built.set(candidate, site);
        sites.push(site);
      }
      if (!site.component) continue;
      const own = `${candidate.mod.abs}#${site.component}`;
      const on = handsOn(site, target);
      if (on.size === 0) continue;
      const mine = keys.get(own) ?? new Set<string>();
      keys.set(own, mine);
      for (const key of on) {
        if (!mine.has(key)) {
          mine.add(key);
          grew = true;
        }
      }
      const inner = forwarders.get(own) ?? [];
      forwarders.set(own, inner);
      if (!inner.includes(site)) inner.push(site);
    }
  }
}

// ---------------------------------------------------------------- paths from a site to a part

interface Path {
  levels: Site[];
  part: string;
  dims: Dims;
}

function settle(expr: DimExpr, env: Map<string, DimValue>): DimValue {
  if (expr.kind !== "param") return expr;
  const given = env.get(expr.key);
  const fallback: DimValue =
    expr.fallback === null
      ? ABSENT
      : { kind: "values", values: new Set([expr.fallback]), absent: false };
  if (!given) return fallback;
  if (given.kind === "values" && given.absent)
    return union({ ...given, absent: false }, fallback) as DimValue;
  return given;
}

function dimAt(site: Site, key: string, env: Map<string, DimValue>): DimValue {
  const expr = site.attrs.get(key);
  if (expr) return settle(expr, env);
  if (site.spread && !site.spread.excluded.has(key))
    return settle({ kind: "param", key, fallback: null }, env);
  return ABSENT;
}

function paths(
  site: Site,
  env: Map<string, DimValue>,
  levels: Site[],
  seen: Set<string>,
  into: Path[],
) {
  const here = [...levels, site];
  if (site.target.startsWith(PART_TARGET)) {
    const part = site.target.slice(PART_TARGET.length);
    const dims: Dims = {};
    for (const [dim, { default: fallback }] of Object.entries(CONTRACT[part])) {
      const value = dimAt(site, dim, env);
      dims[dim] =
        value.kind === "any"
          ? null
          : new Set([
              ...value.values,
              ...(value.absent || value.values.size === 0
                ? [fallback ?? "none"]
                : []),
            ]);
    }
    into.push({ levels: here, part, dims });
    return;
  }
  if (seen.has(site.target)) return;
  const next = new Map<string, DimValue>();
  for (const [key, expr] of site.attrs) next.set(key, settle(expr, env));
  if (site.spread) {
    for (const [key, value] of env)
      if (!site.attrs.has(key) && !site.spread.excluded.has(key))
        next.set(key, value);
  }
  const inside = new Set(seen).add(site.target);
  for (const inner of forwarders.get(site.target) ?? [])
    paths(inner, next, inner.classes.forwards ? here : [], inside, into);
}

// ---------------------------------------------------------------- findings

const rules = await partRules();

interface Finding {
  file: string;
  line: number;
  token: string;
  shown: string;
  props: Set<string>;
}
const findings = new Map<string, Finding>();
const rest = new Map<string, Finding>();
let pathCount = 0;

function record(
  into: Map<string, Finding>,
  file: string,
  line: number,
  token: string,
  shown: string,
  props: Iterable<string>,
) {
  const key = `${file}:${line} ${token} ${shown}`;
  const entry = into.get(key) ?? {
    file,
    line,
    token,
    shown,
    props: new Set<string>(),
  };
  for (const prop of props) entry.props.add(prop);
  into.set(key, entry);
}

/** A declaration that may take a state's look away, and the write-backs beside it. */
interface Declaration {
  file: string;
  line: number;
  token: string;
  props: string[];
  /** The branches each place it is written sits under. */
  places: string[][];
  /** Only rules of these parts are shadowed by it (an attached part's against its host's). */
  against: ReadonlySet<string> | null;
}
interface WriteBack {
  states: (string[] | null)[];
  props: string[];
  under: string[];
}

/** The rules of an attached part: its rest rules as declarations, its state rules as write-backs. */
function attachedRules(
  part: string,
  host: string,
  dims: Dims,
  attached: ReadonlySet<string>,
): { rest: PartRule[]; states: PartRule[] } {
  const own = (rules.get(part) ?? []).filter((rule) =>
    ruleApplies(rule, host, dims, attached),
  );
  return {
    rest: own.filter((rule) => rule.states.size === 0),
    states: own.filter((rule) => rule.states.size > 0),
  };
}

/** Each declaration's shadowed rules, and the lines they make. */
async function judge(
  declarations: Declaration[],
  applying: PartRule[],
  pool: WriteBack[],
) {
  for (const declaration of declarations) {
    if (declaration.props.length === 0) continue;
    for (const rule of applying) {
      if (
        declaration.against &&
        ![...rule.parts].some((part) => declaration.against?.has(part))
      )
        continue;
      const shadowed = rule.props.filter((ruleProp) =>
        declaration.props.some((p) => overlaps(p, ruleProp)),
      );
      if (shadowed.length === 0) continue;
      let hit = shadowed;
      if (rule.states.size > 0) {
        // Left where some place of the declaration has no write-back that is there whenever it is.
        const left = new Set<string>();
        for (const under of declaration.places) {
          let open = shadowed;
          for (const handler of pool) {
            if (!handler.under.every((b) => under.includes(b))) continue;
            if (!writesBack(handler.states, rule.states)) continue;
            open = open.filter(
              (ruleProp) => !handler.props.some((p) => overlaps(p, ruleProp)),
            );
            if (open.length === 0) break;
          }
          for (const prop of open) left.add(prop);
        }
        hit = shadowed.filter((prop) => left.has(prop));
        if (hit.length === 0) continue;
      }
      record(
        rule.states.size > 0 ? findings : rest,
        declaration.file,
        declaration.line,
        declaration.token,
        rule.shown,
        hit,
      );
    }
  }
}

const dimText = (values: Set<string> | null) =>
  values === null ? "any" : [...values].sort().join("|");

// 1, 2 and 5: the class lists that reach a part's element.
for (const site of sites) {
  const found: Path[] = [];
  paths(site, new Map(), [], new Set(), found);
  for (const path of found) {
    pathCount++;
    if (showSites) {
      process.stderr.write(
        `${path.levels.map((l) => `${l.mod.shown}:${l.line}`).join(" > ")}  ${path.part} ${Object.entries(
          path.dims,
        )
          .map(([dim, values]) => `${dim}=${dimText(values)}`)
          .join(" ")}\n`,
      );
    }
    const attached = new Set<string>();
    for (const level of path.levels)
      for (const token of level.classes.tokens.keys())
        if (token.startsWith("cls:")) {
          const part = partOfClass(token.slice(4));
          if (part && part !== path.part) attached.add(part);
        }
    const applying = [
      ...new Set(
        [path.part, ...attached].flatMap((part) => rules.get(part) ?? []),
      ),
    ].filter((rule) => ruleApplies(rule, path.part, path.dims, attached));
    const pool: WriteBack[] = [];
    const declarations: Declaration[] = [];
    for (const level of path.levels) {
      for (const [token, places] of level.classes.tokens) {
        if (token.startsWith("cls:")) {
          const part = partOfClass(token.slice(4));
          if (!part || part === path.part) continue;
          const own = attachedRules(part, path.part, path.dims, attached);
          for (const rule of own.states)
            for (const under of places)
              pool.push({
                states: [...rule.states].map((state) => [state]),
                props: rule.props,
                under,
              });
          const props = own.rest.flatMap((rule) => rule.props);
          declarations.push({
            file: level.mod.shown,
            line: level.line,
            token: `cls("${token.slice(4)}")`,
            props,
            places,
            against: new Set([path.part]),
          });
          continue;
        }
        const { variants, base } = splitVariants(token);
        if (variants.length > 0) {
          const props = await propsOf(base);
          if (props.length === 0) continue;
          for (const under of places)
            pool.push({ states: variants.map(variantStates), props, under });
          continue;
        }
        declarations.push({
          file: level.mod.shown,
          line: level.line,
          token,
          props: await propsOf(token),
          places,
          against: null,
        });
      }
    }
    await judge(declarations, applying, pool);
  }
}

// 3: descendant variants that name a part, in any class list.
{
  /** Where a string sits: the attribute, declarator, property or return it belongs to. */
  const groupOf = (mod: Mod, node: Node): Node => {
    for (let up = mod.parent.get(node); up; up = mod.parent.get(up)) {
      if (
        up.type === "JSXAttribute" ||
        up.type === "VariableDeclarator" ||
        up.type === "Property" ||
        up.type === "ReturnStatement"
      )
        return up;
    }
    return mod.program;
  };
  const NAMES_PART = /slot=|orz-/;
  for (const file of files) {
    const mod = load(file);
    const groups = new Map<
      Node,
      { line: number; token: string; rule: CompiledRule; part: string }[]
    >();
    const strings: { node: Node; text: string }[] = [];
    walk(mod.program, null, (node) => {
      if (node.type === "Literal" && typeof node.value === "string")
        strings.push({ node, text: node.value });
      else if (node.type === "TemplateLiteral")
        for (const q of node.quasis)
          strings.push({ node: q, text: q.value.cooked ?? q.value.raw });
      else if (node.type === "JSXText")
        strings.push({ node, text: node.value });
    });
    for (const { node, text } of strings) {
      for (const token of text.split(/\s+/)) {
        if (
          !NAMES_PART.test(token) ||
          splitVariants(token).variants.length === 0
        )
          continue;
        for (const rule of await rulesOfCandidate(token)) {
          const compounds = compoundsOf(rule.selector);
          const subject = compounds[compounds.length - 1];
          if (subject.some((n) => n.type === "class" && n.value === token))
            continue;
          if (
            subject.some(
              (n) => n.type === "pseudo" && PSEUDO_ELEMENTS.has(n.value),
            )
          )
            continue;
          let part: string | null = null;
          for (const n of subject) {
            part =
              (n.type === "class"
                ? partOfClass(n.value)
                : partOfAttribute(n)) ?? part;
          }
          if (part === null || !PARTS.has(part)) continue;
          const group = groupOf(mod, node);
          const list = groups.get(group) ?? [];
          list.push({ line: lineOf(mod, node.start), token, rule, part });
          groups.set(group, list);
        }
      }
    }
    for (const list of groups.values()) {
      for (const part of new Set(list.map((each) => each.part))) {
        const mine = list.filter((each) => each.part === part);
        const declarations: Declaration[] = [];
        const pool: WriteBack[] = [];
        for (const { line, token, rule } of mine) {
          const compounds = compoundsOf(rule.selector);
          const states = new Set(rule.conditions.states);
          statesOf(compounds[compounds.length - 1], states);
          for (const ancestor of compounds.slice(0, -1)) {
            if (ancestor.some((n) => n.type === "class" && n.value === token))
              continue;
            const state = ancestorState(ancestor);
            if (state) states.add(state);
          }
          if (states.size === 0)
            declarations.push({
              file: mod.shown,
              line,
              token,
              props: rule.props,
              places: [[]],
              against: null,
            });
          else
            pool.push({
              states: [...states].map((state) => [state]),
              props: rule.props,
              under: [],
            });
        }
        await judge(declarations, rules.get(part) ?? [], pool);
      }
    }
  }
}

// 4: rules of the workspace's stylesheets that name a part, in a layer that outranks orz's.
{
  const sheets: string[] = [];
  const findSheets = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules" && entry.name !== "dist")
          findSheets(path);
      } else if (entry.name.endsWith(".css")) sheets.push(path);
    }
  };
  for (const dir of readdirSync(join(ROOT, "packages"))) {
    const pkg = join(ROOT, "packages", dir);
    if (!existsSync(join(pkg, "package.json"))) continue;
    for (const entry of readdirSync(pkg))
      if (entry.endsWith(".css")) sheets.push(join(pkg, entry));
    if (existsSync(join(pkg, "src"))) findSheets(join(pkg, "src"));
  }
  findSheets(join(ROOT, "apps/docs/src"));
  const LOSING = new Set(["properties", "theme", "base"]);
  /** A nested rule's selectors in full, `&` replaced by its parent's. */
  const fullSelectors = (rule: Node): string[] => {
    let parent = rule.parent;
    while (parent && parent.type !== "rule" && parent.type !== "root")
      parent = parent.parent;
    if (!parent || parent.type === "root") return rule.selectors;
    const outer = fullSelectors(parent);
    return outer.flatMap((o) =>
      rule.selectors.map((s: string) =>
        s.includes("&") ? s.replaceAll("&", o) : `${o} ${s}`,
      ),
    );
  };
  for (const sheet of [...new Set(sheets)].sort()) {
    if ([...LOOKS.values()].some((dir) => sheet.startsWith(`${dir}/`)))
      continue;
    const shown = display(sheet);
    let root: Node;
    try {
      root = postcss.parse(readSource(sheet), { from: sheet });
    } catch (error) {
      fail(`cannot read ${shown}: ${(error as Error).message}`);
    }
    const byPart = new Map<
      string,
      { declarations: Declaration[]; pool: WriteBack[] }
    >();
    const nodes: Node[] = [];
    root.walkRules((rule: Node) => {
      nodes.push(rule);
    });
    for (const rule of nodes) {
      let losing = false;
      for (let at = rule.parent; at && at.type !== "root"; at = at.parent) {
        if (at.type !== "atrule") continue;
        if (
          at.name === "layer" &&
          (at.params.startsWith("orz.") || LOSING.has(at.params.trim()))
        )
          losing = true;
        if (
          ["theme", "custom-variant", "utility", "keyframes"].includes(at.name)
        )
          losing = true;
      }
      if (losing) continue;
      const props: string[] = [];
      const applied: { variants: string[]; props: string[] }[] = [];
      for (const child of rule.nodes ?? []) {
        if (child.type === "decl") props.push(child.prop);
        else if (child.type === "atrule" && child.name === "apply") {
          for (const word of child.params.split(/\s+/).filter(Boolean)) {
            const { variants, base } = splitVariants(word);
            const set = await propsOf(base);
            if (variants.length === 0) props.push(...set);
            else applied.push({ variants, props: set });
          }
        }
      }
      if (props.length === 0 && applied.length === 0) continue;
      const conditions = conditionsOf(rule);
      for (const text of fullSelectors(rule)) {
        let selector: Node;
        try {
          selector = selectorParser().astSync(text).nodes[0];
        } catch {
          continue;
        }
        const compounds = compoundsOf(selector);
        const subject = compounds[compounds.length - 1];
        if (
          subject.some(
            (n) => n.type === "pseudo" && PSEUDO_ELEMENTS.has(n.value),
          )
        )
          continue;
        let part: string | null = null;
        for (const n of subject)
          part =
            (n.type === "class" ? partOfClass(n.value) : partOfAttribute(n)) ??
            part;
        if (part === null || !PARTS.has(part)) continue;
        const states = new Set(conditions.states);
        statesOf(subject, states);
        const entry = byPart.get(part) ?? { declarations: [], pool: [] };
        byPart.set(part, entry);
        const line = rule.source?.start?.line ?? 0;
        if (states.size === 0 && props.length > 0)
          entry.declarations.push({
            file: shown,
            line,
            token: bareSelector(text).replace(/\s+/g, " ").trim(),
            props,
            places: [[]],
            against: null,
          });
        else if (props.length > 0)
          entry.pool.push({
            states: [...states].map((state) => [state]),
            props,
            under: [],
          });
        for (const { variants, props: set } of applied)
          entry.pool.push({
            states: [
              ...[...states].map((state) => [state]),
              ...variants.map(variantStates),
            ],
            props: set,
            under: [],
          });
      }
    }
    for (const [part, { declarations, pool }] of byPart)
      await judge(declarations, rules.get(part) ?? [], pool);
  }
}

// ---------------------------------------------------------------- the accepted list and the report

interface Accepted {
  file: string;
  token: string;
  shown: string;
  props: string;
  reason: string;
  line: number;
}

function readAccepted(file: string): Accepted[] {
  if (!existsSync(file)) return [];
  const entries: Accepted[] = [];
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((text, i) => {
      if (text.trim() === "" || text.startsWith("#")) return;
      const columns = text.split("\t");
      if (columns.length !== 5 || !columns[4].startsWith("#"))
        fail(
          `${relative(ROOT, file)}:${i + 1}: want five tab-separated columns, the last a # reason`,
        );
      const [entryFile, token, shown, props, reason] = columns;
      entries.push({
        file: entryFile,
        token,
        shown,
        props,
        reason: reason.replace(/^#\s*/, ""),
        line: i + 1,
      });
    });
  return entries;
}

const accepted = readAccepted(acceptedFile);
const acceptedKey = (e: {
  file: string;
  token: string;
  shown: string;
  props: string;
}) => `${e.file}\t${e.token}\t${e.shown}\t${e.props}`;
const acceptedKeys = new Set(accepted.map(acceptedKey));
const matched = new Set<string>();

const propsText = (props: Set<string>) => [...props].join(", ");
const sorted = (entries: Map<string, Finding>) =>
  [...entries.values()].sort(
    (a, b) =>
      a.file.localeCompare(b.file) ||
      a.line - b.line ||
      a.token.localeCompare(b.token) ||
      a.shown.localeCompare(b.shown),
  );

let open = 0;
const lines: string[] = [];
for (const e of sorted(findings)) {
  const key = acceptedKey({ ...e, props: propsText(e.props) });
  const ok = acceptedKeys.has(key);
  if (ok) matched.add(key);
  else open++;
  lines.push(
    `${e.file}:${e.line}  ${e.token} shadows ${e.shown} on ${propsText(e.props)}${ok ? "  (accepted)" : ""}`,
  );
}
for (const e of sorted(rest))
  lines.push(
    `${e.file}:${e.line}  (rest) ${e.token} sets ${propsText(e.props)}, as ${e.shown} does`,
  );
const stale = accepted.filter((entry) => !matched.has(acceptedKey(entry)));
for (const entry of stale)
  lines.push(
    `stale: ${relative(ROOT, acceptedFile)}:${entry.line} ${entry.file}\t${entry.token}\t${entry.shown}\t${entry.props}`,
  );

const text = `${lines.join("\n")}\n`;
process.stdout.write(text);
if (out) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
}
const forwarding = [...forwarders.keys()].map((k) => k.split("#")[1]);
for (const [file, scratch] of replaced)
  process.stderr.write(
    `${relative(ROOT, file)} read from ${relative(ROOT, scratch)}\n`,
  );
process.stderr.write(
  `${files.length} files, ${sites.length} sites, ${forwarders.size} forwarding components or helpers (${forwarding.join(", ")}), ${pathCount} paths, ${[...rules.values()].flat().length} rules of ${[...looks].sort().join(", ")}; ${findings.size} findings (${findings.size - open} accepted, ${open} open), ${rest.size} at rest, ${stale.length} stale${out ? `; written to ${relative(ROOT, out)}` : ""}\n`,
);
if (showSites) {
  for (const site of sites) {
    if (site.classes.unread.size > 0)
      process.stderr.write(
        `unread at ${site.mod.shown}:${site.line}: ${[...site.classes.unread].join("; ")}\n`,
      );
  }
}
process.exitCode = open > 0 || stale.length > 0 ? 1 : 0;
