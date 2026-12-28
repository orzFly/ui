import postcss, { type AtRule, type Container, type Rule } from "postcss";
import selectorParser from "postcss-selector-parser";
import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { lookIn } from "../src/names/shape.ts";
import { partsDrawn } from "../src/vite/selectors.ts";
import { gateLook, holdsLooks, scopeSkin } from "../src/vite/skins.ts";
import { matches } from "./cascade.ts";
import { compiledLooks } from "./compile-looks.ts";
import { weigh } from "./specificity.ts";

const S = '[data-skin="retro"]';
const N = `[data-skin]:not(${S})`;
const IN = `:where(${S} *):not(:where(${S} ${N} *))`;
const OUT = `:not(${IN})`;

/** The selector of the first rule of what `rewrite` makes of `selector {}`. */
const selectorOf = (css: string) => {
  let found = "";
  postcss.parse(css).walkRules((rule) => {
    found ||= rule.selector;
  });
  return found;
};
const gated = (selector: string, skins = ["retro"]) =>
  selectorOf(gateLook(`${selector} { color: red }`, skins));
const scoped = (selector: string, skins = ["retro"]) =>
  selectorOf(scopeSkin(`${selector} { color: red }`, skins, null));

/** An `<i>` inside one element for each entry, the outermost first: its `data-skin`, or null for none. */
function nested(chain: readonly (string | null)[]): Element {
  const top = document.createElement("div");
  let at = top;
  for (const skin of chain) {
    const next = document.createElement("div");
    if (skin !== null) next.setAttribute("data-skin", skin);
    at.append(next);
    at = next;
  }
  const inner = document.createElement("i");
  inner.className = "x";
  at.append(inner);
  return inner;
}

describe("which look a nested root's inside is drawn in", () => {
  const look = gated(".x");
  const skin = scoped(".x");

  it.each([
    [[null]],
    [["retro"]],
    [[""]],
    [["other"]],
    [["retro", ""]],
    [["retro", "other"]],
    [["", "retro"]],
    [["other", "retro"]],
    [["", "retro", ""]],
    [["retro", "", "retro", ""]],
  ])("is the nearest root's: %j", (chain) => {
    const el = nested(chain);
    const wears = chain.at(-1) === "retro";
    expect(matches(el, skin)).toBe(wears);
    expect(matches(el, look)).toBe(!wears);
  });

  // The guide says so: a condition that saw one root more would more than double every look.
  it("is the default look where a skin is inside another look inside that same skin", () => {
    const el = nested(["retro", "", "retro"]);
    expect(matches(el, skin)).toBe(false);
    expect(matches(el, look)).toBe(true);
  });

  it("is the default look for one skin and off for each of two that turn it off", () => {
    const both = gated(".x", ["retro", "other"]);
    expect(matches(nested(["retro"]), both)).toBe(false);
    expect(matches(nested(["other"]), both)).toBe(false);
    expect(matches(nested(["retro", "other"]), both)).toBe(false);
    expect(matches(nested(["third"]), both)).toBe(true);
    expect(matches(nested(["retro", "third"]), both)).toBe(true);
    expect(matches(nested([null]), both)).toBe(true);
  });
});

/** The rules no other rule holds, keyframes' left out. */
function outermost(css: string): Rule[] {
  const rules: Rule[] = [];
  postcss.parse(css).walkRules((rule) => {
    for (
      let above = rule.parent as Container | undefined;
      above;
      above = above.parent as Container | undefined
    )
      if (
        above.type === "rule" ||
        (above.type === "atrule" &&
          /keyframes$/i.test((above as unknown as AtRule).name))
      )
        return;
    rules.push(rule);
  });
  return rules;
}

const looks = [...compiledLooks(CONTRACTS.map((each) => each.package))].filter(
  ([{ file }]) => !file.endsWith(".base.css"),
);

describe("a look turned off while a skin shows", () => {
  it.each(looks.map(([{ file }, css]) => [file, css] as const))(
    "%s: every rule asks for the look, and weighs what it did",
    (_, css) => {
      const out = gateLook(css, ["retro"]);
      expect(out.replaceAll(OUT, "")).toBe(postcss.parse(css).toString());
      const before = outermost(css);
      const after = outermost(out);
      expect(after).toHaveLength(before.length);
      after.forEach((rule, i) => {
        const was = before[i].selectors;
        expect(rule.selectors).toHaveLength(was.length);
        rule.selectors.forEach((selector, j) => {
          expect(selector).toContain(OUT);
          expect(weigh(selector)).toEqual(weigh(was[j]));
        });
      });
    },
  );

  // `shippedDrawn` reads which parts a skin is to draw from the files of the looks it turns off
  // alone: one that only another look's file had a rule for would be left bare with no word of it.
  it("draws each part in its own look's file, whichever others have a rule for it", () => {
    const own = new Map(
      CONTRACTS.flatMap((contract) =>
        Object.keys(contract.CONTRACT).map((part): [string, string] => [
          part,
          `${lookIn(contract, part)}.css`,
        ]),
      ),
    );
    const by = new Map<string, string[]>();
    for (const [{ file }, css] of looks)
      for (const part of partsDrawn(postcss.parse(css)))
        by.set(part, [...(by.get(part) ?? []), file]);
    expect(
      [...by].filter(([part, files]) => !files.includes(own.get(part) ?? "")),
    ).toEqual([]);
    expect(by.size).toBeGreaterThan(400);
  });

  // A root of its own answers to its own `data-skin` inside it, never on it: a look's rule for
  // the root itself would stay, or go, with the page's.
  it.each(looks.map(([{ file }, css]) => [file, css] as const))(
    "%s: no rule is about the page itself",
    (_, css) => {
      const about = outermost(css).flatMap((rule) =>
        selectorParser()
          .astSync(rule.selector)
          .nodes.flatMap((selector) => {
            const last = selector.nodes.findLastIndex(
              ({ type }) => type === "combinator",
            );
            return selector.nodes
              .slice(last + 1)
              .filter(
                ({ type, value }) =>
                  (type === "tag" && /^(?:html|body)$/i.test(value ?? "")) ||
                  (type === "pseudo" && /^:root$/i.test(value ?? "")),
              )
              .map(() => selector.toString());
          }),
      );
      expect(about).toEqual([]);
    },
  );
});

