import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type CompiledRule,
  compiledCss,
  compiledParts,
  endsAskedOfAll,
  sourceClasses,
  statesIn,
  unkeyedPlaces,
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
// selectors read as text: both ways of writing one match the same elements.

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
  "data-styled": "whether sonner styles a toast, set as it is drawn",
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
  "data-composing":
    "set by a HighlightedInput on its mirror while an input method composes, to clear the colour of every span in it: the restyle of those spans is what it is for",
  class: "a part's classes, set as it is drawn",
  dir: "the writing direction, set once",
  role: "a part's role, set as it is drawn",
  type: "a control's type, set as it is drawn",
  tabindex: "whether a part takes the focus, set as it is drawn",
  "data-header-follow":
    "an element an app marks as it draws it, to read the viewport chrome variables; never toggled",
  "data-vv-follow":
    "an element an app marks as it draws it, to read the viewport chrome variables; never toggled",
  "data-orz-theme-root":
    "a theme store's own element, marked as the store takes it",
  "data-theme":
    "the theme a store paints: it changes with every token under it, which restyles all of it anyway",
};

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

/** Every rule of the looks, by its file. */
const LOOKS = [...COMPILED].flatMap(([file, css]) =>
  utilityRules(css, { layers: true }).map((rule) => ({ file, rule })),
);

/** The rules of theme.css and of tailwind.css, by file and selector. */
async function pageRules(): Promise<Map<string, CompiledRule>> {
  const own = (css: string) => utilityRules(css, { layers: true });
  // theme.css, which every compile here holds.
  const base = own(await compiledCss([]));
  const known = new Set(base.map((rule) => rule.selector));
  return new Map([
    ...base.map((rule) => [`theme.css: ${rule.selector}`, rule] as const),
    ...own(await compiledCss([], ["./tailwind.css"]))
      .filter((rule) => !known.has(rule.selector))
      .map((rule) => [`tailwind.css: ${rule.selector}`, rule] as const),
  ]);
}

/** The selectors a CodeMirror theme in `source` is keyed by, a name written into one as `.x`. */
function themeSelectors(source: string): string[] {
  return [
    ...source.matchAll(/^\s*(?:"([^"\n]+)"|\[`([^`]+)`\]):\s*\{/gm),
  ].flatMap((m) => {
    const selector = (m[1] ?? m[2] ?? "").replace(/\.?\$\{\w+\}/g, ".x");
    return /[.:]/.test(selector) && !selector.startsWith("@") ? selector : [];
  });
}

