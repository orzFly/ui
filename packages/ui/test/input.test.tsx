import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "../src/components/input.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

// A flush field leaves its frame and its inline padding to the row that holds it (a composer's
// To and Subject). It weighs as the field's own class, as the class list it replaced did, so
// the field's states, which weigh more, still draw on it.

const FRAME: [property: string, framed: string, flush: string][] = [
  ["border-width", "border", "border-0"],
  ["background-color", "bg-field", "bg-transparent"],
  ["padding-left", "px-2.5", "px-0"],
  ["padding-right", "px-2.5", "px-0"],
  ["--tw-shadow", "shadow-sunken", "shadow-none"],
];

describe("Input flush", () => {
  it("draws no frame and no inline padding", () => {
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

  it("still takes the disabled fill and the invalid ring", () => {
    render(<Input aria-label="Flush" flush disabled aria-invalid />);
    const field = screen.getByRole("textbox");
    expect(partCascaded(field, "background-color")).toBe(
      drawn("input", "disabled:bg-input/10", "background-color", {
        tag: "input",
        attributes: { disabled: "" },
      }),
    );
    expect(partCascaded(field, "--tw-ring-shadow")).toBe(
      drawn("input", "ring-1", "--tw-ring-shadow"),
    );
  });
});
