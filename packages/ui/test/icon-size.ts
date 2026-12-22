import { expect } from "vitest";
import { buttonPx, px } from "./button-css.ts";
import { matches as cascadeMatches } from "./cascade.ts";
import { partDeclaration, partOf } from "./part-css.ts";
import { compareWeights, type Weight, weigh } from "./specificity.ts";

/** A length as the `size-*` class that draws it, on Tailwind's 4px spacing. */
const sizeClass = (length: number) => `size-${length / 4}`;

/** The size a button gives an icon that sets none of its own, as a `size-*` class. */
export const iconSize = (button: HTMLElement) => {
  // A Button sizes the icons it holds from its CSS, so the icon has to be there to be sized.
  const probe = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  button.append(probe);
  try {
    const width = buttonPx(probe, "width");
    expect(width, "nothing sizes an icon in the button").toBeDefined();
    expect(buttonPx(probe, "height")).toBe(width);
    return sizeClass(width ?? 0);
  } finally {
    probe.remove();
  }
};

const PROBE = "data-icon-size-probe";

/** An icon's own size class, `!` marking it important. */
const OWN = /^(size-[\d.]+)(!?)$/;

/** A class that sizes the icons an element holds: one arbitrary variant, then a size. */
const HOLDER = /^\[(&.*)\]:(size-[\d.]+)(!?)$/;

/** The rule's layer: a part's CSS (0) sits in orz's layers, below every utility class (1). */
interface Rule {
  important: boolean;
  layer: number;
  weight: Weight;
  size: string;
  from: string;
}

/** Which of two rules the cascade puts first: important, then layer, then heavier. */
const rank = (a: Rule, b: Rule) =>
  Number(b.important) - Number(a.important) ||
  // CSS reverses the layers for important declarations.
  (a.important ? a.layer - b.layer : b.layer - a.layer) ||
  compareWeights(b.weight, a.weight);

/**
 * The size an icon draws at, as the cascade picks it: from the icon's own
 * `size-*`, every `[&…]:size-*` of the elements around it that matches it,
 * and the CSS of the parts it is in (a Button's, a menu row's), an important
 * one first, then a utility class over a part's rule, then the heaviest. Two
 * of one rank and different sizes, two looks' rules among them, are left to
 * the stylesheets' order, which nothing here should rely on: that throws.
 * Takes the icon, or an element holding it, and the pointer it is drawn for.
 */
export function drawnIconSize(
  element: Element,
  { touch = false }: { touch?: boolean } = {},
): string {
  const icon =
    element.tagName.toLowerCase() === "svg"
      ? element
      : element.querySelector("svg");
  if (icon === null) throw new Error("no icon");
  const rules: Rule[] = [];
  const classes = (el: Element) =>
    (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  for (const token of classes(icon)) {
    const found = OWN.exec(token);
    if (found)
      rules.push({
        important: found[2] === "!",
        layer: 1,
        weight: [0, 1, 0],
        size: found[1],
        from: token,
      });
  }
  for (let el = icon.parentElement; el; el = el.parentElement) {
    for (const token of classes(el)) {
      const found = HOLDER.exec(token);
      if (!found) continue;
      const selector = found[1].replaceAll("_", " ");
      el.setAttribute(PROBE, "");
      // Through cascade.ts: happy-dom reads `:not(.orz-button *)`, a row's way of leaving a
      // Button's icons alone, without its descendant combinator.
      const matches = cascadeMatches(
        icon,
        selector.replaceAll("&", `[${PROBE}]`),
      );
      el.removeAttribute(PROBE);
      if (matches)
        rules.push({
          important: found[3] === "!",
          layer: 1,
          weight: weigh(selector.replaceAll("&", ".holder")),
          size: found[2],
          from: token,
        });
    }
  }
  if (partOf(icon)) {
    // The caller's classes are read above, with the rows' and the icon's own.
    const width = partDeclaration(icon, "width", { utilities: false, touch });
    const height = partDeclaration(icon, "height", { utilities: false, touch });
    if (width) {
      expect(height?.value, width.selector).toBe(width.value);
      if (width.tied)
        throw new Error(
          `${width.selector} and ${width.tied} weigh the same: the order the looks load in picks`,
        );
      rules.push({
        important: width.important,
        layer: 0,
        weight: width.weight,
        // At the size of the words beside it, as a chip's.
        size: /^[\d.]+em$/.test(width.value)
          ? `size-[${width.value}]`
          : sizeClass(px(width.value)),
        from: width.selector,
      });
    }
  }
  rules.sort(rank);
  const [first, second] = rules;
  if (first === undefined)
    throw new Error(
      `nothing sizes the icon in ${icon.parentElement?.className}`,
    );
  if (
    second !== undefined &&
    rank(first, second) === 0 &&
    first.size !== second.size
  ) {
    throw new Error(
      `${first.from} and ${second.from} weigh the same: the stylesheet's order picks`,
    );
  }
  return first.size;
}
