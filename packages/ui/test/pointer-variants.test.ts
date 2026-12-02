import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

// touch:, can-hover: and no-hover: compiled as an app compiles them, then
// read as a browser would for an element under nested data-pointer
// ancestors: the nearest one decides. happy-dom evaluates neither media nor
// container queries, so the few this stylesheet holds are evaluated here,
// and only the selectors are left to the DOM.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

const VARIANTS = ["touch", "can-hover", "no-hover"] as const;
type Variant = (typeof VARIANTS)[number];

/** A style rule with the at-rules around it, outermost first. */
interface Rule {
  conditions: string[];
  selector: string;
  declarations: Record<string, string>;
}

function rulesOf(css: string): Rule[] {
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
          if (colon > 0) {
            declarations[part.slice(0, colon).trim()] = part
              .slice(colon + 1)
              .trim();
          }
        }
        rules.push({ conditions, selector: prelude, declarations });
      }
      i = end - 1;
    }
  };
  walk(0, text.length, []);
  return rules;
}

/** A block of theme.css that starts with `head`, braces balanced. */
function blockOf(head: string): string {
  const start = THEME.indexOf(head);
  expect(start, head).toBeGreaterThanOrEqual(0);
  let end = THEME.indexOf("{", start) + 1;
  for (let open = 1; open > 0; end++) {
    if (THEME[end] === "{") open++;
    if (THEME[end] === "}") open--;
  }
  return THEME.slice(start, end);
}

async function compiled(): Promise<Rule[]> {
  const source = [
    "@theme { --spacing: 0.25rem; }",
    ...VARIANTS.map((v) => blockOf(`@custom-variant ${v} {`)),
    blockOf("@layer theme {\n  [data-pointer"),
    // A theme store's own root, as UI-427 declares it: the scheme and the
    // style start afresh there, and the pointer is left to pass.
    blockOf("@layer theme {\n  :root,\n  [data-orz-theme-root]"),
    "@tailwind utilities;",
  ].join("\n");
  const compiler = await compile(source, { base: import.meta.dirname });
  return rulesOf(compiler.build(VARIANTS.map((v) => `${v}:p-1`)));
}

type Device = { pointer: "coarse" | "fine"; hover: "hover" | "none" };

/** What a custom property inherits to `el` from the rules that declare it. */
function inherited(
  rules: readonly Rule[],
  el: Element | null,
  name: string,
): string | undefined {
  for (let at = el; at !== null; at = at.parentElement) {
    const own = rules.find(
      (r) => r.declarations[name] !== undefined && at.matches(r.selector),
    );
    if (own) return own.declarations[name];
  }
  return undefined;
}

/** Whether an at-rule's condition holds for `el` on `device`. */
function holds(
  rules: readonly Rule[],
  condition: string,
  el: Element,
  device: Device,
): boolean {
  if (condition.startsWith("@layer")) return true;
  const media = /^@media \((pointer|hover): (\w+)\)$/.exec(condition);
  if (media) return device[media[1] as keyof Device] === media[2];
  const style = /^@container (not )?style\((--[\w-]+): (\w+)\)$/.exec(
    condition,
  );
  if (!style) throw new Error(`unread condition: ${condition}`);
  // A style query asks the element's container, its parent.
  const value = inherited(rules, el.parentElement, style[2] as string);
  return (value === style[3]) !== (style[1] !== undefined);
}

/**
 * `el.matches(selector)`, reading `:is(A *)`, `:where(A *)` and `:not(A *)`
 * here: happy-dom matches a descendant combinator inside them as if it were
 * not there.
 */
function matches(el: Element, selector: string): boolean {
  let rest = selector;
  for (;;) {
    const tail = /:(is|where|not)\(([^()]+) \*\)$/.exec(rest);
    if (tail === null) break;
    rest = rest.slice(0, tail.index);
    let inside = false;
    for (let at = el.parentElement; at !== null; at = at.parentElement) {
      if (at.matches(tail[2] as string)) inside = true;
    }
    if (inside === (tail[1] === "not")) return false;
  }
  return el.matches(rest);
}

