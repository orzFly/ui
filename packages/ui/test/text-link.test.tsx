import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { TextLink } from "../src/components/text-link.tsx";
import { partCascaded } from "./part-css.ts";

// scripts/contrast.ts holds the ink to the ground; that the look draws the one on the other is here.
it("steps its ink as the ground comes up round it, and as it goes in", () => {
  render(<TextLink href="#">rules</TextLink>);
  const link = screen.getByRole("link");
  const read = (property: string, looks = {}) =>
    partCascaded(link, property, looks);
  expect(read("color")).toBe("var(--orz-primary-ink)");
  expect(read("background-color")).toBeUndefined();
  for (const [looks, ground] of [
    [{ hover: true }, "var(--orz-color-tone-2)"],
    [{ hover: true, active: true }, "var(--orz-color-pressed)"],
    [{ touch: true, active: true }, "var(--orz-color-pressed)"],
  ] as const) {
    expect(read("background-color", looks)).toBe(ground);
    expect(read("color", looks)).toBe("var(--orz-primary-ink-raised)");
  }
});
