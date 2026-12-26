import { describe, expect, it } from "vitest";
import { rulesOf } from "./cascade.ts";
import { compiledParts } from "./compiled-selectors.ts";

// A contrast theme drops shadows and fills, so a part whose edge is a ring in its shadow would be
// its words alone there. Each takes a border then (css/shared/contrast-edge.css), and only then, as
// a border takes room. Nothing in a browser of ours shows it missing: it is read from the CSS.

// Compiled as the file loads: every look at once takes longer than a test is given.
const LOOKS = compiledParts();

const EDGED: [look: string, parts: string[]][] = [
  ["ansi-view", ["ansi-search"]],
  ["avatar", ["avatar--shape-circle", "avatar--shape-square"]],
  ["badge", ["badge"]],
  ["button", ["button"]],
  ["checkbox", ["checkbox", "checkbox-mark"]],
  ["code-editor", ["code-editor--variant-field"]],
  ["color-picker", ["color-picker-chip"]],
  ["dialog", ["dialog-content"]],
  [
    "dropdown-menu",
    [
      "dropdown-menu-content",
      "dropdown-menu-sub-content",
      "dropdown-menu-filter-box",
    ],
  ],
  ["file-drop", ["file-drop-highlight"]],
  ["highlighted-input", ["highlighted-input"]],
  ["hover-card", ["hover-card-content"]],
  ["input", ["input"]],
  ["kbd", ["kbd"]],
  ["media-controls", ["media-controls"]],
  ["meter", ["meter"]],
  ["number-input", ["number-input"]],
  ["password-input", ["password-input"]],
  ["patch-view", ["patch-view-series"]],
  ["popover", ["popover-content"]],
  ["query-box", ["query-box-panel", "highlighted-input"]],
  ["radio-group", ["radio-group-item", "radio-group-indicator"]],
  ["search-input", ["search-input"]],
  ["segmented-control", ["segmented-control", "segmented-control-item"]],
  ["select", ["select-trigger", "select-button", "select-content"]],
  ["skeleton", ["skeleton"]],
  ["slider", ["slider-track", "slider-thumb"]],
  ["switch", ["switch", "switch-thumb"]],
  ["textarea", ["textarea"]],
  [
    "theme-editor",
    [
      "theme-editor-body",
      "theme-editor-deleted",
      "theme-editor-import-kind",
      "theme-editor-import-list",
      "theme-editor-import-status",
      "theme-editor-mode",
      "theme-editor-mode-option",
      "theme-editor-notice",
    ],
  ],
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
    ["filter-menu", "filter-menu-row"],
    ["filter-menu", "filter-menu-submenu-action"],
    ["query-box", "query-box-option"],
    ["select", "select-item"],
    // No row, but as an edge would take room on its line, it is outlined too.
    ["staged-token", "staged-token"],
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

  // A fill that is the value itself takes a colour of the theme's own, which it leaves.
  it.each([
    ["slider", "slider-range", "highlight"],
    ["meter", "meter-fill", "highlight"],
    ["media-controls", "media-marker", "canvastext"],
    // Its letters are set in the ink of marked text there, whatever their look says.
    ["matched-text", "matched-text-mark", "mark"],
    ["media-compare", "compare-label-changed", "mark"],
    // So are a log's, whose current match is in the theme's colour for what is selected.
    ["ansi-view", "ansi-view-run", "mark"],
  ])("%s fills %s in a colour of the theme's", (look, part, colour) => {
    expect(
      rulesOf(LOOKS.get(`${look}.css`) ?? "").some(
        ({ conditions, declarations, selector }) =>
          conditions.some((each) => each.includes("forced-colors: active")) &&
          declarations["background-color"]?.toLowerCase() === colour &&
          new RegExp(`\\.orz-${part}(?![\\w-])`).test(selector),
      ),
    ).toBe(true);
  });

  // A colour that is the content is left as it is: a swatch, the picker's area and bars.
  it.each([
    // A series' colour, a day's and a side's.
    ["calendar-heatmap", "calendar-heatmap-cell"],
    ["category-chart", "category-chart-bar"],
    ["chart", "chart-bar"],
    ["chart", "chart-legend-mark"],
    ["chart", "chart-line"],
    ["media-compare", "compare-tick"],
    ["sparkline", "sparkline-bar"],
    ["color-picker", "color-picker-area"],
    ["color-picker", "color-picker-slider"],
    ["color-picker", "color-picker-compare"],
    ["color-picker", "color-picker-swatch"],
    ["color-picker", "color-picker-trigger-swatch"],
    ["theme-editor", "theme-editor-swatch"],
    ["theme-editor", "theme-editor-pair-preview"],
    ["theme-menu", "theme-menu-swatch-scheme"],
    ["theme-menu", "theme-menu-terminal-swatch"],
  ])("%s keeps the colours of %s", (look, part) => {
    expect(
      rulesOf(LOOKS.get(`${look}.css`) ?? "").some(
        ({ declarations, selector }) =>
          declarations["forced-color-adjust"] === "none" &&
          new RegExp(`\\.orz-${part}(?![\\w-])`).test(selector),
      ),
    ).toBe(true);
  });
});
