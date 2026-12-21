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

/**
 * What a field's trigger is drawn from: its classes, its size and its ▾'s classes. The part's
 * own class names which it is, a trigger or a button, and is left out.
 */
function look(trigger: Element | null) {
  return {
    className: trigger?.className
      .split(/\s+/)
      .filter((name) => !/^orz-select-(trigger|button)$/.test(name))
      .join(" "),
    size: trigger?.getAttribute("data-size"),
    icon: trigger
      ?.querySelector("[data-slot=select-icon]")
      ?.getAttribute("class"),
    value: trigger?.querySelector("[data-slot=select-value]") !== null,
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
      const expected = look(
        document.querySelector("[data-slot=select-trigger]"),
      );
      expect(expected.className).toContain("touch:h-field-touch");
      unmount();
      render(<SelectButton size={size}>Alice</SelectButton>);
      expect(look(screen.getByRole("button"))).toEqual(expected);
    });
  }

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
