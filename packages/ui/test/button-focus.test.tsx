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

describe("a focused button's ring", () => {
  it("is the library's own on every variant, outside the button", () => {
    const own = { ...FOCUSED, utilities: false } as const;
    for (const variant of VARIANTS) {
      const button = focused(variant);
      expect(buttonCascaded(button, "outline-offset", own), variant).toBe(
        "var(--orz-focus-offset)",
      );
      for (const property of [
        "outline-style",
        "outline-width",
        "outline-color",
      ])
        expect(
          buttonCascaded(button, property, own),
          `${variant} ${property}`,
        ).toBe(drawnBy("focus-visible:focus-ring", property, FOCUSED));
    }
  });
});
