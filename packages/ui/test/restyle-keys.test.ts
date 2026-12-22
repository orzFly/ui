import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type CompiledRule,
  compiledCss,
  compiledParts,
  sourceClasses,
  statesIn,
  unkeyedStates,
  utilityRules,
} from "./compiled-selectors.ts";

// Chromium restyles, on a toggle of a state, only the elements a rule over that state can reach,
// which it reads from the rule's subject: `[data-y] .part` reaches the elements with `.part`.
// Tailwind writes `group-data-y/x:` as `.part:is(:where(.group\/x)[data-y] *)`, `*:` and `**:`
// as `:is(.x[data-y] > *)` and `:is(.x[data-y] *)`, whose subject is `*`: the same attribute
// toggled on any element of a page, or the hover or focus moving onto one, restyled everything
// under that element. A subject that names only a type (`[data-y] svg`) reached every element of
// that type under it. A Board's whole board restyled for each state a Tree row toggles, 20ms a
// time (UI-505, UI-507, UI-508). So a part reads a state as `[:where(<its slot>)[data-y]_&]:`,
// and a rule that styles whatever the caller put inside reads a flag the state sets, under a
// container query. Every package's classes are compiled as an app compiles them and their
// selectors read as text: happy-dom's matches() reads no descendant combinator inside `:is()`.

const PACKAGES = join(import.meta.dirname, "../..");

/**
 * States set once, as a part is drawn, or by the component on itself alone: read through a
 * subject of `*` they cost a restyle of the element that toggled them, which it takes anyway.
 */
const SET_ONCE: Record<string, string> = {
  "data-slot": "a part's name, which never changes",
  "data-size": "a prop, set as the part is drawn",
  "data-variant": "a prop, set as the part is drawn",
  "data-intent": "a prop, set as the part is drawn",
  "data-color": "a column's colour, set as it is drawn",
  "data-folded":
    "a column folded or opened by a click, which draws the column afresh: its cards leave or come",
  "data-fill": "a table's prop, set as it is drawn",
  "data-toolbar-internal": "the toolbar's own parts, set as they are drawn",
  "data-pointer": "the pointer a page or an example forces, set once",
  "data-relayout":
    "set by the overflow logic on a row alone, for one frame, to take every transition in the row off: the restyle of the whole row is what it is for",
  "data-out-of-flow":
    "set by the overflow logic on a part it holds out of the flow and out of sight, to take every transition under it off: the part's visibility, which all of it inherits, restyles the whole of it as it toggles anyway",
  "data-search-takeover":
    "set by a toolbar on its own root while a search holds the bar, to hide every other part of its row: the restyle of the row is what it is for",
  "data-in-toolbar":
    "whether a SegmentedControl stands on a toolbar's bar, from the toolbar around it, set as it is drawn",
  class: "a part's classes, set as it is drawn",
  dir: "the writing direction, set once",
  role: "a part's role, set as it is drawn",
  type: "a control's type, set as it is drawn",
  tabindex: "whether a part takes the focus, set as it is drawn",
  "data-orz-cast": "a player's own mark, set as it is drawn",
  "data-header-follow":
    "an element an app marks as it draws it, to read the viewport chrome variables; never toggled",
  "data-vv-follow":
    "an element an app marks as it draws it, to read the viewport chrome variables; never toggled",
};

/** A package stylesheet's rules over a state a page toggles that stay, each with why. */
const SHEET_ALLOWED: { selector: string; reason: string }[] = [
  {
    selector: ".markdown-body details[open] > summary::before",
    reason:
      "a details' own summary, the one element of its kind under it, which is what the toggle redraws",
  },
];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

// Compiled as the file loads: `compiledParts` compiles every look in src/css/, which takes longer
// with each look that joins, and inside a test it runs into the test's timeout.
const COMPILED = compiledParts();

/** The states a rule reads through a subject Chromium cannot key, but those set once. */
const toggled = (rule: CompiledRule) =>
  unkeyedStates(rule.selector).filter((state) => !(state in SET_ONCE));

