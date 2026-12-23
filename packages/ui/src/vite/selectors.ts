// What a stylesheet's selector says of the parts: which element it selects, and which parts that is.
import type { AtRule, Container, Declaration, Rule } from "postcss";
import selectorParser from "postcss-selector-parser";
import { scopeLists } from "./check.ts";

/** The part a readable class is of, itself or one of its values: `button` of `orz-button--size-sm`. */
export const partOf = (className: string): string | undefined =>
  className.startsWith("orz-")
    ? className.slice("orz-".length).split("--")[0]
    : undefined;

/** A selector's compounds, the last, that of the element it selects, first. */
export function compoundsOf(
  selector: selectorParser.Selector,
): selectorParser.Node[][] {
  const compounds: selectorParser.Node[][] = [[]];
  selector.each((node) => {
    if (node.type === "combinator") compounds.unshift([]);
    else compounds[0].push(node);
  });
  return compounds;
}

/** The parts a selector lands on: those in its last compound that names one, `:is()` read through. */
export function landsOn(
  selector: selectorParser.Selector,
  part: (className: string) => string | undefined = partOf,
): string[] {
  for (const compound of compoundsOf(selector)) {
    const parts = compound.flatMap((node) => {
      if (node.type === "class") return part(node.value) ?? [];
      // `:not()` and `:has()` say what the element is not, or holds, not what it is.
      return node.type === "pseudo" && /^:(?:is|where)$/.test(node.value)
        ? node.nodes.flatMap((inner) => landsOn(inner, part))
        : [];
    });
    if (parts.length > 0) return parts;
  }
  return [];
}

/** One element a compound selects: the parts it is, and what else the compound asks of it. */
export interface Subject {
  parts: readonly string[];
  /** The contract's classes it is asked for, `orz-pane--variant-sidebar`. */
  classes: readonly string[];
  /** The rest, as written: `:hover`, `[data-open]`, `.mine`. */
  conditions: readonly string[];
}

const NOTHING: Subject = { parts: [], classes: [], conditions: [] };

/** The elements `compound` may select, one for each choice an `:is()` or `:where()` gives, but for what a node in `apart` asks. */
export function subjectsOf(
  compound: readonly selectorParser.Node[],
  apart: (node: selectorParser.Node) => boolean = () => false,
): Subject[] {
  let subjects = [NOTHING];
  for (const node of compound) {
    if (apart(node)) continue;
    if (node.type === "pseudo" && /^:(?:is|where)$/.test(node.value)) {
      const choices = node.nodes.flatMap((inner) =>
        subjectsOf(compoundsOf(inner)[0], apart),
      );
      subjects = subjects.flatMap(({ parts, classes, conditions }) =>
        choices.map((choice) => ({
          parts: [...parts, ...choice.parts],
          classes: [...classes, ...choice.classes],
          conditions: [...conditions, ...choice.conditions],
        })),
      );
      continue;
    }
    const part = node.type === "class" ? partOf(node.value) : undefined;
    subjects = subjects.map(({ parts, classes, conditions }) =>
      part === undefined
        ? {
            parts,
            classes,
            conditions: [...conditions, node.toString().trim()],
          }
        : {
            parts: [...parts, part],
            classes: [...classes, String(node.value)],
            conditions,
          },
    );
  }
  return subjects;
}

/** The at-rules a node stands in, the nearest first. */
export function atRulesOver(node: Declaration | Rule): AtRule[] {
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
export function nearestRule(decl: Declaration): Rule | undefined {
  let above = decl.parent as Container | undefined;
  while (above && above.type !== "rule") above = above.parent as Container;
  return above as Rule | undefined;
}

/** A rule's selector with the rule it is nested in written into it, or the element its `@scope` starts at. */
export function flatSelector(rule: Rule): string {
  for (
    let above = rule.parent as Container | undefined;
    above;
    above = above.parent as Container | undefined
  ) {
    if (above.type === "rule") {
      const parent = `:is(${flatSelector(above as Rule)})`;
      return rule.selectors
        .map((selector) =>
          selector.includes("&")
            ? selector.replaceAll("&", parent)
            : `${parent} ${selector}`,
        )
        .join(", ");
    }
    if (above.type === "atrule" && "name" in above && above.name === "scope") {
      const prelude = String((above as unknown as { params: string }).params);
      const [start] = scopeLists(prelude);
      if (start === undefined) return rule.selector;
      return rule.selector.replaceAll(
        /&|:scope\b/g,
        `:is(${prelude.slice(start.start, start.end)})`,
      );
    }
  }
  return rule.selector;
}

/** The parts each rule of a stylesheet lands on, all together. */
export function partsDrawn(rules: Container): Set<string> {
  const parts = new Set<string>();
  rules.walkRules((rule) => {
    const selector = flatSelector(rule);
    if (!selector.includes("orz-")) return;
    for (const each of selectorParser().astSync(selector).nodes)
      for (const part of landsOn(each)) parts.add(part);
  });
  return parts;
}
