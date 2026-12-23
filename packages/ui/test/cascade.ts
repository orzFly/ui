// happy-dom computes no styles: a test that must know what a part draws reads the cascade from
// compiled CSS (part-css.ts). Here are the pieces it reads with: a stylesheet's rules, and
// whether an element matches a selector.
//
// The matching is done here, never by happy-dom's `matches()`. That one keeps its answers, and goes
// on giving an old one after a change to an ancestor above the parent, a sibling, or what a `:has()`
// looks at; it drops `[data-state]` from `:where(.a)[data-state]:has(.b)`, reads no combinator inside
// `:is()` and `:not()`, and answers a pseudo-class it does not know with no. Here an answer is worked
// out from the elements as they stand, each time, and a pseudo-class not listed throws.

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

type Combinator = " " | ">" | "+" | "~";

interface Compound {
  /** How it stands to the compound before it, or for the first of a `:has()` argument to the element that has it. */
  after: Combinator | null;
  tests: ((el: Element) => boolean)[];
}

/** The compounds of one selector, first to last. */
type Complex = readonly Compound[];

/** `text` split at its top-level commas, outside brackets, parentheses, quotes and escapes. */
function topLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") i++;
    else if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim());
}

/** Past the bracket that closes the one at `from`. */
function closing(text: string, from: number): number {
  let depth = 0;
  let quote = "";
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") i++;
    else if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if ((c === ")" || c === "]") && --depth === 0) return i + 1;
  }
  throw new Error(`unclosed ${text[from]} in ${text}`);
}

const unescaped = (name: string) =>
  name.replace(/\\(?:([0-9a-fA-F]{1,6})\s?|(.))/g, (_, hex, c) =>
    hex ? String.fromCodePoint(Number.parseInt(hex, 16)) : c,
  );

const NAME = /(?:[\w-]|[^\0-\x7f]|\\(?:[0-9a-fA-F]{1,6}\s?|.))+/y;

function attributeTest(text: string): Compound["tests"][number] {
  const [, name, sign, quoted, single, bare, flag] =
    /^\s*((?:[\w-]|\\.)+)\s*(?:([~|^$*]?)=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+))\s*([is])?\s*)?$/.exec(
      text,
    ) ?? [];
  if (name === undefined) throw new Error(`unread attribute: [${text}]`);
  const attribute = unescaped(name);
  if (sign === undefined) return (el) => el.hasAttribute(attribute);
  const cased = (value: string) => (flag === "i" ? value.toLowerCase() : value);
  const want = cased(unescaped(quoted ?? single ?? bare ?? ""));
  return (el) => {
    const given = el.getAttribute(attribute);
    if (given === null) return false;
    const has = cased(given);
    if (sign === "") return has === want;
    if (sign === "|") return has === want || has.startsWith(`${want}-`);
    if (sign === "~") return want !== "" && has.split(/\s+/).includes(want);
    if (want === "") return false;
    if (sign === "^") return has.startsWith(want);
    if (sign === "$") return has.endsWith(want);
    return has.includes(want);
  };
}

/**
 * The states the pointer, the keyboard and the browser put an element in, which nothing here can, as
 * the attributes a test sets for them: where the pointer rests or presses, where the keyboard's
 * focus is or is inside, or what fills the screen.
 */
const STATES: Record<string, string> = {
  hover: "data-hover",
  active: "data-active",
  "focus-visible": "data-focus-visible",
  "focus-within": "data-focus-within",
  fullscreen: "data-fullscreen",
};

const PLAIN: Record<string, (el: Element) => boolean> = {
  root: (el) => el === el.ownerDocument.documentElement,
  empty: (el) =>
    [...el.childNodes].every(
      (node) =>
        node.nodeType === 8 || (node.nodeType === 3 && !node.textContent),
    ),
  "first-child": (el) => el.previousElementSibling === null,
  "last-child": (el) => el.nextElementSibling === null,
  "only-child": (el) =>
    el.previousElementSibling === null && el.nextElementSibling === null,
  disabled: (el) => "disabled" in el && el.hasAttribute("disabled"),
  enabled: (el) => "disabled" in el && !el.hasAttribute("disabled"),
  checked: (el) => (el as HTMLInputElement).checked === true,
  focus: (el) => el === el.ownerDocument.activeElement,
};

function nthTest(text: string): Compound["tests"][number] {
  const given = { odd: "2n+1", even: "2n" }[text] ?? text.replace(/\s+/g, "");
  const [, step, from] = /^([+-]?\d*)n([+-]\d+)?$/.exec(given) ?? [];
  const only = /^[+-]?\d+$/.test(given) ? Number(given) : undefined;
  if (step === undefined && only === undefined)
    throw new Error(`unread :nth-child(${text})`);
  const a =
    step === undefined ? 0 : Number(/\d/.test(step) ? step : `${step}1`);
  const b = only ?? Number(from ?? 0);
  return (el) => {
    let place = 1;
    for (let at = el.previousElementSibling; at; at = at.previousElementSibling)
      place++;
    return a === 0
      ? place === b
      : (place - b) % a === 0 && (place - b) / a >= 0;
  };
}

