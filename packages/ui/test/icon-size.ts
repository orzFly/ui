import { expect } from "vitest";

const ICON_SIZE = "[&_svg:not([class*='size-'])]:size-";

/** The size class a button gives an icon that sets none of its own. */
export const iconSize = (button: HTMLElement) => {
  const sizes = button.className
    .split(/\s+/)
    .filter((each) => each.startsWith(ICON_SIZE));
  expect(sizes).toHaveLength(1);
  return sizes[0];
};

type Weight = [number, number, number];

const compare = (a: Weight, b: Weight) =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The arguments of a functional pseudo-class, split at their top-level commas. */
function argumentsOf(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/**
 * A selector's specificity, for the selectors Tailwind writes for an arbitrary
 * variant: `:where()` weighs nothing, and `:is()`, `:not()` and `:has()` weigh
 * their heaviest argument.
 */
export function weigh(selector: string): Weight {
  const weight: Weight = [0, 0, 0];
  let i = 0;
  // A class Tailwind writes for a variant escapes its `:`, `/` and brackets: part of the name.
  const ident = () => {
    const name = /^(?:[\w-]|\\.)*/.exec(selector.slice(i))?.[0] ?? "";
    i += name.length;
    return name;
  };
  /** What lies between the bracket at `i` and its match; `i` ends past it. */
  const enclosed = () => {
    const open = selector[i];
    const close = open === "(" ? ")" : "]";
    const start = i;
    let depth = 0;
    for (; i < selector.length; i++) {
      const c = selector[i];
      if (c === "'" || c === '"') i = selector.indexOf(c, i + 1);
      else if (c === open) depth++;
      else if (c === close && --depth === 0) {
        i++;
        return selector.slice(start + 1, i - 1);
      }
    }
    throw new Error(`unclosed ${open} in ${selector}`);
  };
  while (i < selector.length) {
    const c = selector[i];
    if (c === "#") {
      i++;
      ident();
      weight[0]++;
    } else if (c === ".") {
      i++;
      ident();
      weight[1]++;
    } else if (c === "[") {
      enclosed();
      weight[1]++;
    } else if (selector.startsWith("::", i)) {
      i += 2;
      ident();
      weight[2]++;
    } else if (c === ":") {
      i++;
      const name = ident();
      const inside = selector[i] === "(" ? enclosed() : undefined;
      if (name === "where") continue;
      if (inside !== undefined && ["is", "not", "has"].includes(name)) {
        const heaviest = argumentsOf(inside)
          .map(weigh)
          .sort((a, b) => compare(b, a))[0];
        for (const k of [0, 1, 2] as const) weight[k] += heaviest[k];
      } else {
        weight[1]++;
      }
    } else if (/[\w-]/.test(c)) {
      ident();
      weight[2]++;
    } else {
      i++;
    }
  }
  return weight;
}

const PROBE = "data-icon-size-probe";

/** An icon's own size class, `!` marking it important. */
const OWN = /^(size-[\d.]+)(!?)$/;

/** A class that sizes the icons an element holds: one arbitrary variant, then a size. */
const HOLDER = /^\[(&.*)\]:(size-[\d.]+)(!?)$/;

interface Rule {
  important: boolean;
  weight: Weight;
  size: string;
  from: string;
}

/** Which of two rules the cascade puts first: important, then heavier. */
const rank = (a: Rule, b: Rule) =>
  Number(b.important) - Number(a.important) || compare(b.weight, a.weight);

/**
 * The size an icon draws at under the default style, as the cascade picks it:
 * from the icon's own `size-*` and every `[&…]:size-*` of the elements around
 * it that matches it, an important one first, then the heaviest. Two of one
 * rank and different sizes are left to the stylesheet's order, which nothing
 * here should rely on: that throws. Takes the icon, or an element holding it.
 */
export function drawnIconSize(element: Element): string {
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
      const matches = icon.matches(selector.replaceAll("&", `[${PROBE}]`));
      el.removeAttribute(PROBE);
      if (matches)
        rules.push({
          important: found[3] === "!",
          weight: weigh(selector.replaceAll("&", ".holder")),
          size: found[2],
          from: token,
        });
    }
  }
  rules.sort(rank);
  const [first, second] = rules;
  if (first === undefined) throw new Error("nothing sizes the icon");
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
