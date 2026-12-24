import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "../src/components/input.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

// A flush field leaves its frame and its inline padding to the row that holds it (a composer's
// To and Subject): it is words alone but in the states that need a mark.

const FRAME: [property: string, framed: string, flush: string][] = [
  ["--tw-inset-ring-shadow", "inset-ring", "inset-ring-0"],
  ["background-color", "bg-field", "bg-transparent"],
  ["padding-left", "px-2.5", "px-0"],
  ["padding-right", "px-2.5", "px-0"],
  ["--tw-shadow", "shadow-sunken", "shadow-none"],
];

describe("Input flush", () => {
  it("draws no rim, no fill and no inline padding", () => {
    render(
      <>
        <Input aria-label="Framed" />
        <Input aria-label="Flush" flush />
      </>,
    );
    const framed = screen.getByRole("textbox", { name: "Framed" });
    const flush = screen.getByRole("textbox", { name: "Flush" });
    expect(readPart(flush, "input")).not.toBeNull();
    expect(framed.hasAttribute("data-flush")).toBe(false);
    expect(flush.hasAttribute("data-flush")).toBe(true);
    for (const [property, own, none] of FRAME) {
      expect(partCascaded(framed, property), property).toBe(
        drawn("input", own, property),
      );
      expect(partCascaded(flush, property), property).toBe(
        drawn("input", none, property),
      );
    }
  });

  it("rings its words off them, and marks them invalid by the ground behind them", () => {
    render(<Input aria-label="Flush" flush aria-invalid />);
    const field = screen.getByRole("textbox");
    // No rim to lie on, nor to colour: one would run through the first letter.
    expect(partCascaded(field, "outline-offset", { focusVisible: true })).toBe(
      drawn("input", "outline-offset-(--orz-focus-offset)", "outline-offset"),
    );
    expect(partCascaded(field, "--tw-inset-ring-shadow")).toBe(
      drawn("input", "inset-ring-0", "--tw-inset-ring-shadow"),
    );
    expect(partCascaded(field, "background-color")).toBe(
      drawn("input", "bg-(--orz-field-flag)", "background-color"),
    );
  });

  it("stays words alone while disabled", () => {
    render(<Input aria-label="Flush" flush disabled />);
    const field = screen.getByRole("textbox");
    expect(partCascaded(field, "background-color")).toBe(
      drawn("input", "bg-transparent", "background-color"),
    );
    expect(partCascaded(field, "color")).toBe(
      drawn("input", "text-muted-foreground", "color"),
    );
  });
});