let rules: CompiledRule[];
beforeAll(async () => {
  const classes = new Set<string>();
  for (const pkg of readdirSync(PACKAGES)) {
    const src = join(PACKAGES, pkg, "src");
    try {
      if (!statSync(src).isDirectory()) continue;
    } catch {
      continue;
    }
    for (const file of sources(src))
      for (const each of sourceClasses(readFileSync(file, "utf8")))
        if (/[:[]/.test(each)) classes.add(each);
  }
  rules = utilityRules(await compiledCss([...classes]));
});

describe("restyle on a state's toggle (UI-508)", () => {
  it("compiles every package's classes", () => {
    // Each module that joins the contract takes its classes out of the sources: 533 rules are
    // left after UI-534 batch 8.
    expect(rules.length).toBeGreaterThan(500);
    // A package outside @orz/ui, read too.
    expect(rules.some((rule) => rule.selector.includes("json-row"))).toBe(true);
  });

  it("reads no state a page toggles through a subject Chromium cannot key", () => {
    const unkeyed = rules
      .filter((rule) => toggled(rule).length > 0)
      .map((rule) => `${toggled(rule).join(" ")}: ${rule.selector}`);
    expect(unkeyed).toEqual([]);
  });

  // A part a package does not render itself, CodeMirror's say, is drawn by that package's own
  // stylesheet, to the same rule.
  it("nor does a package's own stylesheet", async () => {
    const own = (css: string) => utilityRules(css, { layers: true });
    // theme.css, which every compile here holds, then each package's own.
    const base = own(await compiledCss([]));
    const seen = new Map<string, CompiledRule>(
      base.map((rule) => [`theme.css: ${rule.selector}`, rule]),
    );
    const known = new Set(base.map((rule) => rule.selector));
    for (const pkg of readdirSync(PACKAGES)) {
      const sheet = join(PACKAGES, pkg, "styles.css");
      if (!statSync(join(PACKAGES, pkg)).isDirectory() || !existsSync(sheet))
        continue;
      for (const rule of own(await compiledCss([], [`../${pkg}/styles.css`])))
        if (!known.has(rule.selector))
          seen.set(`${pkg}/styles.css: ${rule.selector}`, rule);
    }
    // Each package that joins the contract takes its rules out of its styles.css: 234 are left
    // after UI-535 batch 1.
    expect(seen.size).toBeGreaterThan(200);
    const allowed = (selector: string) =>
      SHEET_ALLOWED.some((each) => each.selector === selector);
    const unkeyed = [...seen]
      .filter(([, rule]) => toggled(rule).length > 0 && !allowed(rule.selector))
      .map(([where]) => where);
    expect(unkeyed).toEqual([]);
    const stale = SHEET_ALLOWED.filter(
      ({ selector }) =>
        ![...seen.values()].some(
          (rule) => rule.selector === selector && toggled(rule).length > 0,
        ),
    );
    expect(stale).toEqual([]);
  });

  // A part whose look is its own CSS (src/css/, `.orz-button`) carries no classes a source could
  // show, so its compiled rules are read as the build ships them: a state rule's subject is the
  // part itself, `.orz-button:hover`, never a `*` or a type under it.
  it("nor does a part's own CSS", () => {
    const own = [...COMPILED].flatMap(([file, css]) =>
      utilityRules(css, { layers: true }).map((rule) => ({ file, rule })),
    );
    expect(own.map(({ file }) => file)).toContain("button.css");
    // It reads the states a part's look turns on.
    expect(own.some(({ rule }) => statesIn(rule.selector).length > 0)).toBe(
      true,
    );
    const unkeyed = own
      .filter(({ rule }) => toggled(rule).length > 0)
      .map(
        ({ file, rule }) =>
          `${file}: ${toggled(rule).join(" ")}: ${rule.selector}`,
      );
    expect(unkeyed).toEqual([]);
    const read = (css: string) =>
      utilityRules(`@layer orz.default { ${css} }`, { layers: true }).some(
        (rule) => toggled(rule).length > 0,
      );
    expect(read(".orz-button:hover { color: red; }")).toBe(false);
    expect(read(".orz-button:hover * { color: red; }")).toBe(true);
    expect(read(".orz-button[aria-expanded] svg { color: red; }")).toBe(true);
  });

  it("tells the forms that restyle a subtree from those that do not", async () => {
    const forms: [cls: string, unkeyed: boolean][] = [
      ["group-hover/x:opacity-100", true],
      ["group-data-[state=open]/x:rotate-180", true],
      ["group-has-focus-visible/x:opacity-0", true],
      ["peer-disabled:opacity-50", true],
      ["data-highlighted:**:text-foreground", true],
      ["data-current:*:[--primary:red]", true],
      ["aria-expanded:[&>svg]:rotate-90", true],
      [
        "[@media(hover:hover)]:[:where([data-slot=x]):hover_&]:opacity-100",
        false,
      ],
      ["[:where([data-slot=x])[data-state=open]_&]:rotate-180", false],
      ["[:where(.peer):disabled~&]:opacity-50", false],
      ["data-highlighted:[--x-lit:1]", false],
      ["[@container_style(--x-lit:1)]:[:is(&&&_*)]:text-foreground", false],
      ["[[aria-expanded=true]>svg&]:rotate-90", false],
      // The state on the subject itself restyles that element alone.
      ["[&_a:hover]:underline", false],
      // A state set once.
      ["data-[size=sm]:*:size-3", false],
    ];
    const read = await Promise.all(
      forms.map(
        async ([cls]): Promise<[string, boolean]> => [
          cls,
          utilityRules(await compiledCss([cls])).some(
            (rule) => toggled(rule).length > 0,
          ),
        ],
      ),
    );
    expect(read).toEqual(forms);
  });

  // As nav-list.tsx wrote its links' look, `… ${ROW_ICONS}`, until its look joined the contract.
  it("reads a look built from template strings", () => {
    const look = `const LINK = \`flex \${ROW_ICONS} data-current:state-cue\`;`;
    expect(sourceClasses(look)).toEqual(["flex", "data-current:state-cue"]);
  });
});