function* within(el: Element): Generator<Element> {
  for (const child of el.children) {
    yield child;
    yield* within(child);
  }
}

/** The elements a `:has()` argument that starts with `after` may be about. */
function* roundabout(el: Element, after: Combinator | null) {
  if (after !== "+" && after !== "~") {
    yield* within(el);
    return;
  }
  for (let at = el.nextElementSibling; at; at = at.nextElementSibling) {
    yield at;
    yield* within(at);
  }
}

function functionalTest(
  name: string,
  inside: string,
): Compound["tests"][number] {
  if (name === "nth-child") return nthTest(inside.trim());
  if (name === "dir")
    return (el) =>
      (el.closest("[dir]")?.getAttribute("dir") ?? "ltr") === inside.trim();
  if (name === "has") {
    const list = topLevel(inside).map((one) => complexOf(one, true));
    return (el) =>
      list.some((each) => {
        for (const at of roundabout(el, each[0].after))
          if (answers(at, each, each.length - 1, el)) return true;
        return false;
      });
  }
  if (!["is", "where", "not"].includes(name))
    throw new Error(`unread pseudo-class: :${name}()`);
  const list = topLevel(inside).map((one) => complexOf(one));
  const some = (el: Element) =>
    list.some((each) => answers(el, each, each.length - 1));
  return name === "not" ? (el) => !some(el) : some;
}

/** One selector as its compounds; `relative`, a `:has()` argument, may start with a combinator. */
function complexOf(selector: string, relative = false): Complex {
  const compounds: Compound[] = [];
  let i = 0;
  const name = () => {
    NAME.lastIndex = i;
    const found = NAME.exec(selector)?.[0];
    if (found === undefined) throw new Error(`unread selector: ${selector}`);
    i += found.length;
    return unescaped(found);
  };
  const compound = () => {
    const tests: Compound["tests"] = [];
    while (i < selector.length && !/[\s>+~]/.test(selector[i])) {
      const c = selector[i];
      if (c === "*") i++;
      else if (c === ".") {
        i++;
        const className = name();
        tests.push((el) => el.classList.contains(className));
      } else if (c === "#") {
        i++;
        const id = name();
        tests.push((el) => el.id === id);
      } else if (c === "[") {
        const end = closing(selector, i);
        tests.push(attributeTest(selector.slice(i + 1, end - 1)));
        i = end;
      } else if (c === ":") {
        // No element is a pseudo-element.
        const element = selector[i + 1] === ":";
        i += element ? 2 : 1;
        const pseudo = name();
        const end = selector[i] === "(" ? closing(selector, i) : i;
        const state = STATES[pseudo];
        if (element) tests.push(() => false);
        else if (end > i)
          tests.push(functionalTest(pseudo, selector.slice(i + 1, end - 1)));
        else if (state) tests.push((el) => el.hasAttribute(state));
        else if (PLAIN[pseudo]) tests.push(PLAIN[pseudo]);
        else throw new Error(`unread pseudo-class: :${pseudo}`);
        i = end;
      } else {
        const tag = name().toLowerCase();
        tests.push((el) => el.localName.toLowerCase() === tag);
      }
    }
    return tests;
  };
  while (i < selector.length) {
    const [between = "", sign] =
      /^\s*([>+~])?\s*/.exec(selector.slice(i)) ?? [];
    i += between.length;
    const first = compounds.length === 0;
    if (first && sign && !relative)
      throw new Error(`unread selector: ${selector}`);
    compounds.push({
      after:
        first && !relative ? null : ((sign as Combinator | undefined) ?? " "),
      tests: compound(),
    });
  }
  if (compounds.length === 0) throw new Error("an empty selector");
  return compounds;
}

/** Whether `el` answers the compounds up to `last`, the first standing to `anchor` as it says. */
function answers(
  el: Element,
  compounds: Complex,
  last: number,
  anchor?: Element,
): boolean {
  const { after, tests } = compounds[last];
  if (!tests.every((test) => test(el))) return false;
  if (after === null) return true;
  const before = (at: Element) =>
    last === 0 ? at === anchor : answers(at, compounds, last - 1, anchor);
  if (after === ">" || after === "+") {
    const at = after === ">" ? el.parentElement : el.previousElementSibling;
    return at !== null && before(at);
  }
  const next = (at: Element) =>
    after === " " ? at.parentElement : at.previousElementSibling;
  for (let at = next(el); at; at = next(at)) if (before(at)) return true;
  return false;
}

/** Each selector list as read once; what an element answers is never kept. */
const READ = new Map<string, readonly Complex[]>();

/** Whether `el`, as it and everything round it stand now, matches a selector or a list of them. */
export function matches(el: Element, selector: string): boolean {
  let list = READ.get(selector);
  if (list === undefined) {
    list = topLevel(selector).map((one) => complexOf(one));
    READ.set(selector, list);
  }
  return list.some((each) => answers(el, each, each.length - 1));
}
