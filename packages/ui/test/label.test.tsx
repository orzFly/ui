import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Label } from "../src/components/label.tsx";
import { drawn, partCascaded } from "./part-css.ts";

describe("Label", () => {
  it("sets its words on a line as tall as they are", () => {
    render(<Label>Email notifications</Label>);
    expect(
      partCascaded(screen.getByText("Email notifications"), "line-height"),
    ).toBe("1");
  });

  // A caller's text size brings the line its scale gives it: the label's own tight line holds
  // no --tw-leading for it to read, as tailwind-merge dropped leading-none for it before.
  it("takes the line a caller's own text size brings", () => {
    render(<Label className="text-ui-sm">Base theme</Label>);
    const label = screen.getByText("Base theme");
    expect(partCascaded(label, "--tw-leading")).toBeUndefined();
    expect(partCascaded(label, "line-height")).toBe(
      drawn("label", "text-ui-sm", "line-height"),
    );
  });
});
