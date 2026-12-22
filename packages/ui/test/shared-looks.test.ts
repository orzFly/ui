import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile, optimize } from "@tailwindcss/node";
import { describe, expect, it } from "vitest";
import {
  GROUP_LABEL,
  MENU_GROUP_LABEL,
} from "../src/components/group-label.ts";
import { sheetStyle } from "../src/components/menu-sheet/sheet-style.ts";
import { ROW_ICONS } from "../src/components/row-icons.ts";
import { rulesOf } from "./cascade.ts";

// A look several families share is an @utility in src/css/shared/, which each part's file
// @references and @applies (api.md 7). While a module not in the contract still draws with the
// constant the utility replaces, the two stay equal: each is applied to one selector, compiled
// as a look is, and the two compared. A phone's sheet is the shared `menu-sheet` look, and its
// list `menu-sheet-list`; what keeps either usable with a look turned off, the sheet's stacking
// and clip and its list's scrolling, is each base file's under its sheet's selector, and stays
// the same in every look that draws one. Its sizes are no rule's: the component writes them
// inline (`sheetStyle`), as a caller's class sizing the floating surface beats every rule.

const CSS = join(import.meta.dirname, "../src/css");

// The vocabulary the looks are written in: button.css's head.
const VOCABULARY = readFileSync(join(CSS, "button.css"), "utf8")
  .split("\n")
  .filter((line) => /^@(import|reference)\b/.test(line))
  .join("\n");

async function compiled(source: string): Promise<string> {
  const compiler = await compile(source, { base: CSS, onDependency() {} });
  return optimize(compiler.build([]), { minify: false }).code;
}

/** `classes` applied to `.probe`, with the shared looks to hand. */
const applied = (classes: string) =>
  compiled(
    `${VOCABULARY}\n@reference "./shared/rows.css";\n@reference "./shared/menu-sheet.css";\n.probe { @apply ${classes}; }`,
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

describe.each([
  ["row-icons", ROW_ICONS],
  ["group-label", GROUP_LABEL],
  ["menu-group-label", MENU_GROUP_LABEL],
])("@utility %s", (name, constant) => {
  it("draws what the constant the modules not in the contract read draws", async () => {
    const css = await applied(name);
    expect(css).toContain(".probe");
    expect(css).toBe(await applied(constant));
  });
});

/** The properties a sheet's base or the component holds: none is the shared looks'. */
const KEPT = [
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
  "flex",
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
    "stacks and clips alike in the %s look's base (%s)",
    async (look, selector) => {
      expect(await base(look, selector)).toEqual({
        "z-index": "50",
        overflow: "hidden",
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
      maxHeight: "min(85dvh, calc(var(--menu-sheet-room, 100dvh) - 3rem))",
    });
    expect(sheetStyle({ maxHeight: "50dvh", font: "inherit" })).toEqual(
      expect.objectContaining({ maxHeight: "50dvh", font: "inherit" }),
    );
  });
});
