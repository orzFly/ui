// @vitest-environment node
import postcss, { type Rule } from "postcss";
import selectorParser from "postcss-selector-parser";
import { describe, expect, it } from "vitest";
import { flatSelector, landsOn, partsDrawn } from "../src/vite/selectors.ts";

describe("what a selector lands on", () => {
  const of = (selector: string) =>
    landsOn(selectorParser().astSync(selector).nodes[0]);

  it("is what its last compound that names a part names", () => {
    expect(of(".orz-toolbar .orz-button--size-sm > svg")).toEqual(["button"]);
    expect(of(".orz-toolbar.orz-frame-bar")).toEqual(["toolbar", "frame-bar"]);
    expect(of(".page > span")).toEqual([]);
  });

  it("is read through :is(), and not through what the element is not, or holds", () => {
    expect(of(":is(.orz-toolbar .orz-button, .orz-toggle):hover")).toEqual([
      "button",
      "toggle",
    ]);
    expect(of(".orz-pane:not(.orz-toolbar):has(> .orz-button)")).toEqual([
      "pane",
    ]);
  });
});

describe("a rule's selector", () => {
  const last = (css: string) => {
    const rules: Rule[] = [];
    postcss.parse(css).walkRules((rule) => {
      rules.push(rule);
    });
    return flatSelector(rules.at(-1) as Rule);
  };

  it("takes in the rules it is nested in", () => {
    expect(
      last(".a, .b { @media print { &:hover, > i { &::after {} } } }"),
    ).toBe(":is(:is(.a, .b):hover, :is(.a, .b) > i)::after");
  });

  it("takes in where its @scope starts", () => {
    expect(last("@scope (.a) to (.b) { :scope > i {} }")).toBe(":is(.a) > i");
    expect(last("@scope { :scope {} }")).toBe(":scope");
  });
});

it("a stylesheet draws the parts its rules land on, an empty rule's too", () => {
  const root = postcss.parse(`
    @layer components {
      .orz-card { &:hover { color: red } > .orz-card-title { color: red } }
      .orz-badge--variant-dot::before { content: "" }
      .orz-pane .mine { color: red }
      .orz-kbd {}
      @scope (.orz-list) { :scope { color: red } }
      .mine:not(.orz-toggle):has(.orz-button) { color: red }
      @keyframes in { from { opacity: 0 } }
    }`);
  expect([...partsDrawn(root)].sort()).toEqual([
    "badge",
    "card",
    "card-title",
    "kbd",
    "list",
    "pane",
  ]);
});
