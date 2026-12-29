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
  [
    "avatar",
    [
      "avatar--shape-circle",
      "avatar--shape-square",
      "avatar-badge",
      "avatar-group-count",
    ],
  ],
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
  ["tree", ["tree-drag-image"]],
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
    ["media-controls", "media-buffered", "graytext"],
    // Lines and dots that are nothing but their fill.
    ["avatar", "avatar--shape-hexagon", "canvastext"],
    ["badge", "badge--variant-dot", "canvastext"],
    ["board", "board-column-title", "canvastext"],
    ["code-block", "code-block-wrap-marker", "graytext"],
    ["file-tree", "file-tree-status-dot", "canvastext"],
    ["separator", "separator", "canvastext"],
    ["separator", "separator-line", "canvastext"],
    ["toolbar", "toolbar-active-mark", "canvastext"],
    ["tree", "tree-guide", "canvastext"],
    // Its letters are set in the ink of marked text there, whatever their look says.
    ["matched-text", "matched-text-mark", "mark"],
    ["media-compare", "compare-label-changed", "mark"],
    // So are a log's, whose current match is in the theme's colour for what is selected.
    ["ansi-view", "ansi-view-run", "mark"],
  ])("%s fills %s in a colour of the theme's", (look, part, colour) => {
    expect(
      [`${look}.css`, `${look}.base.css`]
        .flatMap((file) => rulesOf(LOOKS.get(file) ?? ""))
        .some(
          ({ conditions, declarations, selector }) =>
            conditions.some((each) => each.includes("forced-colors: active")) &&
            declarations["background-color"]?.toLowerCase() === colour &&
            new RegExp(`\\.orz-${part}(?![\\w-])`).test(selector),
        ),
    ).toBe(true);
  });

  // Its fill is dropped as the off one's is, and both have the border. It opts out of the forcing, as
  // a browser would lay the page's colour under its words, and the two are one there.
  it.each([
    ["toggle", ".orz-toggle"],
    ["button", ".orz-button--variant-ghost"],
    ["button", ".orz-button--variant-outline"],
    ["button", ".orz-button--variant-secondary"],
    ["toolbar", ".orz-toolbar-button"],
  ])(
    "%s fills %s in the pair for what is selected while it stays on",
    (look, part) => {
      const on = rulesOf(LOOKS.get(`${look}.css`) ?? "").filter(
        ({ conditions, selector }) =>
          conditions.some((each) => each.includes("forced-colors: active")) &&
          selector.includes(part) &&
          /\[(aria-pressed|data-state)/.test(selector),
      );
      const pair = (off: boolean) =>
        on
          .filter(({ selector }) => selector.includes(":disabled") === off)
          .map(({ declarations }) => [
            declarations["background-color"]?.toLowerCase(),
            declarations.color?.toLowerCase(),
          ]);
      expect(pair(false)).toContainEqual(["highlight", "highlighttext"]);
      expect(pair(true)).toContainEqual(["graytext", "canvas"]);
      expect(
        on.some(
          ({ declarations }) => declarations["forced-color-adjust"] === "none",
        ),
      ).toBe(true);
    },
  );

  // As a border takes room between a row's neighbours, and round a word.
  it.each([
    [
      "code-editor",
      ".orz-code-editor .cm-editor:not(.cm-focused) .cm-selectionBackground",
    ],
    ["reorder", ".orz-reorder-item[data-lifted]"],
    ["staged-token", ".orz-staged-token[data-selected]"],
    ["staged-token", ".orz-staged-token-space[data-selected]"],
  ])("%s outlines %s in the colour of what is selected", (look, part) => {
    expect(
      rulesOf(LOOKS.get(`${look}.css`) ?? "").some(
        ({ conditions, declarations, selector }) =>
          conditions.some((each) => each.includes("forced-colors: active")) &&
          declarations.outline?.toLowerCase() === "2px solid highlight" &&
          selector.split(/,\s*/).some((each) => each.startsWith(part)),
      ),
    ).toBe(true);
  });

  // A pane's edge is a gradient or the change of floor, neither of which is drawn there.
  it.each([
    ["top", "1px 0", "0"],
    ["bottom", "0 1px", "0"],
    ["start", "0", "1px 0"],
    ["end", "0", "0 1px"],
    ["none", "0", "0"],
  ])("a pane's %s edge is a border", (edge, block, inline) => {
    const rules = rulesOf(LOOKS.get("pane.css") ?? "");
    const forced = rules.find(
      ({ conditions, selector }) =>
        selector === ".orz-pane" &&
        conditions.some((each) => each.includes("forced-colors: active")),
    )?.declarations;
    expect(forced).toMatchObject({
      "border-style": "solid",
      "border-block-width": "var(--orz-pane-rule-block)",
      "border-inline-width": "var(--orz-pane-rule-inline)",
    });
    const steps = rules.filter(({ selector }) =>
      new RegExp(`^\\.orz-pane--edge-(?:(?:sm|md|lg|xl)-)?${edge}$`).test(
        selector,
      ),
    );
    // Below every breakpoint and from each one up; with no edge to begin with, a pane has no class.
    expect(steps).toHaveLength(edge === "none" ? 4 : 5);
    for (const { declarations } of steps)
      expect(declarations).toMatchObject({
        "--orz-pane-rule-block": block,
        "--orz-pane-rule-inline": inline,
      });
  });

  // The hex caret is a shadow, which a box that keeps its own colours may still draw.
  it.each([
    [".orz-hex-cell-content:after", "var(--orz-cell-caret, none)"],
    [
      '.orz-hex:focus [data-caret="0"] .orz-hex-nibble:first-child:after',
      "inset 0 -2px 0 var(--orz-cell-edge)",
    ],
  ])("the hex caret is drawn on %s", (subject, shadow) => {
    const forced = rulesOf(LOOKS.get("hex.css") ?? "")
      .filter(({ conditions }) =>
        conditions.some((each) => each.includes("forced-colors: active")),
      )
      .map(({ selector, declarations }) => ({
        subjects: selector
          .replaceAll("::", ":")
          .replaceAll("'", '"')
          .split(/,\s*/),
        declarations,
      }));
    expect(
      forced.find(
        ({ subjects, declarations }) =>
          subjects.includes(subject) && "box-shadow" in declarations,
      )?.declarations["box-shadow"],
    ).toBe(shadow);
    expect(
      forced
        .filter(({ declarations }) => "forced-color-adjust" in declarations)
        .flatMap(({ subjects }) => subjects),
    ).toEqual([".orz-hex-cell-content:after", ".orz-hex-nibble:after"]);
  });

  // A colour that is the content is left as it is: a swatch, the picker's area and bars.
  it.each([
    // A series' colour, a day's and a side's.
    ["calendar-heatmap", "calendar-heatmap-cell"],
    ["category-chart", "category-chart-bar"],
    ["chart", "chart-bar"],
    ["chart", "chart-area"],
    ["chart", "chart-legend-mark"],
    ["chart", "chart-line"],
    ["media-compare", "compare-tick"],
    // Light in a dark ring, over whatever the picture holds.
    ["media-compare", "compare-crosshair"],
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
