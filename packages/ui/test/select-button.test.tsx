import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import {
  Select,
  SelectButton,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { readPart } from "../src/names/index.ts";
import { drawnIconSize } from "./icon-size.ts";
import { partCascaded } from "./part-css.ts";

/** What a field's trigger draws, at rest, and on touch, and invalid. */
const DRAWN = [
  "position",
  "width",
  "height",
  "padding-top",
  "padding-right",
  "padding-left",
  "border-radius",
  "--tw-inset-ring-color",
  "background-color",
  "--tw-shadow",
  "color",
  "font-size",
  "contain",
] as const;

/**
 * What a field's trigger is drawn from: its size, what its look and its caller's classes draw
 * it with under either pointer, and its ▾'s and value's. Which part it is, a trigger or a
 * button, is left out.
 */
function look(trigger: Element | null) {
  if (trigger === null) throw new Error("no trigger");
  const state =
    readPart(trigger, "select-trigger") ?? readPart(trigger, "select-button");
  const icon = trigger.querySelector("[data-slot=select-icon]");
  const value = trigger.querySelector("[data-slot=select-value]");
  return {
    size: state?.size,
    drawn: DRAWN.map((property) => [
      property,
      partCascaded(trigger, property),
      partCascaded(trigger, property, { touch: true }),
    ]),
    icon: icon && [
      icon.getAttribute("class"),
      partCascaded(icon, "color"),
      partCascaded(icon, "width"),
    ],
    value: value && [
      partCascaded(value, "display"),
      partCascaded(value, "overflow"),
    ],
  };
}

describe("SelectButton", () => {
  for (const size of ["default", "sm"] as const) {
    it(`is drawn as a SelectTrigger is, with its ▾ (${size})`, () => {
      const { unmount } = render(
        <Select defaultValue="a">
          <SelectTrigger size={size}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a">Alice</SelectItem>
          </SelectContent>
        </Select>,
      );
      const trigger = document.querySelector("[data-slot=select-trigger]");
      const expected = look(trigger);
      expect(expected.size).toBe(size);
      // A field's height on touch.
      expect(
        partCascaded(trigger as Element, "height", { touch: true }),
      ).toMatch(/^var\(--orz-spacing-field-touch\b/);
      unmount();
      render(<SelectButton size={size}>Alice</SelectButton>);
      expect(look(screen.getByRole("button"))).toEqual(expected);
    });
  }

  // From its look and its base alone: no container round a trigger sizes svgs with a utility
  // any more, so the ▾ holds no size class of its own.
  it("draws its ▾ at 14px, as a SelectTrigger does", () => {
    /** The size its ▾ draws at, which holds no size class of its own. */
    const chevron = (trigger: Element | null) => {
      const icon = trigger?.querySelector("[data-slot=select-icon]");
      if (!icon) throw new Error("no ▾");
      expect(icon.getAttribute("class")).not.toMatch(/(^|\s)size-/);
      return drawnIconSize(icon);
    };
    const { unmount } = render(
      <Select defaultValue="a">
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Alice</SelectItem>
        </SelectContent>
      </Select>,
    );
    expect(chevron(document.querySelector("[data-slot=select-trigger]"))).toBe(
      "size-3.5",
    );
    unmount();
    render(<SelectButton>Alice</SelectButton>);
    expect(chevron(screen.getByRole("button"))).toBe("size-3.5");
  });

  it("shows its placeholder, muted, while it holds no value", () => {
    const { rerender } = render(
      <SelectButton placeholder="Pick a task">{null}</SelectButton>,
    );
    const button = screen.getByRole("button");
    expect(button.hasAttribute("data-placeholder")).toBe(true);
    expect(button.textContent).toBe("Pick a task");
    rerender(<SelectButton placeholder="Pick a task">T-12</SelectButton>);
    expect(button.hasAttribute("data-placeholder")).toBe(false);
    expect(button.textContent).toBe("T-12");
  });

  it("opens a FilterMenu, as its trigger, named by the field's label", () => {
    render(
      <>
        <span id="assignee-label">Assignee</span>
        <FilterMenu
          query=""
          onQueryChange={() => {}}
          sections={[{ id: "all", rows: [{ id: "alice" }] }]}
          renderRow={(row) => row.id}
          onSelect={() => {}}
          listLabel="People"
        >
          <SelectButton aria-labelledby="assignee-label">Alice</SelectButton>
        </FilterMenu>
      </>,
    );
    const button = screen.getByRole("button", { name: "Assignee" });
    expect(button.getAttribute("type")).toBe("button");
    expect(button.dataset.slot).toBe("select-button");
    expect(
      button
        .querySelector("[data-slot=select-icon]")
        ?.getAttribute("aria-hidden"),
    ).toBe("true");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("listbox", { name: "People" })).toBeTruthy();
  });
});
