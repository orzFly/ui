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
    expect(
      screen.getByText("Email").closest("[data-disabled=true]"),
    ).not.toBeNull();
  });

  it("greys the label of a control disabled on its own", () => {
    render(
      <Field purpose="setting" label="Push to phone">
        <Switch disabled />
      </Field>,
    );
    expect(
      screen.getByText("Push to phone").closest("[data-disabled=true]"),
    ).not.toBeNull();
  });

  it("names its (i) after the label", () => {
    render(
      <>
        <Field purpose="setting" label="Format on save" info="Tidies it.">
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
      <Field purpose="setting" label="Wrap long lines">
        <Switch />
      </Field>,
    );
    const field = container.querySelector("[data-slot=field]");
    expect(field?.getAttribute("data-purpose")).toBe("setting");
    expect(field?.lastElementChild?.getAttribute("role")).toBe("switch");
  });
});
