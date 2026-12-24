import { describe, expect, it } from "vitest";
import { rulesOf } from "./cascade.ts";
import { compiledParts } from "./compiled-selectors.ts";

// A contrast theme drops shadows and fills, so a part whose edge is a ring in its shadow would be
// its words alone there. Each takes a border then (css/shared/contrast-edge.css), and only then, as
// a border takes room. Nothing in a browser of ours shows it missing: it is read from the CSS.

// Compiled as the file loads: every look at once takes longer than a test is given.
const LOOKS = compiledParts();

const EDGED: [look: string, parts: string[]][] = [
  ["avatar", ["avatar--shape-circle", "avatar--shape-square"]],
  ["badge", ["badge"]],
  ["button", ["button"]],
  ["checkbox", ["checkbox", "checkbox-mark"]],
  ["dialog", ["dialog-content"]],
  [
    "dropdown-menu",
    [
      "dropdown-menu-content",
      "dropdown-menu-sub-content",
      "dropdown-menu-filter-box",
    ],
  ],
  ["highlighted-input", ["highlighted-input"]],
  ["hover-card", ["hover-card-content"]],
  ["input", ["input"]],
  ["kbd", ["kbd"]],
  ["number-input", ["number-input"]],
  ["password-input", ["password-input"]],
  ["popover", ["popover-content"]],
  ["radio-group", ["radio-group-item", "radio-group-indicator"]],
  ["search-input", ["search-input"]],
  ["segmented-control", ["segmented-control", "segmented-control-item"]],
  ["select", ["select-trigger", "select-button", "select-content"]],
  ["switch", ["switch", "switch-thumb"]],
  ["textarea", ["textarea"]],
  ["toggle", ["toggle"]],
  ["tooltip", ["tooltip-content"]],
];

describe("in a contrast theme", () => {
  it.each(EDGED)("%s's parts have a border", (look, parts) => {
    const edged = rulesOf(LOOKS.get(`${look}.css`) ?? "").filter(
      ({ conditions, declarations }) =>
        conditions.some((each) => each.includes("forced-colors: active")) &&
        declarations.border === "1px solid",
    );
    for (const part of parts)
      expect(
        edged.some(({ selector }) =>
          new RegExp(`\\.orz-${part}(?![\\w-])`).test(selector),
        ),
        part,
      ).toBe(true);
  });

  // Every fill goes there too, so the row the pointer or the keys are on would be as any other.
  it.each([
    ["dropdown-menu", "dropdown-menu-item"],
    ["select", "select-item"],
  ])("a lit row of %s's is outlined", (look, part) => {
    expect(
      rulesOf(LOOKS.get(`${look}.css`) ?? "").some(
        ({ conditions, declarations, selector }) =>
          conditions.some((each) => each.includes("forced-colors: active")) &&
          declarations.outline === "1px solid" &&
          new RegExp(`\\.orz-${part}(?![\\w-])`).test(selector),
      ),
    ).toBe(true);
  });
});
