// happy-dom computes no styles: a test that must know what a part draws reads the cascade from
// compiled CSS (part-css.ts). Here are the pieces it reads with: a stylesheet's rules, and
// whether an element matches a selector, read as a browser would where happy-dom does not.

export interface Rule {
  conditions: string[];
  selector: string;
  declarations: Record<string, string>;
}

export function rulesOf(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const walk = (from: number, to: number, conditions: string[]) => {
    let head = "";
    for (let i = from; i < to; i++) {
      const c = text[i];
      if (c !== "{") {
        head += c;
        continue;
      }
      let end = i + 1;
      for (let open = 1; open > 0; end++) {
        if (text[end] === "{") open++;
        if (text[end] === "}") open--;
      }
      const prelude = head.trim();
      head = "";
      if (prelude.startsWith("@")) {
        walk(i + 1, end - 1, [...conditions, prelude]);
      } else {
        const declarations: Record<string, string> = {};
        for (const part of text.slice(i + 1, end - 1).split(";")) {
          const colon = part.indexOf(":");
          if (colon > 0)
            declarations[part.slice(0, colon).trim()] = part
              .slice(colon + 1)
              .trim();
        }
        rules.push({ conditions, selector: prelude, declarations });
      }
      i = end - 1;
    }
  };
  walk(0, text.length, []);
  return rules;
}

/**
 * A selector's `:hover`, `:active`, `:focus-visible`, `:focus-within` and `:fullscreen`, which
 * happy-dom never matches, as attributes a test sets where the pointer rests, presses, the
 * keyboard's focus is or is inside, or the screen is filled: `data-hover`, `data-active`,
 * `data-focus-visible`, `data-focus-within`, `data-fullscreen`. An escaped colon is a class name's.
 */
function stated(selector: string): string {
  return selector
    .replace(/(?<!\\):hover\b/g, "[data-hover]")
    .replace(/(?<!\\):active\b/g, "[data-active]")
    .replace(/(?<!\\):focus-visible\b/g, "[data-focus-visible]")
    .replace(/(?<!\\):focus-within\b/g, "[data-focus-within]")
    .replace(/(?<!\\):fullscreen\b/g, "[data-fullscreen]");
}

/** `text` split at its top-level commas, outside brackets, parentheses and quotes. */
function topLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts;
}

/**
 * A selector with its first `:is(A, B)` or `:where(A, B)` of compound arguments written out as
 * one selector per argument, or null where it has none. happy-dom matches `:is(A, B)` with
 * more after it (`:is(.a, .b):active:not([x])`) whenever A matches, whatever follows: a
 * secondary button, `:is(.orz-button--variant-secondary, …)`, would read as held at rest. An
 * argument that names a type (`:is(button, a[href])`, a list row that is a control) stays in an
 * `:is()` of its own, as a type written after a class would be read as part of the class's name.
 */
function expanded(selector: string): string[] | null {
  const pseudo = /:(is|where)\(/g;
  for (let m = pseudo.exec(selector); m; m = pseudo.exec(selector)) {
    let end = m.index + m[0].length;
    for (let depth = 1; depth > 0; end++) {
      if (selector[end] === "(") depth++;
      if (selector[end] === ")") depth--;
    }
    const args = topLevel(selector.slice(m.index + m[0].length, end - 1));
    // An argument with a combinator (`[data-pointer] *`) is left to `matches` below.
    if (args.length < 2 || args.some((arg) => /[\s>+~]/.test(arg))) continue;
    return args.map(
      (arg) =>
        selector.slice(0, m.index) +
        (/^[a-zA-Z*]/.test(arg) ? `:is(${arg})` : arg) +
        selector.slice(end),
    );
  }
  return null;
}

/**
 * A selector with each `:not(:where(A, B *))` and `:not(:is(A, B *))` written as
 * `:not(A):not(B *)`, which says the same: happy-dom reads no list inside `:not()`, and `matches`
 * reads a `:not(B *)` only when that is all it holds.
 */
function flatNot(selector: string): string {
  const pseudo = /:not\(:(?:is|where)\(/g;
  for (let m = pseudo.exec(selector); m; m = pseudo.exec(selector)) {
    const start = m.index + m[0].length;
    let end = start;
    for (let depth = 1; depth > 0; end++) {
      if (selector[end] === "(") depth++;
      if (selector[end] === ")") depth--;
    }
    // More after the list, `:not(:is(A, B)[x])`, is not a list of its own.
    if (selector[end] !== ")") continue;
    const flat = topLevel(selector.slice(start, end - 1))
      .map((arg) => `:not(${arg})`)
      .join("");
    return flatNot(selector.slice(0, m.index) + flat + selector.slice(end + 1));
  }
  return selector;
}

const EMPTY = /(?<!\\):empty\b/;

/** `matches` for a selector with `:empty`, which happy-dom gives an element that holds only text. */
function matchesEmpty(el: Element, selector: string): boolean {
  const empty = [...el.ownerDocument.querySelectorAll("*")].filter(
    (each) => each.childNodes.length === 0,
  );
  for (const each of empty) each.setAttribute("data-empty", "");
  try {
    return matches(el, selector.replace(/(?<!\\):empty\b/g, "[data-empty]"));
  } finally {
    for (const each of empty) each.removeAttribute("data-empty");
  }
}

/**
 * `el.matches(selector)`, reading each `:is(A *)` or `:not(A *)` in it (a `group-` variant's,
 * `touch:`'s `[data-pointer]`) against the ancestors here: happy-dom matches a descendant
 * combinator inside them as if it were not there. A selector list, and an `:is()` or `:where()`
 * of several compound selectors, is matched one selector at a time (`expanded`).
 */
export function matches(el: Element, selector: string): boolean {
  if (EMPTY.test(selector)) return matchesEmpty(el, selector);
  const list = topLevel(selector);
  if (list.length > 1) return list.some((one) => matches(el, one));
  let rest = flatNot(selector);
  const each = expanded(rest);
  if (each) return each.some((one) => matches(el, one));
  for (;;) {
    const pseudo = /:(is|not)\(/g;
    let found:
      | { from: number; to: number; not: boolean; ancestor: string }
      | undefined;
    for (let m = pseudo.exec(rest); m && !found; m = pseudo.exec(rest)) {
      let end = m.index + m[0].length;
      for (let depth = 1; depth > 0; end++) {
        if (rest[end] === "(") depth++;
        if (rest[end] === ")") depth--;
      }
      const inside = rest.slice(m.index + m[0].length, end - 1);
      if (inside.endsWith(" *"))
        found = {
          from: m.index,
          to: end,
          not: m[1] === "not",
          ancestor: inside.slice(0, -2),
        };
    }
    // A compound that was only an `:is(A *)` holds, all of it read above, alone or as a child.
    if (!found) return el.matches(stated(rest).replace(/(^|[>+~]\s*)$/, "$1*"));
    let inside = false;
    for (let at = el.parentElement; at; at = at.parentElement)
      if (at.matches(found.ancestor)) inside = true;
    if (inside === found.not) return false;
    rest = rest.slice(0, found.from) + rest.slice(found.to);
  }
}
