import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

// A drag toggles a state on an element with many descendants: data-dragging, data-settling and
// data-selecting on the board's root, data-settling and data-selecting on the copy, data-open on
// a column's cards. Chromium restyles only the descendants a rule over that state can reach,
// which it reads from the rule's subject: `[data-y] .part` reaches the elements with `.part`.
// Tailwind writes `group-data-y/board:` as `.part:is(:where(.group\/board)[data-y] *)` and
// `**:` as `:is(.x[data-y] *)`, whose subject inside `:is()` is `*`: every toggle then restyled
// everything in the board, 35-45ms a time on a board of thirty cards (UI-505). The classes are
// compiled as an app compiles them and their selectors read as text: happy-dom's matches() reads
// no descendant combinator inside `:is()`, so it could not tell the two apart.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class.
const read = (path: string) =>
  readFileSync(join(import.meta.dirname, "..", path), "utf8");
const THEME = read("theme.css");
const RAYMOND = read("styles/raymond.css");
const SOURCE = read("src/components/board.tsx");

const TOGGLED = /\[data-(dragging|settling|selecting|open)\]/;

/** A block of `css` that starts with `head`, braces balanced. */
function blockOf(css: string, head: string): string {
  const start = css.indexOf(head);
  expect(start, head).toBeGreaterThanOrEqual(0);
  let end = css.indexOf("{", start) + 1;
  for (let open = 1; open > 0; end++) {
    if (css[end] === "{") open++;
    if (css[end] === "}") open--;
  }
  return css.slice(start, end);
}

/** Every selector of a style rule in `css`, a list split at its top-level commas. */
function selectorsOf(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: string[] = [];
  for (const m of text.matchAll(/([^{};]+)\{[^{}]*\}/g)) {
    const prelude = (m[1] ?? "").trim();
    if (prelude.startsWith("@")) continue;
    let depth = 0;
    let from = 0;
    for (let i = 0; i < prelude.length; i++) {
      const c = prelude[i];
      if (c === "(" || c === "[") depth++;
      if (c === ")" || c === "]") depth--;
      if (c === "," && depth === 0) {
        out.push(prelude.slice(from, i).trim());
        from = i + 1;
      }
    }
    out.push(prelude.slice(from).trim());
  }
  return out;
}

/** The arguments of each `:is()` and `:not()` in `selector`, parentheses balanced. */
function pseudoArguments(selector: string): string[] {
  const out: string[] = [];
  for (const m of selector.matchAll(/:(is|not|where)\(/g)) {
    let end = m.index + m[0].length;
    for (let depth = 1; depth > 0; end++) {
      if (selector[end] === "(") depth++;
      if (selector[end] === ")") depth--;
    }
    out.push(selector.slice(m.index + m[0].length, end - 1));
  }
  return out;
}

/** The CSS Tailwind writes for `classes`, with the package's own variants. */
async function build(classes: string[]): Promise<string> {
  const source = [
    blockOf(RAYMOND, "@custom-variant raymond {"),
    blockOf(THEME, "@custom-variant touch {"),
    blockOf(THEME, "@custom-variant can-hover {"),
    "@tailwind utilities;",
  ].join("\n");
  const compiler = await compile(source, { base: import.meta.dirname });
  return compiler.build(classes);
}

/** The classes of the one string in the source that holds `marker`. */
function classesWith(marker: string): string[] {
  const strings = [...SOURCE.matchAll(/"([^"\n]*)"/g)]
    .map((m) => m[1] ?? "")
    .filter((each) => each.includes(marker));
  expect(strings, marker).toHaveLength(1);
  return (strings[0] ?? "").split(/\s+/).filter(Boolean);
}

describe("Board restyle under a drag (UI-505)", () => {
  it("reads each state its drag toggles from an ancestor, on the parts it styles alone", async () => {
    // Every class the board writes, from each string in its source.
    const classes = [...SOURCE.matchAll(/"([^"\n]*)"/g)].flatMap((m) =>
      (m[1] ?? "").split(/\s+/).filter(Boolean),
    );
    const selectors = selectorsOf(await build(classes)).filter((each) =>
      TOGGLED.test(each),
    );
    // The board's own states, the copy's and a column's cards'.
    for (const state of ["dragging", "settling", "selecting", "open"])
      expect(selectors.some((each) => each.includes(`[data-${state}]`))).toBe(
        true,
      );
    const reachEverything = selectors.filter((each) =>
      pseudoArguments(each).some(
        (inside) => TOGGLED.test(inside) && /(^|\s)\*$/.test(inside.trim()),
      ),
    );
    expect(reachEverything).toEqual([]);
  });

  // An inherited property a drag changes on the board or a card reaches every element in it,
  // whatever the selector: taking the cards' pointer events off and the board's text selection
  // restyled each card whole, as a drag began and as it ended. The board holds the pointer and
  // turns down `selectstart` instead. The grab cursor, set on the board alone, is cheap to inherit.
  it("changes nothing the board's cards inherit as a drag begins and ends", async () => {
    const classes = [
      ...classesWith("group/board flex"),
      ...classesWith("group/board-card relative"),
      ...classesWith("font-medium text-foreground"),
    ];
    const css = (await build(classes)).replace(/\/\*[\s\S]*?\*\//g, "");
    const inherited = [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
      .filter(
        (m) =>
          (m[1] ?? "").includes("[data-dragging]") &&
          /(^|[\s;])(pointer-events|(-webkit-)?user-select|visibility)\s*:/.test(
            m[2] ?? "",
          ),
      )
      .map((m) => (m[1] ?? "").trim());
    expect(inherited).toEqual([]);
  });
});
