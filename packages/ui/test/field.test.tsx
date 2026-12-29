import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Field } from "../src/components/field.tsx";
import { Input } from "../src/components/input.tsx";
import { NumberInput } from "../src/components/number-input.tsx";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { Switch } from "../src/components/switch.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partPx, px } from "./part-css.ts";

const described = (el: HTMLElement) =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent);

describe("Field", () => {
  it("names its control by the label, which points at it", () => {
    render(
      <Field label="Email">
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input.id).not.toBe("");
    expect(screen.getByText("Email").getAttribute("for")).toBe(input.id);
  });

  it("keeps the id the control or the field was given", () => {
    const { rerender } = render(
      <Field label="Email">
        <Input id="own" />
      </Field>,
    );
    expect(screen.getByText("Email").getAttribute("for")).toBe("own");
    rerender(
      <Field label="Email" id="given">
        <Input />
      </Field>,
    );
    expect(screen.getByRole("textbox").id).toBe("given");
    expect(screen.getByText("Email").getAttribute("for")).toBe("given");
  });

  // Three demos wired it three ways: the error alone, the error in place of
  // the hint, and a unit read with the field.
  it("reads the error, the description and the control's own, in that order", () => {
    render(
      <>
        <Field
          label="Font size"
          description="Between 11 and 20."
          error="Enter a size of at least 11."
        >
          <NumberInput aria-describedby="unit" defaultValue={9} />
        </Field>
        <span id="unit">px</span>
      </>,
    );
    const input = screen.getByRole("spinbutton", { name: "Font size" });
    expect(described(input)).toEqual([
      "Enter a size of at least 11.",
      "Between 11 and 20.",
      "px",
    ]);
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("marks the control invalid only while there is an error", () => {
    render(
      <Field label="Email" description="Like name@example.com.">
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(described(input)).toEqual(["Like name@example.com."]);
  });

  it("names a group, which a label cannot point at", () => {
    render(
      <Field label="Strategy">
        <RadioGroup defaultValue="canary">
          <RadioGroupItem value="canary" aria-label="Canary" />
          <RadioGroupItem value="rolling" aria-label="Rolling" />
        </RadioGroup>
      </Field>,
    );
    expect(screen.getByRole("radiogroup", { name: "Strategy" })).toBeTruthy();
  });

  it("hands a Select's wiring to its trigger", () => {
    render(
      <Field label="Time zone" error="Pick a time zone.">
        <Select>
          <SelectTrigger>
            <SelectValue placeholder="None" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="utc">UTC</SelectItem>
          </SelectContent>
        </Select>
      </Field>,
    );
    const trigger = screen.getByRole("combobox", { name: "Time zone" });
    expect(screen.getByText("Time zone").getAttribute("for")).toBe(trigger.id);
    expect(described(trigger)).toEqual(["Pick a time zone."]);
    expect(trigger.getAttribute("aria-invalid")).toBe("true");
  });

  it("leaves a control the name it was given", () => {
    render(
      <Field label="Colour">
        <Input aria-label="Colour of production" />
      </Field>,
    );
    expect(
      screen.getByRole("textbox", { name: "Colour of production" }),
    ).toBeTruthy();
  });

  it("hands a function the props to spread on the control", () => {
    render(
      <Field label="Traffic" description="Of every request.">
        {(control) => (
          <div>
            <input type="range" aria-label="Traffic share" />
            <NumberInput {...control} />
          </div>
        )}
      </Field>,
    );
    const input = screen.getByRole("spinbutton", { name: "Traffic" });
    expect(described(input)).toEqual(["Of every request."]);
    expect(screen.getByText("Traffic").getAttribute("for")).toBe(input.id);
  });

  it("disables the control and greys the label", () => {
    render(
      <Field label="Email" disabled>
        <Input />
      </Field>,
    );
    expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
    const label = screen.getByText("Email");
    expect(label.closest("[data-disabled=true]")).not.toBeNull();
    expect(partCascaded(label, "opacity")).toBe(
      drawn("label", "opacity-50", "opacity"),
    );
  });

  it("greys the label of a control disabled on its own", () => {
    render(
      <Field variant="setting" label="Push to phone">
        <Switch disabled />
      </Field>,
    );
    const label = screen.getByText("Push to phone");
    expect(label.closest("[data-disabled=true]")).not.toBeNull();
    expect(partCascaded(label, "opacity")).toBe(
      drawn("label", "opacity-50", "opacity"),
    );
  });

  it("names its (i) after the label", () => {
    render(
      <>
        <Field variant="setting" label="Format on save" info="Tidies it.">
          <Switch />
        </Field>
        <Field label="GitHub token" info="From your settings there.">
          <Input />
        </Field>
      </>,
    );
    expect(
      screen.getByRole("button", { name: "About format on save" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "About GitHub token" }),
    ).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Format on save" })).toBeTruthy();
  });

  it("lays a setting out in a row, the control last", () => {
    const { container } = render(
      <Field variant="setting" label="Wrap long lines">
        <Switch />
      </Field>,
    );
    const field = container.querySelector("[data-slot=field]");
    if (!field) throw new Error("no field");
    expect(readPart(field, "field")).toEqual({ variant: "setting" });
    expect(field.hasAttribute("data-variant")).toBe(false);
    expect(partCascaded(field, "display")).toBe(
      drawn("field", "flex", "display"),
    );
    expect(field.lastElementChild?.getAttribute("role")).toBe("switch");
    // A touch row's height on touch, whatever the height of the control in it.
    expect(partCascaded(field, "min-height")).toBeUndefined();
    expect(partPx(field, "min-height", { touch: true })).toBe(
      px(drawn("field", "touch:min-h-touch", "min-height", { touch: true })),
    );
  });

  it("stacks a form's field, and sets a setting's lines under its label", () => {
    const { container } = render(
      <>
        <Field label="Email" description="Like name@example.com.">
          <Input />
        </Field>
        <Field
          variant="setting"
          label="Font size"
          description="Between 11 and 20."
          error="Enter a size of at least 11."
        >
          <NumberInput defaultValue={9} />
        </Field>
      </>,
    );
    const [form, setting] = container.querySelectorAll("[data-slot=field]");
    if (!form || !setting) throw new Error("no fields");
    expect(readPart(form, "field")).toEqual({ variant: "form" });
    expect(partCascaded(form, "display")).toBe(
      drawn("field", "grid", "display"),
    );
    expect(partCascaded(form, "min-height", { touch: true })).toBeUndefined();
    const body = setting.querySelector("[data-slot=field-body]");
    if (!body) throw new Error("no body");
    const head = body.firstElementChild;
    if (!head) throw new Error("no head");
    expect(head.getAttribute("data-slot")).toBe("field-head");
    // The lines are a column as wide as the body, which narrows for all of them.
    expect(partCascaded(body, "display")).toBe(
      drawn("field-body", "flex", "display"),
    );
    expect(partCascaded(body, "flex-direction")).toBe("column");
    expect(partCascaded(body, "min-width")).toBe(
      drawn("field-body", "min-w-0", "min-width"),
    );
    const hint = screen.getByText("Between 11 and 20.");
    const error = screen.getByText("Enter a size of at least 11.");
    expect(partCascaded(hint, "color")).toBe(
      drawn("field-description", "text-muted-foreground", "color"),
    );
    expect(partCascaded(error, "color")).toBe(
      drawn("field-error", "text-destructive-ink", "color"),
    );
    for (const line of [hint, error])
      expect(partCascaded(line, "font-size")).toBe(
        drawn("field-description", "text-ui-sm", "font-size"),
      );
  });
});