function applies(
  rules: readonly Rule[],
  variant: Variant,
  el: Element,
  device: Device,
): boolean {
  const own = rules.filter((r) => r.selector.startsWith(`.${variant}\\:p-1`));
  expect(own.length, variant).toBeGreaterThan(0);
  return own.some(
    (r) =>
      r.conditions.every((c) => holds(rules, c, el, device)) &&
      matches(el, r.selector),
  );
}

/**
 * One ancestor: a data-pointer, a theme store's own root (`root`, dark under
 * a light page, as a window is), or a root that says a pointer itself.
 */
type Step = "coarse" | "fine" | "root" | "root:coarse" | "root:fine";

const pointerOf = (step: Step) =>
  step === "root"
    ? undefined
    : (step.replace("root:", "") as "coarse" | "fine");

/** An element under these ancestors, outermost first. */
function under(...steps: Step[]): Element {
  let parent: Element = document.createElement("div");
  document.body.replaceChildren(parent);
  for (const step of steps) {
    const next = document.createElement("div");
    const pointer = pointerOf(step);
    if (pointer !== undefined) next.setAttribute("data-pointer", pointer);
    if (step.startsWith("root")) {
      next.setAttribute("data-orz-theme-root", "window");
      next.setAttribute("data-style", "default");
      next.className = "dark";
    }
    parent.append(next);
    parent = next;
  }
  const el = document.createElement("div");
  el.className = VARIANTS.map((v) => `${v}:p-1`).join(" ");
  parent.append(el);
  return el;
}

const DEVICES: Device[] = [
  { pointer: "fine", hover: "hover" },
  { pointer: "coarse", hover: "none" },
  { pointer: "fine", hover: "none" },
];

const TREES: Step[][] = [
  [],
  ["coarse"],
  ["fine"],
  ["coarse", "fine"],
  ["fine", "coarse"],
  ["coarse", "fine", "coarse"],
  // A root of its own passes the pointer around it in, and says one of its
  // own when it carries a data-pointer.
  ["root"],
  ["coarse", "root"],
  ["fine", "root"],
  ["coarse", "root:fine"],
  ["fine", "root", "coarse"],
  ["root:coarse", "root", "fine", "root"],
];

describe("the pointer variants", () => {
  it.each(TREES.map((tree) => [tree.join(" > ") || "nothing", tree]))(
    "follow the nearest data-pointer under %s",
    async (_, tree) => {
      const rules = await compiled();
      const nearest = tree.map(pointerOf).filter(Boolean).at(-1);
      for (const device of DEVICES) {
        const el = under(...tree);
        const touch = applies(rules, "touch", el, device);
        const canHover = applies(rules, "can-hover", el, device);
        const noHover = applies(rules, "no-hover", el, device);
        const at = `${tree.join(">")} on ${device.pointer}/${device.hover}`;
        expect(touch, at).toBe(
          nearest === undefined
            ? device.pointer === "coarse"
            : nearest === "coarse",
        );
        expect(canHover, at).toBe(
          nearest === undefined ? device.hover === "hover" : nearest === "fine",
        );
        // Exactly one, so a hover-only control is either waiting or shown.
        expect(noHover, at).toBe(!canHover);
      }
    },
  );

  it("decide outside any data-pointer by the media query alone, with no style query", async () => {
    // A browser without style queries drops those blocks whole; the media
    // branch for a page with no data-pointer has to stand outside them.
    const rules = await compiled();
    for (const variant of VARIANTS) {
      const bare = rules.filter(
        (r) =>
          r.selector.startsWith(`.${variant}\\:p-1`) &&
          r.conditions.every((c) => c.startsWith("@media")),
      );
      expect(bare.map((r) => r.selector)).toEqual([
        `.${variant}\\:p-1:not([data-pointer] *)`,
      ]);
    }
  });
});
