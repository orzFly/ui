// @vitest-environment node
// What each look hands down (scripts/handed-down.ts), which contract.json and "Your own look" list.
import { join } from "node:path";
import postcss from "postcss";
import { expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { compileCss } from "../scripts/build-css.ts";
import {
  contractClasses,
  handedDown,
  handedDownIn,
  isSurface,
  resetTokens,
} from "../scripts/handed-down.ts";
import { merged, spread } from "../scripts/optimize-css.ts";
import { GROUNDS, type HandedDown, keptGrounds } from "../src/vite/grounds.ts";

const ROOT = join(import.meta.dirname, "../../..");

const known = contractClasses();
const compiled: { look: string; rows: HandedDown[]; css: string }[] = [];
for (const contract of CONTRACTS)
  for (const look of [...contract.LOOKS].sort()) {
    const file = join(ROOT, contract.dir, `src/css/${look}.css`);
    // Read with its lists of classes as the look writes them: a value of each of a dimension's is
    // the dimension's, which the rule for each that ships no longer says.
    const { css } = await compileCss(file, (built) => merged(built).toString());
    const root = postcss.parse(css);
    const rows = handedDownIn(root, contract, look, known);
    spread(root);
    compiled.push({ look, rows, css: root.toString() });
  }

it("reads from the looks' sources what they compile to", () => {
  expect(resetTokens()).toEqual(
    compiled.map(({ look, rows }) => ({ look, rows })),
  );
});

// The default looks are a whole skin that hands every ground down, so `orzui skin lint` has nothing
// to remind it of; with its grounds out, it has each to.
it("holds what the lint asks of a skin to what the looks do themselves", () => {
  const roots = compiled.map(({ css }) => postcss.parse(css));
  expect(keptGrounds(roots, handedDown())).toEqual([]);

  for (const root of roots)
    root.walkDecls(/^--orz-(?:background|card)$/, (decl) => {
      decl.remove();
    });
  const asked = keptGrounds(roots, handedDown()).map(({ on }) => on);
  expect(
    handedDown()
      .filter(({ tokens: [token = ""] }) => GROUNDS.includes(token))
      .flatMap(({ on }) => on)
      .filter((on) => !asked.some((each) => each.startsWith(on))),
  ).toEqual([
    // A card's content is a block only in an intent, and none where a card lies alone in it.
    ".orz-card--intent-* .orz-card-content",
    // Handed down where the look paints no `background`: what sonner and the terminal paint from
    // variables of their own. A save bar has a fill only while it sticks, which the lint takes for a
    // moment's.
    ".orz-save-bar",
    ".orz-sonner-toast",
    ".orz-ansi-view-fence",
    // A card of files is a groove while it is open, which the lint takes for a moment's too.
    ".orz-attachment-list--variant-card",
    // A tree with no frame round it is a block of its own, by an attribute, which the lint takes for
    // a moment's too.
    ".orz-json-view",
  ]);
});

it("names the part a token is set on, with the value it is set for", () => {
  const rows = handedDown();
  const of = (look: string) =>
    rows
      .filter((row) => row.look === look)
      .map(({ on, tokens }) => [on.join(", "), tokens.join(" ")]);
  expect(of("pane")).toEqual([
    [".orz-pane--variant-statusbar", "--orz-background --orz-color-groove"],
    [
      ".orz-pane--variant-sidebar",
      "--orz-background --orz-accent --orz-accent-foreground --orz-color-groove",
    ],
  ]);
  // A card's intent hands its floor down too, which the card's own row says already.
  expect(of("card")).toEqual([
    [
      ".orz-card, .orz-module-grid, .orz-card--intent-* .orz-card-content",
      "--orz-background",
    ],
    [
      ".orz-card--intent-* .orz-card-header, .orz-card--intent-* .orz-card-footer",
      "--orz-muted-foreground",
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
    // A warning's words are reversed out of its colour, as they are out of a primary.
    "badge",
    // Rows and cards lit or picked, and one lifted, hand down the quiet words raised for them.
    "board",
    // An intent, or the destructive variant, is a key drawn in another primary.
    "button",
    // An invalid box, once ticked, is a chip of the destructive colour.
    "checkbox",
    // On dark a lit row, the lightest ground there is, hands the ink down for its quiet parts.
    "filter-menu",
    "link-card",
    "list",
    // An intent fills the bar.
    "meter",
    "nav-list",
    // As a box is.
    "radio-group",
    "reorder",
    // An intent colours the chosen segment.
    "segmented-control",
    "tab-nav",
    "table",
    "tabs",
    // An item's name on a lid with an intent, in the lid's ink.
    "toolbar",
    // On dark, where it is a popover's colour, it hands down the quiet words raised for one. On light
    // it is the page's ink, and written in the page's ground.
    "tooltip",
    // Where the focus ring of a row's rename field stands, and that a document has none.
    "tree",
    // Read-only, its words are the quiet ones.
    "code-editor",
    "markdown-editor",
  ]);
});
