import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import { describe, expect, it } from "vitest";
import { optimized } from "../scripts/optimize-css.ts";
import {
  SHEET_ROOM,
  sheetStyle,
} from "../src/components/menu-sheet/sheet-style.ts";
import { rulesOf } from "./cascade.ts";

// A look several families share is an @utility in src/css/shared/, which each part's file
// @references and @applies (api.md 7). A phone's sheet is the shared `menu-sheet` look, and its
// list `menu-sheet-list`; what keeps either usable with a look turned off, the sheet's stacking,
// its clip, the column its list scrolls in and the borders that keep it off the phone's insets, and
// that list's scrolling, is each base file's under its sheet's selector, and stays the same in every
// look that draws one. Its sizes are no rule's: the component writes them inline (`sheetStyle`), as
// a caller's class sizing the floating surface beats every rule.

const CSS = join(import.meta.dirname, "../src/css");

// The vocabulary the looks are written in: button.css's head.
const VOCABULARY = readFileSync(join(CSS, "button.css"), "utf8")
  .split("\n")
  .filter((line) => /^@(import|reference)\b/.test(line))
  .join("\n");

async function compiled(source: string): Promise<string> {
  const compiler = await compile(source, { base: CSS, onDependency() {} });
  return optimized(compiler.build([]));
}

/** `classes` applied to `.probe`, with the shared looks to hand. */
const applied = (classes: string) =>
  compiled(
    `${VOCABULARY}\n@reference "./shared/rows.css";\n@reference "./shared/float-ground.css";\n@reference "./shared/menu-sheet.css";\n.probe { @apply ${classes}; }`,
  );

/** A selector list's selectors, split at its top-level commas. */
function selectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      out.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(list.slice(start).trim());
  return out;
}

/** What a look's base file declares for exactly `selector`, outside any condition. */
async function base(look: string, selector: string) {
  const css = await compiled(
    readFileSync(join(CSS, `${look}.base.css`), "utf8"),
  );
  const declared: Record<string, string> = {};
  for (const rule of rulesOf(css)) {
    if (rule.conditions.some((c) => !c.startsWith("@layer"))) continue;
    if (!selectors(rule.selector).includes(selector)) continue;
    Object.assign(declared, rule.declarations);
  }
  return declared;
}

/** The properties a sheet's base or the component holds: none is the shared looks'. */
const KEPT = [
  "border",
  "border-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "width",
  "min-width",
  "max-width",
  "height",
  "min-height",
  "max-height",
  "z-index",
  "overflow",
  "overflow-x",
  "overflow-y",
  "overscroll-behavior",
  "display",
  "flex",
  "flex-direction",
  "position",
];

describe("a phone's sheet", () => {
  it.each(["menu-sheet", "menu-sheet-list"])(
    "leaves its sizes, stacking and scrolling out of @utility %s",
    async (name) => {
      const declared = rulesOf(await applied(name))
        .filter((rule) => rule.selector.includes(".probe"))
        .flatMap((rule) => Object.keys(rule.declarations));
      expect(declared.length).toBeGreaterThan(0);
      expect(declared.filter((property) => KEPT.includes(property))).toEqual(
        [],
      );
    },
  );

  it.each([
    ["dropdown-menu", '.orz-dropdown-menu-content[data-form="sheet"]'],
    ["dropdown-menu", '.orz-dropdown-menu-sub-content[data-form="sheet"]'],
    ["select", '.orz-select-content[data-form="sheet"]'],
    ["popover", '.orz-popover-content[data-form="sheet"]'],
  ])(
    "stacks, clips and is a column alike in the %s look's base (%s)",
    async (look, selector) => {
      expect(await base(look, selector)).toEqual({
        "z-index": "50",
        // The rows scroll only as an item of a column: with a menu's look off and the column in
        // it, those past the sheet's foot were cut off, out of reach.
        display: "flex",
        "flex-direction": "column",
        overflow: "hidden",
        // Clear of the home indicator and the notch, under a skin as well (UI-754).
        border: "solid #0000",
        "border-width":
          "0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)",
      });
    },
  );

  it.each([
    ["dropdown-menu", ".orz-dropdown-menu-sheet-list"],
    ["select", '.orz-select-content[data-form="sheet"] > .orz-select-viewport'],
  ])(
    "scrolls its rows alike in the %s look's base (%s)",
    async (look, selector) => {
      expect(await base(look, selector)).toEqual({
        "min-height": "0",
        flex: "1",
        "overflow-y": "auto",
        "overscroll-behavior": "contain",
      });
    },
  );

  it("takes its sizes inline, under the caller's own style", () => {
    expect(sheetStyle()).toEqual({
      width: "100%",
      maxWidth: "none",
      minWidth: 0,
      height: "auto",
      maxHeight: `min(85dvh, ${SHEET_ROOM})`,
    });
    expect(sheetStyle({ maxHeight: "50dvh", font: "inherit" })).toEqual(
      expect.objectContaining({ maxHeight: "50dvh", font: "inherit" }),
    );
  });
});
