import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { buttonCascaded } from "./button-css.ts";
import { drawnBy } from "./drawn-by.ts";

const VARIANTS = [
  "default",
  "outline",
  "secondary",
  "ghost",
  "destructive",
  "link",
] as const;

const focused = (variant: (typeof VARIANTS)[number]) => {
  render(
    <Button variant={variant} data-focus-visible="">
      {variant}
    </Button>,
  );
  return screen.getByRole("button", { name: variant });
};

const FOCUSED = { focusVisible: true } as const;

// A masthead draws focus rings inside the control, where the primary key's
// face is the bar's words and the ring, taken from them, barely parts from
// it (UI-522).
describe("a focused button's ring", () => {
  it("stands outside the primary key, and only that key", () => {
    const outside = drawnBy(
      "focus-visible:outline-offset-2",
      "outline-offset",
      FOCUSED,
    );
    for (const variant of VARIANTS) {
      const offset = buttonCascaded(
        focused(variant),
        "outline-offset",
        FOCUSED,
      );
      if (variant === "default") {
        expect(offset, variant).toBe(outside);
      } else {
        expect(offset, variant).not.toBe(outside);
      }
    }
  });

  it("is set outside by a rule written after the ring's own, which it overrides", () => {
    const own = { ...FOCUSED, utilities: false } as const;
    const primary = focused("default");
    const outline = focused("outline");
    expect(buttonCascaded(primary, "outline-offset", own)).toBe("2px");
    expect(buttonCascaded(outline, "outline-offset", own)).toBe(
      "var(--orz-focus-offset)",
    );
    // The rest of the ring is the ring's own on both.
    for (const property of [
      "outline-style",
      "outline-width",
      "outline-color",
    ]) {
      const ring = drawnBy("focus-visible:focus-ring", property, FOCUSED);
      expect(buttonCascaded(primary, property, own), property).toBe(ring);
      expect(buttonCascaded(outline, property, own), property).toBe(ring);
    }
  });
});