describe("the condition's place in a selector", () => {
  it.each([
    [".a", `.a${OUT}`],
    [".a .b:hover", `.a .b:hover${OUT}`],
    [".a::before", `.a${OUT}::before`],
    [".a:before", `.a${OUT}:before`],
    [".a:FIRST-LINE", `.a${OUT}:FIRST-LINE`],
    [".a ::before", `.a ${OUT}::before`],
    ["::selection", `${OUT}::selection`],
    [
      ".a::-webkit-scrollbar-thumb:hover",
      `.a${OUT}::-webkit-scrollbar-thumb:hover`,
    ],
    [".a , .b", `.a${OUT} , .b${OUT}`],
    [".a, ::after", `.a${OUT}, ${OUT}::after`],
    [":is(.a, .b::c) > *", `:is(.a, .b::c) > *${OUT}`],
  ])("%s", (selector, want) => {
    expect(gated(selector)).toBe(want);
  });

  it("is on the outermost rule alone, and never in keyframes", () => {
    expect(
      gateLook(
        ".a { &:hover { x: y } @media print { .b { x: y } } }\n@media print { .c { x: y } }\n@keyframes k { from { x: y } }\n@-webkit-keyframes k { to { x: y } }",
        ["retro"],
      ),
    ).toBe(
      `.a${OUT} { &:hover { x: y } @media print { .b { x: y } } }\n@media print { .c${OUT} { x: y } }\n@keyframes k { from { x: y } }\n@-webkit-keyframes k { to { x: y } }`,
    );
  });

  it("is on what an @scope starts at, and on what its rules find in it", () => {
    expect(
      gateLook(
        "@scope (.a, .b) to (.c) { color: red; :scope { x: y } & > .e { x: y } .d { x: y } }",
        ["retro"],
      ),
    ).toBe(
      `@scope (.a${OUT}, .b${OUT}) to (.c) { color: red; :scope { x: y } & > .e${OUT} { x: y } .d${OUT} { x: y } }`,
    );
  });
});

describe("a skin's own stylesheet", () => {
  it.each([
    [".a::after", `.a${IN}::after`],
    ["body", `body${IN}`],
    // The root that wears it: `<html>`, a root of its own, or that root's portal.
    [":root", S],
    [":ROOT.dark", `${S}.dark`],
    [":root:hover::before", `${S}:hover::before`],
    [":root .a", `${S} .a${IN}`],
    [":root:not(.dark) > .a", `${S}:not(.dark) > .a${IN}`],
    [":not(:root) > .a", `:not(${S}) > .a${IN}`],
    // The page alone.
    ["html", `html:where(${S})`],
    ["html.dark", `html:where(${S}).dark`],
    ["html .a", `html .a${IN}`],
    // Either.
    [":is(:root, .a)", `:is(${S}, .a):where(${S}, ${IN})`],
    [":where(html, .a)", `:where(html:where(${S}), .a):where(${S}, ${IN})`],
  ])("%s", (selector, want) => {
    const out = scoped(selector);
    expect(out).toBe(want);
    expect(weigh(out)).toEqual(weigh(selector));
  });

  it("draws in each of two skins that share it", () => {
    const either = scoped(".x", ["retro", "other"]);
    for (const [chain, drawn] of [
      [["retro"], true],
      [["other"], true],
      [["retro", "other"], true],
      [["retro", ""], false],
      [["third"], false],
    ] as const)
      expect(matches(nested(chain), either)).toBe(drawn);
  });

  it("states the page's layer order first, when it is given one", () => {
    expect(scopeSkin(".a { x: y }", ["retro"], "@layer a, b;")).toBe(
      `@layer a, b;\n.a${IN} { x: y }`,
    );
  });
});

describe("a stylesheet that holds the looks", () => {
  it.each([
    ["@layer orz.default{.a{x:y}}", true],
    ["@layer orz.context { @media print { .a { x: y } } }", true],
    ["@layer orz { @layer default { .a { x: y } } }", true],
    ["@layer orz.tokens, orz.base, orz.default, orz.context;", false],
    ["@layer orz.default {}", false],
    ["@layer orz.base { .a { x: y } } .orz-default { x: y }", false],
    ["@layer default { .a { x: y } }", false],
  ])("%s: %s", (css, want) => {
    expect(holdsLooks(css)).toBe(want);
  });
});
