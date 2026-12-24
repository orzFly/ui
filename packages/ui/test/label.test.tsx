import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Checkbox } from "../src/components/checkbox.tsx";
import { Field } from "../src/components/field.tsx";
import { Input } from "../src/components/input.tsx";
import { Label } from "../src/components/label.tsx";
import { drawn, partCascaded } from "./part-css.ts";

const weight = (text: string) =>
  partCascaded(screen.getByText(text), "font-weight");

describe("Label", () => {
  // A caller's text size brings the line its scale gives it: the label's own holds no --tw-leading
  // for it to read.
  it("takes the line its text size brings, its own or a caller's", () => {
    render(
      <>
        <Label>Email notifications</Label>
        <Label className="text-ui-sm">Base theme</Label>
      </>,
    );
    for (const [text, size] of [
      ["Email notifications", "text-ui"],
      ["Base theme", "text-ui-sm"],
    ] as const) {
      const label = screen.getByText(text);
      expect(partCascaded(label, "--tw-leading"), text).toBeUndefined();
      expect(partCascaded(label, "line-height"), text).toBe(
        drawn("label", size, "line-height"),
      );
    }
  });

  it("is a name on its own, one of the choices after its box, a small heading at a field's head", () => {
    render(
      <Field label="Email">
        {(control) => (
          <div>
            <Input {...control} />
            <Checkbox id="copy" />
            <Label htmlFor="copy">Send a copy</Label>
          </div>
        )}
      </Field>,
    );
    render(<Label>On its own</Label>);
    expect(weight("On its own")).toBe(
      drawn("label", "font-medium", "font-weight"),
    );
    expect(weight("Send a copy")).toBe(
      drawn("label", "font-normal", "font-weight"),
    );
    const head = screen.getByText("Email");
    expect(weight("Email")).toBe(
      drawn("label", "font-semibold", "font-weight"),
    );
    expect(partCascaded(head, "font-size")).toBe(
      drawn("label", "text-ui-sm", "font-size"),
    );
    // The head's alone: a choice inside the control keeps its size.
    expect(partCascaded(screen.getByText("Send a copy"), "font-size")).toBe(
      drawn("label", "text-ui", "font-size"),
    );
  });
});
