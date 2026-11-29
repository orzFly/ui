import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Checkbox, SelectSlot } from "../src/components/checkbox.tsx";

// SelectSlot fades its box out with `opacity-0` until it is wanted. The box's
// own looks set its opacity too, under a variant: `disabled:opacity-50`, and
// raymond's `disabled:opacity-100`, which adds the style's attribute. Either
// outranks a bare `opacity-0` on the same element, which would draw a disabled
// box over the icon, half faded or whole, while it should be hidden. Two
// elements' opacities multiply instead, whichever rule wins on each.

const STATES = [
  { name: "idle", revealed: false, checked: false },
  { name: "revealed", revealed: true, checked: false },
  { name: "checked", revealed: false, checked: true },
  { name: "partly checked", revealed: false, checked: "indeterminate" },
] as const;

const CASES = [false, true].flatMap((disabled) =>
  STATES.map(({ name, revealed, checked }) => ({
    name: disabled ? `disabled, ${name}` : name,
    revealed,
    box: { "aria-label": "Select", checked, disabled },
  })),
);

describe("SelectSlot", () => {
  for (const { name, revealed, box: props } of CASES) {
    it(`fades the box from outside it, drawn as a Checkbox is (${name})`, () => {
      const { unmount } = render(
        <SelectSlot icon={<svg />} revealed={revealed} {...props} />,
      );
      const box = screen.getByRole("checkbox");
      const slot = box.closest("[data-slot=select-slot]");
      const fading: Element[] = [];
      for (let el = box.parentElement; el && el !== slot; el = el.parentElement)
        if (el.classList.contains("opacity-0")) fading.push(el);
      expect(fading).toHaveLength(1);
      const inSlot = box.className;
      unmount();
      render(<Checkbox {...props} />);
      expect(inSlot).toBe(screen.getByRole("checkbox").className);
    });
  }
});
