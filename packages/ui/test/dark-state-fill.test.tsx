import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Checkbox } from "../src/components/checkbox.tsx";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
import { partDeclaration } from "./part-css.ts";

// A resting fill under dark: (`dark:bg-input/15`, as these once had) and
// `data-[state=checked]:bg-…` are equally specific, and Tailwind sorts the
// dark: rule after the data-* one, so in dark mode a checked control would
// keep its resting fill and its mark would sink into it. Where a control
// has such a fill, each state's fill is restated under dark: to win back.
// The dark scheme's container query never holds in the cascade part-css.ts
// reads, so the dark rules are read from the look as written.

/** The classes of each `@apply` in `css/<look>.css` whose rule names `part`'s class. */
function applied(look: string, part: string): string[] {
  const css = readFileSync(
    join(import.meta.dirname, `../src/css/${look}.css`),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");
  const named = new RegExp(`\\.${part}(?![\\w-])`);
  return [...css.matchAll(/([^{}]+)\{\s*@apply ([^;]+);/g)]
    .filter(([, selector = ""]) => named.test(selector))
    .flatMap(([, , list = ""]) => list.split(/\s+/).filter(Boolean));
}

const CONTROLS = [
  {
    name: "Checkbox",
    look: "checkbox",
    part: "orz-checkbox",
    element: () => render(<Checkbox checked />).getByRole("checkbox"),
  },
  {
    name: "RadioGroupItem",
    look: "radio-group",
    part: "orz-radio-group-item",
    element: () =>
      render(
        <RadioGroup value="a">
          <RadioGroupItem value="a" />
        </RadioGroup>,
      ).getByRole("radio"),
  },
];

const STATE_FILL = /^(data-\[state=[\w-]+\]):bg-/;

describe("a state's fill in dark mode", () => {
  for (const { name, look, part, element } of CONTROLS) {
    it(`${name} restates each state's fill under dark:`, () => {
      // Checked, the state's fill draws it, not the resting one.
      expect(partDeclaration(element(), "background-color")?.selector).toMatch(
        /\[data-state="?checked"?\]/,
      );
      const classes = applied(look, part);
      const darkRest = classes.some((c) => /^dark:bg-/.test(c));
      const states = classes.flatMap((c) => STATE_FILL.exec(c)?.[1] ?? []);
      expect(states.length).toBeGreaterThan(0);
      for (const state of darkRest ? states : []) {
        expect(
          classes.some((c) => c.startsWith(`dark:${state}:bg-`)),
          `dark:${state}:bg-…`,
        ).toBe(true);
      }
    });
  }
});
