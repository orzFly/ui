import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useState } from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import {
  FilterMenu,
  type FilterMenuSection,
} from "../src/components/filter-menu.tsx";
import { matchText } from "../src/components/matched-text.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { partCascaded } from "./part-css.ts";

/** What a pick under single selection carries. */
const PICKED = expect.objectContaining({ selected: true });

interface Row {
  id: string;
  label: string;
  disabled?: boolean;
}

const ROWS: Row[] = [
  { id: "apple", label: "Apple" },
  { id: "pear", label: "Pear" },
  { id: "plum", label: "Plum" },
];
const VARIETIES: Record<string, Row[]> = {
  apple: [
    { id: "apple:gala", label: "Gala" },
    { id: "apple:fuji", label: "Fuji" },
    { id: "apple:crab", label: "Crab", disabled: true },
  ],
  plum: [{ id: "plum:damson", label: "Damson" }],
};

function Harness({
  selectedId = "pear",
  selectedSubmenuId,
  onSelect = () => {},
  multiple = false,
  initiallyPicked = [],
  rowLink,
}: {
  selectedId?: string;
  selectedSubmenuId?: string;
  onSelect?: (row: Row) => void;
  multiple?: boolean;
  initiallyPicked?: string[];
  rowLink?: (row: Row) => string | undefined;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(initiallyPicked);
  const sections = useMemo<FilterMenuSection<Row>[]>(
    () => [
      {
        id: "fruit",
        rows: ROWS.filter((row) => matchText(row.label, query)),
      },
    ],
    [query],
  );
  const common = {
    query,
    onQueryChange: setQuery,
    sections,
    getSubmenu: (row: Row) => VARIETIES[row.id],
    submenus: "inline" as const,
    renderRow: (row: Row) => row.label,
    rowLink,
    inputLabel: "Filter fruit",
    listLabel: "Fruit",
    children: <button type="button">Pick</button>,
  };
  return multiple ? (
    <FilterMenu
      {...common}
      selection="multiple"
      selectedIds={picked}
      onSelect={(row, event) => {
        onSelect(row);
        setPicked((now) =>
          event.selected ? [...now, row.id] : now.filter((id) => id !== row.id),
        );
      }}
    />
  ) : (
    <FilterMenu
      {...common}
      selectedId={selectedId}
      selectedSubmenuId={selectedSubmenuId}
      onSelect={onSelect}
    />
  );
}

function open() {
  fireEvent.click(screen.getByRole("button", { name: "Pick" }));
  return screen.getByRole("combobox", { name: "Filter fruit" });
}

const option = (name: string) => screen.getByRole("treeitem", { name });

/** Every row of the list, in order. */
const rows = () =>
  screen.getAllByRole("treeitem").map((el) => el.textContent ?? "");

function highlighted() {
  const id = screen.getByRole("combobox").getAttribute("aria-activedescendant");
  return id ? document.getElementById(id)?.textContent : undefined;
}

function key(el: HTMLElement, k: string) {
  fireEvent.keyDown(el, { key: k });
}

/** A row's ▾, the split row's other half. */
const chevron = (name: string) =>
  option(name).querySelector(
    '[data-slot="filter-menu-submenu-trigger"]',
  ) as HTMLElement;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('FilterMenu, submenus="inline"', () => {
  it("puts a row's group under it, closed until its ▾ opens it, with no popup", () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    open();
    expect(rows()).toEqual(["Apple", "Pear", "Plum"]);
    // Queried by its state, which Testing Library refuses on a role that
    // does not support it, as a browser drops it from an option.
    screen.getByRole("treeitem", { name: "Apple", expanded: false });
    expect(option("Apple").hasAttribute("aria-haspopup")).toBe(false);
    expect(option("Pear").hasAttribute("aria-expanded")).toBe(false);

    fireEvent.click(chevron("Apple"));
    expect(rows()).toEqual(["Apple", "Gala", "Fuji", "Crab", "Pear", "Plum"]);
    screen.getByRole("treeitem", { name: "Apple", expanded: true });
    expect(screen.getAllByRole("tree")).toHaveLength(1);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(chevron("Apple"));
    expect(rows()).toEqual(["Apple", "Pear", "Plum"]);
    screen.getByRole("treeitem", { name: "Apple", expanded: false });
  });

  it("is a tree the box opens, a group's rows a level under their row", () => {
    render(<Harness selectedId="apple" selectedSubmenuId="apple:gala" />);
    const box = open();
    expect(box.getAttribute("aria-haspopup")).toBe("tree");
    expect(box.getAttribute("aria-controls")).toBe(
      screen.getByRole("tree", { name: "Fruit" }).id,
    );
    expect(option("Apple").getAttribute("aria-level")).toBe("1");
    expect(option("Gala").getAttribute("aria-level")).toBe("2");
    expect(option("Pear").getAttribute("aria-level")).toBe("1");
  });

  it("opens no group for a highlight, by pointer or keys", () => {
    render(<Harness />);
    const box = open();
    fireEvent.pointerMove(option("Apple"));
    expect(highlighted()).toBe("Apple");
    key(box, "ArrowDown");
    key(box, "ArrowUp");
    expect(highlighted()).toBe("Apple");
    expect(rows()).toEqual(["Apple", "Pear", "Plum"]);
  });

  it("opens the group holding the committed row with the menu, the highlight and the check on that row", () => {
    render(<Harness selectedId="apple" selectedSubmenuId="apple:fuji" />);
    open();
    expect(rows()).toEqual(["Apple", "Gala", "Fuji", "Crab", "Pear", "Plum"]);
    expect(highlighted()).toBe("Fuji");
    expect(option("Fuji").hasAttribute("data-selected")).toBe(true);
    expect(option("Apple").hasAttribute("data-selected")).toBe(false);
    expect(option("Apple").querySelector(".lucide-check")).toBeNull();

    // Closed, the row checks itself again and takes the highlight.
    fireEvent.click(chevron("Apple"));
    expect(highlighted()).toBe("Apple");
    expect(option("Apple").hasAttribute("data-selected")).toBe(true);
    expect(option("Apple").querySelector(".lucide-check")).not.toBeNull();
  });

  it("opens with only the committed row's group, whatever was open before", () => {
    render(<Harness selectedId="apple" selectedSubmenuId="apple:gala" />);
    const box = open();
    fireEvent.click(chevron("Plum"));
    fireEvent.click(chevron("Apple"));
    expect(rows()).toEqual(["Apple", "Pear", "Plum", "Damson"]);
    key(box, "Escape");
    open();
    expect(rows()).toEqual(["Apple", "Gala", "Fuji", "Crab", "Pear", "Plum"]);
  });

  it("opens and closes with → at the end of the query, the highlight staying on the row", () => {
    render(<Harness />);
    const box = open();
    key(box, "ArrowUp");
    expect(highlighted()).toBe("Apple");
    key(box, "ArrowRight");
    expect(rows()).toContain("Gala");
    expect(highlighted()).toBe("Apple");
    key(box, "ArrowRight");
    expect(rows()).not.toContain("Gala");
    expect(highlighted()).toBe("Apple");

    // Inside the query, → moves the caret.
    fireEvent.change(box, { target: { value: "ap" } });
    (box as HTMLInputElement).setSelectionRange(1, 1);
    key(box, "ArrowRight");
    expect(rows()).toEqual(["Apple"]);
  });

  it("walks a group's rows with the arrows, past a disabled one", () => {
    render(<Harness />);
    const box = open();
    key(box, "ArrowUp");
    key(box, "ArrowRight");
    key(box, "ArrowDown");
    expect(highlighted()).toBe("Gala");
    key(box, "ArrowDown");
    expect(highlighted()).toBe("Fuji");
    key(box, "ArrowDown");
    expect(highlighted()).toBe("Pear");
    key(box, "ArrowRight");
    expect(highlighted()).toBe("Pear");
  });

  it("goes back to the row on ←, the group left open, and closes the open row on the next", () => {
    render(<Harness selectedId="apple" selectedSubmenuId="apple:fuji" />);
    const box = open();
    expect(highlighted()).toBe("Fuji");
    key(box, "ArrowLeft");
    expect(highlighted()).toBe("Apple");
    expect(rows()).toContain("Fuji");
    key(box, "ArrowLeft");
    expect(highlighted()).toBe("Apple");
    expect(rows()).not.toContain("Fuji");
    // A closed row has nowhere to go back to.
    key(box, "ArrowLeft");
    expect(highlighted()).toBe("Apple");
  });

  it("opens with ← and goes back with → where the menu is read from the right (UI-709)", () => {
    document.body.style.direction = "rtl";
    onTestFinished(() => {
      document.body.style.direction = "";
    });
    render(<Harness selectedId="apple" />);
    const box = open();
    key(box, "ArrowRight");
    expect(rows()).not.toContain("Fuji");
    key(box, "ArrowLeft");
    expect(rows()).toContain("Fuji");
    key(box, "ArrowDown");
    expect(highlighted()).toBe("Gala");
    key(box, "ArrowRight");
    expect(highlighted()).toBe("Apple");
    key(box, "ArrowRight");
    expect(rows()).not.toContain("Fuji");
  });

  it("puts the highlight on the row when its ▾ closes the group around it", () => {
    render(<Harness />);
    const box = open();
    fireEvent.click(chevron("Apple"));
    fireEvent.pointerMove(option("Fuji"));
    key(box, "ArrowUp");
    expect(highlighted()).toBe("Gala");
    fireEvent.click(chevron("Apple"));
    expect(highlighted()).toBe("Apple");
  });

  it("picks a group's row with Enter or a click", () => {
    const onSelect = vi.fn();
    const { unmount } = render(<Harness onSelect={onSelect} />);
    const box = open();
    key(box, "ArrowUp");
    key(box, "ArrowRight");
    key(box, "ArrowDown");
    key(box, "Enter");
    expect(onSelect).toHaveBeenLastCalledWith(VARIETIES.apple?.[0], PICKED);
    expect(screen.queryByRole("tree")).toBeNull();
    unmount();

    render(<Harness onSelect={onSelect} />);
    open();
    fireEvent.click(chevron("Plum"));
    fireEvent.click(option("Damson"));
    expect(onSelect).toHaveBeenLastCalledWith(VARIETIES.plum?.[0], PICKED);
  });

  it("picks the row itself from the rest of it", () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    open();
    fireEvent.click(option("Apple"));
    expect(onSelect).toHaveBeenCalledWith(ROWS[0], PICKED);
  });

  it("keeps the focus in the box for a press on a row, and gives it back after a link row's drag", () => {
    render(<Harness rowLink={(row) => `/fruit/${row.id}`} />);
    const box = open();
    const apple = option("Apple");
    fireEvent.pointerDown(apple, { pointerType: "touch" });
    expect(fireEvent.mouseDown(apple)).toBe(false);

    fireEvent.pointerDown(apple, { pointerType: "mouse" });
    expect(fireEvent.mouseDown(apple)).toBe(true);
    // What the browser does with a press it was left.
    act(() => apple.focus());
    fireEvent.mouseUp(apple);
    expect(document.activeElement).toBe(box);
  });

  it("names the row a group's row belongs to", () => {
    render(<Harness selectedId="apple" selectedSubmenuId="apple:gala" />);
    open();
    const by = option("Gala").getAttribute("aria-describedby");
    expect(by).toBe(option("Apple").id);
  });

  it("under multiple selection, opens the groups holding a selected row, and keeps one open as its row is unticked", () => {
    render(<Harness multiple initiallyPicked={["apple:gala"]} />);
    open();
    expect(rows()).toEqual(["Apple", "Gala", "Fuji", "Crab", "Pear", "Plum"]);
    fireEvent.click(option("Gala"));
    expect(option("Gala").getAttribute("aria-checked")).toBe("false");
    expect(rows()).toContain("Gala");
  });

  it("draws the ▾ as a key as tall as its row, turning to ▴ while open rather than held", () => {
    // The group holding the committed row opens with the menu.
    render(<Harness selectedId="apple" selectedSubmenuId="apple:gala" />);
    open();
    expect(option("Apple").getAttribute("aria-expanded")).toBe("true");
    expect(option("Plum").getAttribute("aria-expanded")).toBe("false");
    const key = chevron("Apple");
    expect(partCascaded(key, "margin-top")).toBeUndefined();
    expect(partCascaded(key, "align-self")).toBe("stretch");
    expect(partCascaded(key, "background-color", { hover: true })).toBe(
      "var(--orz-menu-row-lit)",
    );
    expect(partCascaded(key, "width", { touch: true })).toMatch(
      /^var\(--orz-spacing-touch\b/,
    );
    // Open, never held: no popup hangs from it.
    expect(partCascaded(key, "background-color")).toBeUndefined();
    expect(partCascaded(key, "--tw-shadow")).toBeUndefined();
    const turned = (name: string) =>
      partCascaded(
        chevron(name).querySelector("svg.lucide-chevron-down") as Element,
        "rotate",
      );
    expect(turned("Apple")).toBe("180deg");
    expect(turned("Plum")).toBeUndefined();
    // The rows without one leave room for the wider key on touch.
    expect(partCascaded(option("Pear"), "padding-right")).toBe("3.25rem");
    expect(partCascaded(option("Pear"), "padding-right", { touch: true })).toBe(
      "3.875rem",
    );
  });
});

describe('FilterMenu, submenus="inline", on a phone', () => {
  it("opens a group in place in the sheet, with no page of its own", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query !== POINTER_FINE && query !== MD_UP,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    render(<Harness />);
    const pick = screen.getByRole("button", { name: "Pick" });
    fireEvent.pointerDown(pick, { button: 0, pointerType: "touch" });
    fireEvent.click(pick);
    const sheet = screen.getByRole("dialog");
    expect(sheet.getAttribute("data-form")).toBe("sheet");
    const tap = chevron("Apple");
    fireEvent.pointerDown(tap, { button: 0, pointerType: "touch" });
    fireEvent.click(tap);
    expect(rows()).toEqual(["Apple", "Gala", "Fuji", "Crab", "Pear", "Plum"]);
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    // A tap leaves no highlight to read as a pick.
    expect(highlighted()).not.toBe("Apple");
  });
});
