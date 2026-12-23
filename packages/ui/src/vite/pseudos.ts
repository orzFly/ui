// The pseudo-elements of the parts that their base files draw, and what a skin may not draw there.
// Most are hit areas: clear, larger than the part, and on many parts there for touch alone, so one
// a skin paints looks right under a mouse and shows as a block the size of a finger on a phone.
import type { AtRule, Container, Declaration, Root, Rule } from "postcss";
import selectorParser from "postcss-selector-parser";
import type { Problem } from "./check.ts";

export type PseudoName = "::before" | "::after";

/** What a base file draws on one pseudo-element of a part. */
export interface BasePseudo {
  /** A clear area that takes the press, or text the base puts there (a line's number). */
  use: "hit-area" | "text";
  /** The pointers it is there for. */
  pointer: "any" | "coarse";
  /** What the part's element matches as well where it is there, `[data-draggable]`. */
  when?: string;
}

export type PartPseudos = { readonly [P in PseudoName]?: BasePseudo };

/** One element a rule on a pseudo-element is about: its parts, and what else its selector asks of it. */
interface Subject {
  parts: readonly string[];
  conditions: readonly string[];
}

const NOTHING: Subject = { parts: [], conditions: [] };

const partOf = (className: string) =>
  className.startsWith("orz-")
    ? className.slice("orz-".length).split("--")[0]
    : undefined;

/** The nodes of a selector's last compound, those about the element it selects. */
function subjectNodes(selector: selectorParser.Selector) {
  const nodes: readonly selectorParser.Node[] = selector.nodes;
  return nodes.slice(
    nodes.findLastIndex(({ type }) => type === "combinator") + 1,
  );
}

const PSEUDO_RE = /::?(?:before|after)\b/i;
// The page's pointer, forced under a `data-pointer`: theme.css's `touch` variant writes it on the part.
const FORCED_POINTER_RE = /\[data-pointer\]/;

/** The elements `selector` may select, one for each choice an `:is()` or `:where()` gives. */
function subjectsOf(selector: selectorParser.Selector): Subject[] {
  let subjects = [NOTHING];
  for (const node of subjectNodes(selector)) {
    if (node.type === "pseudo") {
      const text = node.toString();
      if (PSEUDO_RE.test(node.value) || FORCED_POINTER_RE.test(text)) continue;
    }
    if (node.type === "pseudo" && /^:(?:is|where)$/.test(node.value)) {
      const choices = node.nodes.flatMap(subjectsOf);
      subjects = subjects.flatMap(({ parts, conditions }) =>
        choices.map((choice) => ({
          parts: [...parts, ...choice.parts],
          conditions: [...conditions, ...choice.conditions],
        })),
      );
      continue;
    }
    const part = node.type === "class" ? partOf(node.value) : undefined;
    subjects = subjects.map(({ parts, conditions }) =>
      part === undefined
        ? { parts, conditions: [...conditions, node.toString().trim()] }
        : { parts: [...parts, part], conditions },
    );
  }
  return subjects;
}

/** A rule's selector with the rules it is nested in written into it. */
function flatSelector(rule: Rule): string {
  let above: Container | undefined = rule.parent as Container | undefined;
  while (above && above.type !== "rule") above = above.parent as Container;
  if (!above) return rule.selector;
  const parent = `:is(${flatSelector(above as Rule)})`;
  return rule.selectors
    .map((selector) =>
      selector.includes("&")
        ? selector.replaceAll("&", parent)
        : `${parent} ${selector}`,
    )
    .join(", ");
}

/** Each part's pseudo-element a rule is about. */
function pseudosOf(rule: Rule): (Subject & { name: PseudoName })[] {
  const text = flatSelector(rule);
  if (!PSEUDO_RE.test(text)) return [];
  return selectorParser()
    .astSync(text)
    .nodes.flatMap((selector) => {
      const pseudo = subjectNodes(selector).find(
        (node) => node.type === "pseudo" && PSEUDO_RE.test(node.value),
      );
      if (pseudo === undefined) return [];
      const name =
        `::${pseudo.value?.replaceAll(":", "").toLowerCase()}` as PseudoName;
      return subjectsOf(selector).map((subject) => ({ ...subject, name }));
    });
}

function atRulesOver(node: Declaration | Rule): AtRule[] {
  const found: AtRule[] = [];
  for (
    let above = node.parent as Container | undefined;
    above && above.type !== "root";
    above = above.parent as Container | undefined
  )
    if (above.type === "atrule") found.push(above as unknown as AtRule);
  return found;
}

/** The rule a declaration is in, whatever at-rules stand between. */
function nearestRule(decl: Declaration): Rule | undefined {
  let above = decl.parent as Container | undefined;
  while (above && above.type !== "rule") above = above.parent as Container;
  return above as Rule | undefined;
}

