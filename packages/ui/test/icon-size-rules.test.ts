// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  type CompiledRule,
  compiledParts,
  subjectOf,
  utilityRules,
} from "./compiled-selectors.ts";
import { compareWeights, type Weight, weigh } from "./specificity.ts";

// Two kinds of rule size an icon in orz.context. A container's (a row, a trigger, a toggle) is
// about any svg somewhere in it, and weighs one class; an icon's own (an svg that is a part, or
// the svg set straight in one: a badge's, a separator's) weighs more. So whatever a part's icon
// stands in, the part's size wins by weight, and the order the looks load in never decides. The
// sizes each icon draws at are row-icon-size.test.tsx's.

const ONE_CLASS: Weight = [0, 1, 0];

// Compiled as the file loads: it takes seconds on a busy machine, longer than a test may.
const LOOKS = compiledParts();

/** A part that is an icon, by the last word of its name. */
const ICON_PART = /^(svg)?\.orz-[\w-]*-(icon|chevron|glass|sign)(?![\w-])/;

const SIZES = /^(width|height|inline-size|block-size)\s*:/;

/** What is wrong with a rule's weight; none for a rule that sizes no icon in orz.context. */
function wrong({ selector, at, declarations }: CompiledRule) {
  if (!at.includes("@layer orz.context")) return undefined;
  if (!declarations.some((each) => SIZES.test(each))) return undefined;
  const subject = subjectOf(selector);
  // `svg`, `svg:not(…)`, `:where(svg…)`, `svg.orz-x`; never `:has(> svg)` or `:not(svg)`.
  if (
    !ICON_PART.test(subject) &&
    !/^(svg(?![\w-])|:(where|is)\(\s*svg(?![\w-]))/.test(subject)
  )
    return undefined;
  const above = selector.slice(0, selector.length - subject.length).trim();
  const own =
    ICON_PART.test(subject) ||
    /^svg\.orz-/.test(subject) ||
    above.endsWith(">");
  const heavier = compareWeights(weigh(selector), ONE_CLASS);
  if (own)
    return heavier > 0
      ? undefined
      : `${selector}: an icon's own size weighs more than one class (\`> svg\`, \`svg.orz-…\`)`;
  return heavier === 0
    ? undefined
    : `${selector}: a container's size for any icon in it weighs one class (\`:where(svg)\`)`;
}

const inContext = (css: string) =>
  utilityRules(`@layer orz.context { ${css} }`, { layers: true }).map(wrong);

describe("a rule in orz.context that sizes an icon", () => {
  it("is told to be a container's or an icon's own, and its weight read", () => {
    const size = "{ width: 1rem; height: 1rem }";
    for (const fine of [
      `.orz-x :where(svg:not([class*="size-"])) ${size}`,
      `:is(.orz-x, .orz-y) :where(svg) ${size}`,
      `.orz-x > svg ${size}`,
      `svg.orz-x-icon ${size}`,
      `.orz-x--size-xs svg.orz-x-icon ${size}`,
      ".orz-x svg { opacity: 0.5 }",
      `.orz-x:has(> svg) ${size}`,
    ])
      expect(inContext(fine), fine).toEqual([undefined]);
    for (const [bad, why] of [
      [`.orz-x svg ${size}`, "a container's"],
      [`.orz-x svg:not([class*="size-"]) ${size}`, "a container's"],
      [`.orz-x .orz-y :where(svg) ${size}`, "a container's"],
      [`.orz-x > :where(svg) ${size}`, "an icon's own"],
      [`.orz-x-icon ${size}`, "an icon's own"],
    ])
      expect(inContext(bad as string), bad).toEqual([
        expect.stringContaining(why as string),
      ]);
  });

  it("weighs one class for any icon in a container, and more for an icon's own", () => {
    let read = 0;
    const found = [...LOOKS].flatMap(([file, css]) =>
      utilityRules(css, { layers: true }).flatMap((rule) => {
        if (/(^|[\s>(])svg(?![\w-])/.test(rule.selector)) read++;
        const why = wrong(rule);
        return why ? [`${file}: ${why}`] : [];
      }),
    );
    expect(read).toBeGreaterThan(0);
    expect(found).toEqual([]);
  });
});
