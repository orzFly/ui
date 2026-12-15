import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { cascaded, rulesOf } from "./cascade.ts";
import { compiledCss } from "./compiled-selectors.ts";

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

// A masthead draws focus rings inside the control, where the primary key's
// face is the bar's words and the ring, taken from them, barely parts from
// it (UI-522).
describe("a focused button's ring", () => {
  it("stands outside the primary key, and only that key", () => {
    for (const variant of VARIANTS) {
      const classes = focused(variant).className.split(/\s+/);
      if (variant === "default") {
        expect(classes, variant).toContain("focus-visible:outline-offset-2");
      } else {
        expect(classes, variant).not.toContain(
          "focus-visible:outline-offset-2",
        );
      }
    }
  });

  it("is set outside by a rule written after the ring's own, which it overrides", async () => {
    const rules = rulesOf(
      await compiledCss([
        "focus-visible:focus-ring",
        "focus-visible:outline-offset-2",
      ]),
    );
    expect(cascaded(rules, focused("default"), "outline-offset")).toBe("2px");
    expect(cascaded(rules, focused("outline"), "outline-offset")).toBe(
      "var(--focus-offset)",
    );
  });
});