/** The rules of every class with a variant in it, or a name Tailwind reaches children by, in `files`. */
async function classRules(files: readonly string[]): Promise<CompiledRule[]> {
  const classes = new Set(
    files.flatMap((file) => sourceClasses(readFileSync(file, "utf8"))),
  );
  return utilityRules(
    await compiledCss(
      [...classes].filter((each) => /[:[]|^-?(?:space|divide)-/.test(each)),
    ),
  );
}

let rules: CompiledRule[];
/** The CodeMirror themes' selectors, by the file that writes them. */
const themed: { file: string; selector: string }[] = [];
const read: string[] = [];
beforeAll(async () => {
  const classes = new Set<string>();
  for (const pkg of readdirSync(PACKAGES)) {
    const src = join(PACKAGES, pkg, "src");
    try {
      if (!statSync(src).isDirectory()) continue;
    } catch {
      continue;
    }
    for (const file of sources(src)) {
      const name = relative(PACKAGES, file);
      const source = readFileSync(file, "utf8");
      read.push(name);
      for (const each of sourceClasses(source))
        if (/[:[]/.test(each)) classes.add(each);
      if (source.includes("EditorView.theme("))
        for (const selector of themeSelectors(source))
          themed.push({ file: name, selector });
    }
  }
  rules = utilityRules(await compiledCss([...classes]));
});

describe("restyle on a state's toggle (UI-508)", () => {
  // Every part draws from its own CSS since UI-535, so hardly a class is left to compile: what
  // this and the next case hold is a class someone writes from here on.
  it("reads every package's sources", () => {
    const packages = new Set(read.map((file) => file.split("/")[0]));
    expect(packages.size).toBeGreaterThan(10);
    expect(read).toContain("ui/src/components/button.tsx");
    expect(read).toContain("ui-json/src/json-row.tsx");
  });

  it("reads no state a page toggles through a subject Chromium cannot key", () => {
    const unkeyed = rules
      .filter((rule) => toggled(rule).length > 0)
      .map((rule) => `${toggled(rule).join(" ")}: ${rule.selector}`);
    expect(unkeyed).toEqual([]);
  });

  // theme.css and the page's own rules. Every part's is in a look, read below, and no sibling's
  // styles.css holds a rule (page-css.test.ts).
  it("nor does the page's own stylesheet", async () => {
    const seen = await pageRules();
    const from = (file: string) =>
      [...seen.keys()].filter((where) => where.startsWith(file)).length;
    expect(from("theme.css")).toBeGreaterThan(10);
    expect(from("tailwind.css")).toBeGreaterThan(0);
    const unkeyed = [...seen]
      .filter(([, rule]) => toggled(rule).length > 0)
      .map(([where]) => where);
    expect(unkeyed).toEqual([]);
  });

  // A part whose look is its own CSS (src/css/, `.orz-button`) carries no classes a source could
  // show, so its compiled rules are read as the build ships them: a state rule's subject is the
  // part itself, `.orz-button:hover`, never a `*` or a type under it.
  it("nor does a part's own CSS", () => {
    expect(LOOKS.map(({ file }) => file)).toContain("button.css");
    // It reads the states a part's look turns on.
    expect(LOOKS.some(({ rule }) => statesIn(rule.selector).length > 0)).toBe(
      true,
    );
    const unkeyed = LOOKS.filter(({ rule }) => toggled(rule).length > 0).map(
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
      ["data-current:*:[--orz-primary:red]", true],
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
    const look = `const LINK = \`flex \${ROW_ICONS} data-current:bg-card\`;`;
    expect(sourceClasses(look)).toEqual(["flex", "data-current:bg-card"]);
  });
});

// The same key is asked for as an element's place among its siblings changes hands, and that one
// changes with every menu, dialog and toast: each comes to the end of <body> and leaves it, and
// the app's root stops being the last child there. A list's rule for `li:last-child > *`, which
// names nothing for that, restyled the app's whole page each time, 0.3 to 0.5 seconds of it on a
// board of 210 cards, and a select's for `span:last-child > svg` every icon (UI-614).
describe("restyle as a page's first or last element changes (UI-614)", () => {
  const FIX =
    "a rule that asks for a place among siblings (:last-child, :nth-child()) has to name a class in what follows it, or Chromium restyles all that could follow, on the whole page, whenever a menu opens. Write `.x:where(li:last-child > *)` as `:where(li:last-child) > .x`, and `.x > span:last-child > svg` as `.x > span:not(.y) > svg`, or give the svg a class";

  const unkeyed = (found: Iterable<{ file: string; selector: string }>) =>
    [...found].flatMap(({ file, selector }) =>
      unkeyedPlaces(selector).map((why) => `${file}: ${selector}: ${why}`),
    );

  it("names what a place among siblings reaches, in a part's CSS and the page's", async () => {
    const found = [
      ...LOOKS.map(({ file, rule }) => ({ file, selector: rule.selector })),
      ...[...(await pageRules())].map(([where, { selector }]) => ({
        file: where.split(":")[0] ?? "",
        selector,
      })),
    ];
    expect(
      found.filter(({ selector }) => selector.includes(":last-child")).length,
    ).toBeGreaterThan(10);
    expect(unkeyed(found), FIX).toEqual([]);
  });

  it("and in a source's classes and an editor's theme", () => {
    expect(themed.map(({ selector }) => selector)).toContain(
      ".cm-completion-icon > .x:first-of-type::before",
    );
    const classes = rules.map(({ selector }) => ({
      file: "a class",
      selector,
    }));
    expect(unkeyed([...classes, ...themed]), FIX).toEqual([]);
  });

  // Each as Chromium 156 restyles it for a <div> put at either end of <body>, on a page of 5,400
  // elements that holds no part.
  it("tells what restyles the page from what does not", () => {
    const forms: [selector: string, unkeyed: boolean][] = [
      [".x:where(li:last-child, li:last-child > *)", true],
      [".x:not(li:last-child *)", true],
      [".x:last-child > *", true],
      [".x:last-child > :not(.y)", true],
      [".x:last-child > :hover", true],
      [".x:last-child > ::before", true],
      [".x:where(.y:last-child) > *", true],
      [".x:where(li:nth-child(2) > *)", true],
      [".x:first-child + div *", true],
      // Every icon there is, whatever else is asked of it.
      [".x > span:last-child > svg", true],
      [".x:last-child > svg:where(.y)", true],
      ['.x:last-child > :where(svg:not([class*="size-"]))', true],
      [".x:nth-child(2) svg", true],
      [":where(li:last-child) > .x", false],
      [".x:last-child > svg.y", false],
      [".x:last-child > :is(.y, .z)", false],
      [".x:last-child > [data-y]::before", false],
      [".x > span:not(.y) > svg", false],
      // The place is the styled element's own, or one it asks of what it holds.
      [".x > :last-child", false],
      [".x svg:last-child::before", false],
      [".x:where(.y > :nth-child(odd))", false],
      [".x:last-child:is(:root *)", false],
      [".x:has(> :last-child > *)", false],
    ];
    expect(
      forms.map(([selector]) => [selector, unkeyedPlaces(selector).length > 0]),
    ).toEqual(forms);
  });
});

// WebKit keeps no such keys. It marks an element as it asks whether it is the first or the last child,
// and restyles all under a marked one that no longer is. Most rules turn the app's root down before
// they ask, by a class of its own or of an ancestor, but no ancestor is looked for inside the brackets
// of an `:is()` or a `:where()`. The avatar group's `:where(.orz-avatar-group > :not(:last-child))`, as
// Tailwind writes `space-*` and `divide-*`, asked the root on every page, and each menu and toast that
// came to the end of <body> restyled it: 500ms of it on a page of 5,700 elements (UI-627).
describe("restyle in WebKit as the page's last element changes (UI-627)", () => {
  const FIX =
    "a rule may not ask every element on the page whether it is the first or the last child. Keep the class that says where outside the brackets: `:where(.x) > :where(:not(:last-child))` for `:where(.x > :not(:last-child))`; or name what is asked, `li:last-child`. Tailwind's `space-*` and `divide-*` are written the first way: set a `gap`, or `[&>li:not(:last-child)]:`";
  const APPS = join(PACKAGES, "../apps");

  it("turns the root down before it asks, in a part's CSS, the page's and a source's classes", async () => {
    const found = [
      ...LOOKS.map(({ file, rule }) => [file, rule.selector] as const),
      ...[...(await pageRules())].map(([where, { selector }]) => {
        return [where.split(":")[0] ?? "", selector] as const;
      }),
      ...rules.map(({ selector }) => ["a class", selector] as const),
      ...themed.map(({ file, selector }) => [file, selector] as const),
    ];
    expect(
      found.flatMap(([file, selector]) =>
        endsAskedOfAll(selector).map((why) => `${file}: ${selector}: ${why}`),
      ),
      FIX,
    ).toEqual([]);
  });

  it("and in the classes of the workspace's apps", async () => {
    const files = readdirSync(APPS).flatMap((app) =>
      sources(join(APPS, app, "src")),
    );
    const found = await classRules(files);
    expect(
      found.filter(({ selector }) => selector.includes(":last-child")).length,
    ).toBeGreaterThan(0);
    expect(
      found.flatMap(({ selector }) => endsAskedOfAll(selector)),
      FIX,
    ).toEqual([]);
  });

  // Each as WebKitGTK 2.54 restyles it for a <div> put at the end of <body>, or at its start, on a page
  // of 3,300 elements that holds a `.y` and no `.x`, its root a `div`.
  it("tells what asks the root from what does not", async () => {
    const forms: [selector: string, asked: boolean][] = [
      [":where(.x > :not(:last-child))", true],
      [":is(.x > :last-child)", true],
      [":where(.x > :only-child)", true],
      [":where(.x > :first-child)", true],
      [":where(.x > :last-child)::before", true],
      [":where(.x > *):not(:last-child)", true],
      [":where(.x > :last-child, .z)", true],
      [":not(.x > :last-child)", true],
      ["div:where(.y > :last-child)", true],
      [":last-child", true],
      ["div:last-child", true],
      [":last-child *", true],
      // The filter that turns an element down by its ancestors looks for one name.
      [":where(.x, .y) > :last-child", true],
      [":hover > :last-child", true],
      [":not(.x) > :last-child", true],
      [".x + :last-child", true],
      // Asked of each ancestor of a `.y` in turn, up to the root.
      [":where(div:last-child) .y", true],
      [":where(.x) > :where(:not(:last-child))", false],
      [".x > :last-child", false],
      [".x > :not(:last-child)::before", false],
      [":where(.x .z) > :last-child", false],
      ["ul > :last-child", false],
      ["[data-x] > :last-child", false],
      [".x:last-child", false],
      ["li:last-child", false],
      [":where(li:last-child) > .y", false],
      [".x:last-child .y", false],
      [".x:where(.y > :last-child)", false],
      [".x > :where(.y > :last-child)", false],
      ["div:has(> :last-child)", false],
    ];
    expect(
      forms.map(([selector]) => [
        selector,
        endsAskedOfAll(selector).length > 0,
      ]),
    ).toEqual(forms);
    const tailwind = utilityRules(
      await compiledCss(["space-y-2", "divide-x"]),
    ).filter(({ selector }) => /space-y|divide-x/.test(selector));
    expect(tailwind.map(({ selector }) => endsAskedOfAll(selector))).toEqual([
      [':last-child in ":last-child"'],
      [':last-child in ":last-child"'],
    ]);
  });
});
