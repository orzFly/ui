import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Selected text belongs to no component: tailwind.css colours it once for a page of the app's own,
// for every element but the root, and theme.css, which may be on someone else's page, in a root of
// the library's own alone; a terminal draws its own under its own element. In Chromium a root with
// a ::selection of its own restyles the whole page at the start and the end of every view
// transition (UI-519). Read as text.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class, which
// node:fs refuses as a file URL.
const PACKAGES = join(import.meta.dirname, "../..");
const read = (file: string) =>
  readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

/** Every stylesheet the packages ship: each one's styles.css and its looks, and @orz/ui's tailwind.css and theme. */
const SHEETS = [
  ...readdirSync(PACKAGES)
    .flatMap((dir) => {
      const looks = join(PACKAGES, dir, "src/css");
      return [
        join(PACKAGES, dir, "styles.css"),
        join(PACKAGES, dir, "tailwind.css"),
        ...(existsSync(looks) ? readdirSync(looks) : [])
          .filter((file) => file.endsWith(".css"))
          .map((file) => join(looks, file)),
      ];
    })
    .filter((file) => existsSync(file)),
  join(PACKAGES, "ui/theme.css"),
];

/** A selector list's selectors, split at the commas outside parentheses. */
function selectorsOf(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === "(") depth++;
    if (list[i] === ")") depth--;
    if (list[i] === "," && depth === 0) {
      parts.push(list.slice(from, i).trim());
      from = i + 1;
    }
  }
  parts.push(list.slice(from).trim());
  return parts;
}

/** The selectors of every rule in `css` that styles ::selection. */
function selectionSelectors(css: string): string[] {
  return [...css.matchAll(/(?<=^|[{};])\s*([^{};]+?)\s*\{/g)]
    .map((match) => match[1])
    .filter((prelude) => prelude.includes("::selection"))
    .flatMap(selectorsOf)
    .filter((selector) => selector.includes("::selection"));
}

/**
 * Whether the element `selector` gives a ::selection can be the root: nothing
 * stands before it with a combinator, and it does not say `:not(:root)`.
 */
function reachesRoot(selector: string): boolean {
  const subject = selector.slice(0, selector.lastIndexOf("::selection"));
  if (/[ >~+]$/.test(subject)) return false;
  return !subject.includes(":not(:root)");
}

describe("selected text", () => {
  it.each([
    ["tailwind.css", "base", [":where(:not(:root))::selection"]],
    [
      "theme.css",
      "orz.tokens",
      [
        ":where( [data-orz-theme-root][data-theme]:not(:root), [data-orz-theme-root][data-theme] * )::selection",
      ],
    ],
  ])(
    "is coloured once in %s, in %s, for every element it reaches but the root",
    (file, layer, selectors) => {
      const css = read(join(PACKAGES, "ui", file));
      const at = css.indexOf(`${selectors[0]} {`);
      expect(at).toBeGreaterThan(0);
      expect(css.lastIndexOf(`@layer ${layer} {`, at)).toBe(
        css.lastIndexOf("@layer", at),
      );
      const body = css.slice(at, css.indexOf("}", at));
      expect(body).toContain("background-color: var(--orz-selection);");
      expect(body).toContain("color: var(--orz-selection-foreground);");
      // :where() keeps it as light as a bare ::selection, so a terminal's own
      // rule, or a component's, wins whichever layer it is in.
      expect(selectionSelectors(css)).toEqual(selectors);
    },
  );

  it("is never given to the root by any stylesheet a package ships", () => {
    const found = SHEETS.flatMap((file) =>
      selectionSelectors(read(file)).map((selector) => ({ file, selector })),
    );
    // tailwind.css's, theme.css's, @orz/ui-ansi's and @orz/ui-asciinema's at the least.
    expect(found.length).toBeGreaterThanOrEqual(4);
    for (const { file, selector } of found) {
      expect(reachesRoot(selector), `${file}: ${selector}`).toBe(false);
    }
    // The check itself: what it would let through and what it would not.
    expect(
      ["::selection", "*::selection", ":root::selection", "html::selection"]
        .map(reachesRoot)
        .every(Boolean),
    ).toBe(true);
    expect(
      [".orz-ansi-view ::selection", "body > ::selection"].map(reachesRoot),
    ).toEqual([false, false]);
  });
});
