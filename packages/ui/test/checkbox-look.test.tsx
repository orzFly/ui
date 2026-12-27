import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckboxMark } from "../src/components/checkbox/mark.tsx";
import { Checkbox, SelectSlot } from "../src/components/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
import { Switch } from "../src/components/switch.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { cls, readPart } from "../src/names/index.ts";
import { drawn, partCascaded, putAway } from "./part-css.ts";

// What the checkbox, radio and switch looks draw, read from their CSS (part-css.ts) and held to
// the classes they were written in.

beforeEach(() => {
  // A popover, not a phone's sheet.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE || query === MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The colour of the line drawn inside a box's edge. */
const RIM = "--tw-inset-ring-color";

describe("Checkbox", () => {
  it.each([
    ["checked", true],
    ["partly checked", "indeterminate"],
  ] as const)("is a flat chip of the primary while %s", (_, checked) => {
    render(<Checkbox checked={checked} aria-label="Pick" />);
    const box = screen.getByRole("checkbox");
    for (const [classes, property] of [
      ["bg-primary", "background-color"],
      ["inset-ring-0", "--tw-inset-ring-shadow"],
      ["shadow-none", "--tw-shadow"],
      ["text-primary-foreground", "color"],
    ])
      for (const hover of [false, true])
        expect(partCascaded(box, property, { hover }), classes).toBe(
          drawn("checkbox", classes, property),
        );
  });

  it("draws the empty box as a pit in the field's fill, its rim darker under the pointer", () => {
    render(<Checkbox aria-label="Pick" />);
    const box = screen.getByRole("checkbox");
    for (const [classes, property] of [
      ["bg-field", "background-color"],
      ["inset-ring-control-edge", RIM],
      ["shadow-sunken", "--tw-shadow"],
    ])
      expect(partCascaded(box, property), classes).toBe(
        drawn("checkbox", classes, property),
      );
    expect(partCascaded(box, RIM, { hover: true })).toBe(
      drawn("checkbox", "inset-ring-foreground", RIM),
    );
  });

  // Checked, it has no rim to colour, so the chip itself says it.
  it("says invalid by its rim while empty, and by the chip while checked", () => {
    render(
      <>
        <Checkbox aria-label="Empty" aria-invalid />
        <Checkbox aria-label="Checked" aria-invalid checked />
      </>,
    );
    const empty = screen.getByRole("checkbox", { name: "Empty" });
    for (const hover of [false, true])
      expect(partCascaded(empty, RIM, { hover })).toBe(
        drawn("checkbox", "inset-ring-destructive-ink", RIM),
      );
    const checked = screen.getByRole("checkbox", { name: "Checked" });
    expect(partCascaded(checked, "background-color")).toBe(
      drawn("checkbox", "bg-primary", "background-color"),
    );
    expect(partCascaded(checked, "--orz-primary")).toBe(
      "var(--orz-destructive)",
    );
    expect(partCascaded(checked, "--orz-primary-foreground")).toBe(
      drawn("checkbox", "text-reversed", "color"),
    );
  });

  it.each([
    ["checked", true, "check"],
    ["partly checked", "indeterminate", "indeterminate"],
  ] as const)("shows one icon while %s", (_, checked, shown) => {
    const { container } = render(
      <Checkbox checked={checked} aria-label="Pick" />,
    );
    for (const icon of ["check", "indeterminate"]) {
      const el = container.querySelector(
        `[data-slot=checkbox-${icon}-icon]`,
      ) as Element;
      expect(el, icon).not.toBeNull();
      expect(putAway(el), icon).toBe(icon !== shown);
    }
  });
});

describe("SelectSlot", () => {
  it("stacks the icon and the box in its one cell", () => {
    const { container } = render(
      <SelectSlot icon={<svg />} aria-label="Pick" />,
    );
    const slot = container.querySelector("[data-slot=select-slot]");
    if (!slot) throw new Error("no slot");
    expect(partCascaded(slot, "display")).toBe(
      drawn("select-slot", "inline-grid", "display"),
    );
    for (const name of ["select-slot-icon", "select-slot-box"] as const) {
      const el = container.querySelector(`[data-slot=${name}]`);
      if (!el) throw new Error(`no ${name}`);
      expect(partCascaded(el, "grid-area"), name).toBe(
        drawn(name, "[grid-area:1/1]", "grid-area"),
      );
    }
  });
});

describe("CheckboxMark", () => {
  it("is a Checkbox's box that takes no pointer", () => {
    const { container } = render(<CheckboxMark state="checked" />);
    const mark = container.querySelector("[data-slot=checkbox-mark]");
    if (!mark) throw new Error("no mark");
    expect(readPart(mark, "checkbox-mark")).toEqual({});
    expect(partCascaded(mark, "pointer-events")).toBe("none");
    expect(partCascaded(mark, "background-color")).toBe(
      drawn("checkbox-mark", "bg-primary", "background-color"),
    );
  });

  it.each(["orz-filter-menu-row", "orz-dropdown-menu-checkbox-item"] as const)(
    "brings the empty box the rim the pointer would on a lit %s",
    (row) => {
      const { container } = render(
        <>
          <div className={cls(row)} data-highlighted="">
            <CheckboxMark state="unchecked" />
          </div>
          <div className={cls(row)} data-highlighted="">
            <CheckboxMark state="checked" />
          </div>
          <div className={cls(row)}>
            <CheckboxMark state="unchecked" />
          </div>
        </>,
      );
      const [lit, litChecked, unlit] = container.querySelectorAll(
        "[data-slot=checkbox-mark]",
      );
      if (!lit || !litChecked || !unlit) throw new Error("no marks");
      expect(partCascaded(lit, RIM)).toBe(
        drawn("checkbox-mark", "inset-ring-foreground", RIM),
      );
      expect(partCascaded(litChecked, "--tw-inset-ring-shadow")).toBe(
        drawn("checkbox-mark", "inset-ring-0", "--tw-inset-ring-shadow"),
      );
      expect(partCascaded(unlit, RIM)).toBe(
        drawn("checkbox-mark", "inset-ring-control-edge", RIM),
      );
    },
  );

  it("leads a DropdownMenuCheckboxItem and a FilterMenu row, which carry the rows' classes", async () => {
    const menu = render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Tags</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuCheckboxItem checked={false}>
            bug
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const item = await menu.findByRole("menuitemcheckbox", { name: "bug" });
    expect(readPart(item, "dropdown-menu-checkbox-item")).toEqual({});
    expect(item.querySelector("[data-slot=checkbox-mark]")).not.toBeNull();
    menu.unmount();
    render(
      <FilterMenu<{ id: string }>
        open
        onOpenChange={() => {}}
        query=""
        onQueryChange={() => {}}
        sections={[{ id: "all", rows: [{ id: "a" }] }]}
        renderRow={(row) => row.id}
        onSelect={() => {}}
        selection="multiple"
        selectedIds={[]}
        inputLabel="Filter"
        listLabel="Rows"
      >
        <button type="button">Pick</button>
      </FilterMenu>,
    );
    const option = screen.getByRole("option");
    expect(readPart(option, "filter-menu-row")).toEqual({});
    expect(option.querySelector("[data-slot=checkbox-mark]")).not.toBeNull();
  });
});

describe("RadioGroupItem", () => {
  it("fills the chosen option with the primary, its dot in the primary's foreground", () => {
    render(
      <RadioGroup value="a" aria-label="R">
        <RadioGroupItem value="a" aria-label="A" />
        <RadioGroupItem value="b" aria-label="B" />
      </RadioGroup>,
    );
    const chosen = screen.getByRole("radio", { name: "A" });
    const other = screen.getByRole("radio", { name: "B" });
    for (const [classes, property] of [
      ["bg-primary", "background-color"],
      ["inset-ring-0", "--tw-inset-ring-shadow"],
    ])
      expect(partCascaded(chosen, property), classes).toBe(
        drawn("radio-group-item", classes, property),
      );
    for (const [classes, property] of [
      ["bg-field", "background-color"],
      ["inset-ring-control-edge", RIM],
    ])
      expect(partCascaded(other, property), classes).toBe(
        drawn("radio-group-item", classes, property),
      );
    const dot = chosen.querySelector("[data-slot=radio-group-indicator]");
    if (!dot) throw new Error("no dot");
    expect(partCascaded(dot, "background-color")).toBe(
      drawn(
        "radio-group-indicator",
        "bg-primary-foreground",
        "background-color",
      ),
    );
    expect(other.querySelector("[data-slot=radio-group-indicator]")).toBeNull();
  });
});

describe("Switch", () => {
  it.each([
    [false, "1px"],
    [true, "calc(100% + 1px)"],
  ] as const)(
    "places the knob at the track's start while off, its end while on (on: %s)",
    (on, place) => {
      const { container } = render(<Switch checked={on} aria-label="S" />);
      const thumb = container.querySelector("[data-slot=switch-thumb]");
      if (!thumb) throw new Error("no thumb");
      expect(partCascaded(thumb, "translate")).toBe(place);
      expect(partCascaded(thumb, "pointer-events")).toBe("none");
    },
  );
});
