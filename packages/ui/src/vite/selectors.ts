// What a stylesheet's selector says of the parts: which element it selects, and which parts that is.
import type { Container, Rule } from "postcss";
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
