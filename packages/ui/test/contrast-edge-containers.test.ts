import { describe, expect, it } from "vitest";
import { rulesOf } from "./cascade.ts";
import { compiledParts } from "./compiled-selectors.ts";

// A contrast theme drops shadows and paints every fill the page's own colour, so a groove, a sheet
// of paper or the block that says where you are would be its words alone there. Each takes a line
// then, and only then, as a line takes room. Nothing in a browser of ours shows it missing: it is
// read from the CSS.

const LOOKS = compiledParts();

const EDGED: [look: string, part: string, line: string][] = [
  ["banner", "banner", "border-bottom"],
  ["board", "board-column", "border"],
  ["board", "board-placeholder", "border"],
  ["board", "board-card", "border"],
  ["empty-state", "empty-state", "border"],
  ["card", "card", "border"],
  ["card", "card-content", "border"],
  ["card", "module-grid", "border"],
  ["description-list", "description-list--variant-figures", "border"],
  ["frame", "frame", "border"],
  ["frame", "frame-bar--side-top", "border-bottom"],
  ["frame", "frame-bar--side-bottom", "border-top"],
  ["link-card", "link-card", "border"],
  ["list", "list", "border"],
  ["list", "list-item", "border-bottom"],
  ["modal-page", "modal-page-content", "border"],
  ["nav-list", "nav-list-link", "border"],
  ["nav-list", "nav-list-group-row", "border"],
  ["nav-list", "nav-list-group-toggle", "border"],
  ["pane", "pane-group", "border"],
  ["preview-card", "preview-card-picture", "border"],
  ["save-bar", "save-bar", "border-top"],
  ["selection-action", "selection-action", "border"],
  ["sheet", "sheet-content--side-top", "border-bottom"],
  ["sheet", "sheet-content--side-right", "border-left"],
  ["sheet", "sheet-content--side-bottom", "border-top"],
  ["sheet", "sheet-content--side-left", "border-right"],
  ["sticky-title", "sticky-title-bar", "border-bottom"],
  ["tab-nav", "tab-nav-link", "border"],
  ["table", "table-container", "border"],
  ["table", "table-head", "border-bottom"],
  ["table", "table-cell", "border-bottom"],
  ["tabs", "tabs-trigger", "border"],
  ["window", "window-title-bar", "border-bottom"],
];

/** A pseudo-element spelled one way, as the optimizer writes it with one colon. */
const colons = (selector: string) =>
  selector.replaceAll("'", '"').replace(/::(before|after)/g, ":$1");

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

  // Open, picked and the keyboard's place are a shape, a colour and a ring elsewhere, and there have
  // to be told apart as well: a bar down the row's start, a hairline round it and a wider ring.
  it.each([
    [
      "list",
      ".orz-list-item[data-current]::before",
      "border-inline-start-width",
    ],
    ["list", ".orz-list-item[data-selected]", "outline"],
    [
      "table",
      '.orz-table-row[aria-current="true"]::after',
      "border-inline-start",
    ],
    ["table", '.orz-table-row[data-state="selected"]::after', "border"],
    ["tree", ".orz-tree-row[data-current]::before", "background"],
    [
      "link-card",
      '.orz-link-card:is([aria-current="true"], [aria-current="page"])',
      "border",
    ],
  ])("%s marks %s", (look, part, property) => {
    const rules = rulesOf(LOOKS.get(`${look}.css`) ?? "").filter(
      ({ conditions, selector }) =>
        conditions.some((each) => each.includes("forced-colors: active")) &&
        colons(selector).includes(colons(part)),
    );
    expect(rules.some(({ declarations }) => property in declarations)).toBe(
      true,
    );
  });
});
