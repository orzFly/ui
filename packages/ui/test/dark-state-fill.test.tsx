import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Checkbox } from "../src/components/checkbox.tsx";
import { Input } from "../src/components/input.tsx";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
import { rulesOf } from "./cascade.ts";
import { compiledParts } from "./compiled-selectors.ts";
import { partDeclaration } from "./part-css.ts";

// A `dark:` class weighs one class more than the same class without it, so a resting fill written
// under dark: outranks a state's: a checked box would keep its resting fill on dark, and its mark
// would sink into it. A part whose states fill it says what differs on dark as a value, which its
// states read, or restates each state's fill under dark: too. The dark scheme's container query
// never holds in the cascade part-css.ts reads, so the dark rules are read from the compiled look.

// Compiled as the file loads: every look at once takes longer than a test is given.
const LOOKS = compiledParts();

/** The selectors under which `look` sets `part`'s own fill on dark alone. */
const darkFills = (look: string, part: string) =>
  rulesOf(LOOKS.get(`${look}.css`) ?? "")
    .filter(
      ({ conditions, declarations }) =>
        conditions.some((each) => each.includes("--orz-scheme: dark")) &&
        "background-color" in declarations,
    )
    .map(({ selector }) => selector)
    .filter((selector) => new RegExp(`\\.${part}(?![\\w-])`).test(selector));

const CONTROLS = [
  {
    name: "Checkbox",
    look: "checkbox",
    part: "orz-checkbox",
    state: /\[data-state="?checked"?\]/,
    element: () => render(<Checkbox checked />).getByRole("checkbox"),
  },
  {
    name: "RadioGroupItem",
    look: "radio-group",
    part: "orz-radio-group-item",
    state: /\[data-state="?checked"?\]/,
    element: () =>
      render(
        <RadioGroup value="a">
          <RadioGroupItem value="a" />
        </RadioGroup>,
      ).getByRole("radio"),
  },
  {
    name: "Input",
    look: "input",
    part: "orz-input",
    state: /:disabled/,
    element: () => render(<Input disabled />).getByRole("textbox"),
  },
];

describe("a state's fill in dark mode", () => {
  for (const { name, look, part, state, element } of CONTROLS) {
    it(`draws ${name} over its resting one, which nothing writes under dark:`, () => {
      expect(partDeclaration(element(), "background-color")?.selector).toMatch(
        state,
      );
      expect(darkFills(look, part)).toEqual([]);
    });
  }
});
