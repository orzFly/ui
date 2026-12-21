export type Weight = [number, number, number];

export const compareWeights = (a: Weight, b: Weight) =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The arguments of a functional pseudo-class, or a selector list, split at their top-level commas. */
export function argumentsOf(text: string): string[] {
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
          .sort((a, b) => compareWeights(b, a))[0];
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
