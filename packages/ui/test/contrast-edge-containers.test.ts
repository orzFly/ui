import { describe, expect, it } from "vitest";
import { rulesOf } from "./cascade.ts";
import { compiledParts } from "./compiled-selectors.ts";

// A contrast theme drops shadows and paints every fill the page's own colour, so a groove, a sheet
// of paper or the block that says where you are would be its words alone there. Each takes a line
// then, and only then, as a line takes room. Nothing in a browser of ours shows it missing: it is
// read from the CSS.

const LOOKS = compiledParts();

const EDGED: [look: string, part: string, line: string][] = [
  ["ansi-view", "ansi-view", "border"],
  ["ansi-view", "ansi-lid", "border-bottom"],
  ["banner", "banner", "border-bottom"],
  ["board", "board-column", "border"],
  ["board", "board-placeholder", "border"],
  ["board", "board-card", "border"],
  ["code-block", "code-block", "border"],
  ["code-block", "code-block-view", "border"],
  ["empty-state", "empty-state", "border"],
  ["fence-frame", "fence-tools", "border"],
  ["frame", "frame", "border"],
  ["frame", "frame-bar--side-top", "border-bottom"],
  ["frame", "frame-bar--side-bottom", "border-top"],
  ["hex", "hex", "border"],
  ["hex", "hex-header", "border-bottom"],
  ["hex", "hex-status", "border-top"],
  ["hex-inspector", "hex-inspector", "border"],
  ["hex-inspector", "hex-inspector-list", "border"],
  ["json-view", "json-view-content", "border"],
  ["json-view", "json-view-value-box", "border"],
  ["json-view", "json-view-key", "border"],
  ["json-view", "json-warning", "border-bottom"],
  ["markdown", "markdown", "border"],
  ["markdown", "markdown-frontmatter", "border"],
  ["nav-list", "nav-list-link", "border"],
  ["nav-list", "nav-list-group-row", "border"],
  ["nav-list", "nav-list-group-toggle", "border"],
  ["pane", "pane-group", "border"],
  ["save-bar", "save-bar", "border-top"],
  ["sheet", "sheet-content--side-top", "border-bottom"],
  ["sheet", "sheet-content--side-right", "border-left"],
  ["sheet", "sheet-content--side-bottom", "border-top"],
  ["sheet", "sheet-content--side-left", "border-right"],
  ["tab-nav", "tab-nav-link", "border"],
  ["table", "table-container", "border"],
  ["table", "table-head", "border-bottom"],
  ["table", "table-cell", "border-bottom"],
  ["tabs", "tabs-trigger", "border"],
];

describe("in a contrast theme", () => {
  it.each(EDGED)("%s draws a line on %s", (look, part, line) => {
    const lines = rulesOf(LOOKS.get(`${look}.css`) ?? "").filter(
      ({ conditions, declarations }) =>
        conditions.some((each) => each.includes("forced-colors: active")) &&
        (declarations[line] === "1px solid" ||
          declarations[`${line}-width`] === "1px"),
    );
    const named = new RegExp(`\\.orz-${part}(?![\\w-])`);
    expect(lines.some(({ selector }) => named.test(selector))).toBe(true);
  });
});