const EMPTY_RE = /^(["'])\1(?:\s*\/.*)?$/;
// Each branch of what theme.css's `touch` variant compiles to is in one of these.
const COARSE_RE = /pointer:\s*coarse/;

/**
 * What compiled base files draw on the pseudo-elements of parts, by part. A rule without `content`
 * draws nothing: it places what the part's look puts there.
 */
export function basePseudos(roots: Iterable<Root>): Map<string, PartPseudos> {
  const found = new Map<string, PartPseudos>();
  for (const root of roots)
    root.walkDecls("content", (decl) => {
      if (decl.parent?.type !== "rule") return;
      const rule = decl.parent as Rule;
      const pointer = atRulesOver(rule).some(({ params }) =>
        COARSE_RE.test(params),
      )
        ? "coarse"
        : "any";
      for (const { parts, conditions, name } of pseudosOf(rule)) {
        const when = conditions.join("");
        for (const part of parts) {
          const other = found.get(part)?.[name];
          found.set(part, {
            ...found.get(part),
            [name]: {
              use: EMPTY_RE.test(decl.value) ? "hit-area" : "text",
              pointer: other?.pointer === "any" ? "any" : pointer,
              ...(when === "" || (other && other.when !== when)
                ? {}
                : { when }),
            } satisfies BasePseudo,
          });
        }
      }
    });
  return found;
}

const LINE_RE =
  /^(?:border|outline)(?!.*(?:radius|collapse|spacing|offset|image-(?:slice|width|outset|repeat)))/;
const FILL_RE =
  /^(?:background(?:-color|-image)?|box-shadow|(?:-webkit-)?backdrop-filter)$/;
const CLEAR = new Set([
  "0",
  "0px",
  "none",
  "transparent",
  "initial",
  "unset",
  "revert",
  "revert-layer",
]);
const SHOWN_RE = /(["'])(?!\1).+?\1|\b(?:url|attr|counters?)\(|-quote\b/;

/** Whether a declaration makes a clear box show. */
function paints({ prop, value }: Declaration): boolean {
  const name = prop.toLowerCase();
  if (name === "content")
    return !EMPTY_RE.test(value.trim()) && SHOWN_RE.test(value);
  const words = value.toLowerCase().split(/\s+/);
  // One word of these is enough to leave a line undrawn: no width, no style or no colour.
  if (LINE_RE.test(name)) return !words.some((word) => CLEAR.has(word));
  return FILL_RE.test(name) && !words.every((word) => CLEAR.has(word));
}

/** Whether a media query keeps its rules from every page whose pointer is coarse, in each of its choices. */
const finePointerOnly = (params: string) =>
  params
    .split(/,|\bor\b/i)
    .every(
      (query) =>
        /\bnot\s+(?:all\s+and\s+)?\(\s*pointer\s*:\s*coarse\s*\)/i.test(
          query,
        ) || /(?<!\bnot\s*)\(\s*pointer\s*:\s*(?:fine|none)\s*\)/i.test(query),
    );

/** Whether `conditions` say the element is one `when` leaves out. */
const ruledOut = (when: string, conditions: readonly string[]) =>
  conditions.includes(/^:not\((.*)\)$/.exec(when)?.[1] ?? `:not(${when})`);

const listed = (parts: readonly string[], name: PseudoName) =>
  parts.map((part) => `.orz-${part}${name}`).join(", ");

const onHitArea = (
  parts: readonly string[],
  name: PseudoName,
  properties: readonly string[],
  { pointer }: BasePseudo,
) => {
  const other = name === "::after" ? "::before" : "::after";
  const touch = pointer === "coarse";
  return `orz: ${properties.join(", ")} on ${listed(parts, name)} shows a hit area, which its base draws clear${touch ? " and on touch the size of a finger" : ""}; draw on ${other}${touch ? ", or in @media (pointer: fine)" : ""}`;
};

const onText = (parts: readonly string[], name: PseudoName) =>
  `orz: content on ${listed(parts, name)} replaces the text its base writes there`;

/** Each rule of a skin that draws on a pseudo-element a part's base file draws, at its first such declaration. */
export function pseudoProblems(
  root: Root,
  pseudos: ReadonlyMap<string, PartPseudos>,
): Problem[] {
  const problems: Problem[] = [];
  root.walkRules((rule) => {
    const about = pseudosOf(rule);
    if (about.length === 0) return;
    const found = new Map<
      string,
      {
        base: BasePseudo;
        name: PseudoName;
        parts: Set<string>;
        properties: Set<string>;
        offset: number;
      }
    >();
    rule.walkDecls((decl) => {
      if (nearestRule(decl) !== rule) return;
      const fine = atRulesOver(decl).some(
        (at) => at.name.toLowerCase() === "media" && finePointerOnly(at.params),
      );
      for (const { parts, conditions, name } of about)
        for (const part of parts) {
          const base = pseudos.get(part)?.[name];
          if (
            base === undefined ||
            (base.when !== undefined && ruledOut(base.when, conditions)) ||
            (base.pointer === "coarse" && fine) ||
            !(base.use === "text" ? decl.prop === "content" : paints(decl))
          )
            continue;
          const key = `${name} ${base.use} ${base.pointer}`;
          const group = found.get(key) ?? {
            base,
            name,
            parts: new Set(),
            properties: new Set(),
            offset: decl.source?.start?.offset ?? 0,
          };
          group.parts.add(part);
          group.properties.add(decl.prop);
          found.set(key, group);
        }
    });
    for (const { base, name, parts, properties, offset } of found.values())
      problems.push({
        message:
          base.use === "text"
            ? onText([...parts], name)
            : onHitArea([...parts], name, [...properties], base),
        offset,
      });
  });
  return problems;
}
