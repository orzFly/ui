import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Checkbox, SelectSlot } from "../src/components/checkbox.tsx";
import { partCascaded, partDeclaration } from "./part-css.ts";

// SelectSlot fades its box out until it is wanted. The box's own look sets its opacity too,
// under a pseudo-class: a disabled box's `disabled:opacity-50`, which outranks a bare fade on the
// same element and would draw a disabled box over the icon, half faded, while it should be
// hidden. Two elements' opacities multiply instead, whichever rule wins on each. What draws
// them is read from the parts' CSS (part-css.ts).

const STATES = [
  { name: "idle", revealed: false, checked: false, shown: false },
  { name: "revealed", revealed: true, checked: false, shown: true },
  { name: "checked", revealed: false, checked: true, shown: true },
  {
    name: "partly checked",
    revealed: false,
    checked: "indeterminate",
    shown: true,
  },
] as const;

const CASES = [false, true].flatMap((disabled) =>
  STATES.map(({ name, revealed, checked, shown }) => ({
    name: disabled ? `disabled, ${name}` : name,
    revealed,
    shown,
    box: { "aria-label": "Select", checked, disabled },
  })),
);

describe("SelectSlot", () => {
  for (const { name, revealed, shown, box: props } of CASES) {
    it(`fades the box from outside it, drawn as a Checkbox is (${name})`, () => {
      const { unmount } = render(
        <SelectSlot icon={<svg />} revealed={revealed} {...props} />,
      );
      const box = screen.getByRole("checkbox");
      const slot = box.closest("[data-slot=select-slot]");
      const fading: Element[] = [];
      for (let el = box.parentElement; el && el !== slot; el = el.parentElement)
        if (partDeclaration(el, "opacity") !== undefined) fading.push(el);
      expect(fading).toHaveLength(1);
      expect(partCascaded(fading[0] as Element, "opacity")).toBe(
        shown ? "1" : "0",
      );
      const inSlot = box.className;
      const own = partCascaded(box, "opacity");
      unmount();
      render(<Checkbox {...props} />);
      const alone = screen.getByRole("checkbox");
      expect(inSlot).toBe(alone.className);
      expect(own).toBe(partCascaded(alone, "opacity"));
    });
  }
});
