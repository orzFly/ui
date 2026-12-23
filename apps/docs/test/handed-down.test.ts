// @vitest-environment node
// The table of what each look hands down (scripts/handed-down.ts), which "Your own look" shows.
import { join } from "node:path";
import postcss from "postcss";
import { expect, it } from "vitest";
import { compileCss } from "../../../packages/ui/scripts/build-css.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import {
  handedDown,
  handedDownIn,
  isSurface,
  resetTokens,
} from "../scripts/handed-down.ts";

const ROOT = join(import.meta.dirname, "../../..");

it("reads from the looks' sources what they compile to", async () => {
  const compiled = [];
  for (const contract of CONTRACTS)
    for (const look of [...contract.LOOKS].sort()) {
      const file = join(ROOT, contract.dir, `src/css/${look}.css`);
      const { css } = await compileCss(file);
      compiled.push({
        look,
        rows: handedDownIn(postcss.parse(css), contract, look),
      });
    }
  expect(resetTokens()).toEqual(compiled);
});

it("names the part a token is set on, with the value it is set for", () => {
  const rows = handedDown();
  const of = (look: string) =>
    rows
      .filter((row) => row.look === look)
      .map(({ on, tokens }) => [on.join(", "), tokens.join(" ")]);
  expect(of("pane")).toEqual([
    [".orz-pane--variant-sidebar", "--background --accent --accent-foreground"],
    [".orz-pane-group", "--background"],
  ]);
  // A card's intent hands its own wash down too, which the card's own row says already.
  expect(of("card")).toEqual([
    [".orz-card", "--background"],
    [
      ".orz-card--intent-* .orz-card-header, .orz-card--intent-* .orz-card-footer",
      "--muted-foreground",
    ],
  ]);
});

// A look is listed when it gives a ground. One that is new here sets a token to draw itself, and
// joins the list, or hands one down with no ground, which `isSurface` then has to learn.
it("leaves out the looks that set a token to draw themselves", () => {
  expect(
    resetTokens().flatMap(({ look, rows }) =>
      rows.length > 0 && !isSurface(rows) ? look : [],
    ),
  ).toEqual([
    // On a masthead, their own fill and edge, a step from the bar's.
    "avatar",
    // An intent, or the destructive variant, is a key drawn in another primary.
    "button",
    "highlighted-input",
    "input",
    "kbd",
    // An intent fills the bar.
    "meter",
    "search-input",
    // An intent colours the chosen segment.
    "segmented-control",
    "textarea",
    // An item's name on a lid with an intent, in the lid's ink.
    "toolbar",
    // Where the focus ring of a row's rename field stands, and that a document has none.
    "tree",
    "markdown-editor",
  ]);
});
