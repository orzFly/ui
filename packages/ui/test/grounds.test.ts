// @vitest-environment node
// Which fills of a skin `orzui skin lint` reminds of: those whose colour what stands in the part does
// not get to know of. A reminder that is wrong costs more than one that is missing.
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { keptGrounds } from "../src/vite/grounds.ts";

const HANDED = [
  { on: [".orz-card"], tokens: ["--orz-background"] },
  { on: [".orz-dialog-content"], tokens: ["--orz-background"] },
  {
    on: [".orz-pane--variant-sidebar"],
    tokens: ["--orz-background", "--orz-accent"],
  },
  {
    on: [".orz-query-box--panel-float .orz-query-box-panel"],
    tokens: ["--orz-background"],
  },
  { on: [".orz-frame-bar"], tokens: ["--orz-card"] },
  // No ground: a colour of the words, which a skin sets or leaves as it likes.
  { on: [".orz-frame-bar--intent-*"], tokens: ["--orz-muted-foreground"] },
];

const kept = (...sheets: string[]) =>
  keptGrounds(
    sheets.map((css) => postcss.parse(css)),
    HANDED,
  ).map(({ on, token }) => `${on} ${token}`);

describe("a fill is asked to hand its colour down", () => {
  it.each([
    [
      "where the part's look does, with the token it sets there",
      ".orz-card { background: var(--orz-card) } .orz-frame-bar { background-color: red }",
      [".orz-card --orz-background", ".orz-frame-bar --orz-card"],
    ],
    [
      "however the rule is written",
      `@layer components { .orz-card { @media (width > 1px) { background: red } } }
      @scope (.mine) { .orz-dialog-content { background: red } }
      :is(.orz-pane--variant-sidebar, .mine) { background: red }`,
      [
        ".orz-card --orz-background",
        ".orz-dialog-content --orz-background",
        ".orz-pane--variant-sidebar --orz-background",
      ],
    ],
    [
      "for the values its rule fills, those the look hands down for among them",
      `.orz-pane { background: red }
      .orz-query-box-panel { background: red }`,
      [
        ".orz-pane--variant-sidebar --orz-background",
        ".orz-query-box--panel-float .orz-query-box-panel --orz-background",
      ],
    ],
    [
      "for a value filled with another colour than the part's, which is what it hands down",
      `.orz-card { --orz-background: white; background: white }
      .orz-card--intent-danger { background: pink }`,
      [".orz-card--intent-danger --orz-background"],
    ],
    [
      "with a picture over it, or a colour that lets the page through",
      `.orz-card { background: url(grain.png) center / cover no-repeat, red }
      .orz-dialog-content { background: rgb(255 255 255 / 0.6) }`,
      [".orz-card --orz-background", ".orz-dialog-content --orz-background"],
    ],
    [
      "in an app's own place, where nothing hands one down",
      ".mine .orz-card.promo { background: gold }",
      [".orz-card --orz-background"],
    ],
  ])("%s", (_, css, expected) => {
    expect(kept(css)).toEqual(expected);
  });
});

describe("a fill is left alone", () => {
  it.each([
    [
      "with the token beside it, set for what the part holds, or given back",
      `.orz-card { --orz-background: red; background: red }
      .orz-frame-bar { background: red } .orz-frame-bar > * { --orz-card: red }
      .orz-dialog-content { background: red; --orz-background: inherit }`,
    ],
    [
      "for one value, where the token for all of them reads the same variable",
      `.orz-card { --orz-background: var(--fill); background: var(--fill) }
      .orz-card--intent-danger { --fill: pink; background: var(--fill) }
      .orz-card--intent-success { --fill: lime; background: lime }`,
    ],
    [
      "for every value, where the one the look hands down for has a fill and a token of its own",
      `.orz-pane { background: red }
      .orz-pane--variant-sidebar { --orz-background: blue; background: blue }`,
    ],
    [
      "that is the page's colour",
      `.orz-card { background: var(--orz-background) }
      .orz-dialog-content { background: linear-gradient(red, blue) 0 0 / 8px 8px, var(--orz-background) }`,
    ],
    [
      "that is the page's by another name",
      `:root { --paper: var(--sheet); --sheet: var(--orz-background) }
      .orz-card { background: var(--paper) }`,
    ],
    [
      "in the colour the skin gives the page, in each mode",
      `:root { --orz-background: #fffdf7; --paper: #fffdf7 }
      .dark { --orz-background: #111; --paper: #111 }
      .orz-card { background: var(--paper) }`,
    ],
    [
      "that is none",
      `.orz-card { background: none } .orz-dialog-content { background: #0000 }
      .orz-frame-bar { background: revert-layer }`,
    ],
    [
      "that is a line drawn on the ground",
      ".orz-card { background: linear-gradient(red, red) top / 100% 1px no-repeat }",
    ],
    [
      "for a moment",
      ".orz-card:hover, .orz-card[data-selected] { background: red }",
    ],
    [
      "of something else: what stands in the part, a pseudo-element, a part with no ground to hand down",
      `.orz-card > p, .orz-card .orz-card-title:hover, .orz-card::before { background: red }
      .orz-card { .orz-card-title { &:hover { background: red } } }
      .orz-badge, .orz-pane--variant-toolbar { background: red }`,
    ],
    [
      "for every value but the one the look hands down for, or of a part that is another as well",
      `.orz-pane:not(.orz-pane--variant-sidebar) { background: red }
      .orz-pane.orz-selection-action, .orz-pane.mine { background: red }
      .orz-query-box--panel-inline .orz-query-box-panel { background: red }`,
    ],
    [
      "on paper, or in the system's colours",
      `@media print { .orz-card { background: white } }
      @media (forced-colors: active) { .orz-card { background: Canvas } }`,
    ],
  ])("%s", (_, css) => {
    expect(kept(css)).toEqual([]);
  });

  it("whose token is set in another file", () => {
    expect(
      kept(
        ".orz-card { background: red }",
        ".orz-card { --orz-background: red }",
      ),
    ).toEqual([]);
  });
});
