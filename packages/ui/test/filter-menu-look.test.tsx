import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, onTestFinished } from "vitest";
import {
  FilterMenu,
  type FilterMenuRow,
} from "../src/components/filter-menu.tsx";
import { cls, partClass, readPart } from "../src/names/index.ts";
import { drawnIconSize } from "./icon-size.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

// What FilterMenu's look draws, read from its CSS (part-css.ts), for what the style probe cannot
// force: a state of the row a part reads (a split row's highlight, an open group or submenu), and
// the room each kind of list leaves after a row's words, which the list's props pick.

interface Row extends FilterMenuRow {
  label: string;
}

const ROWS: Row[] = [
  { id: "apple", label: "Apple" },
  { id: "pear", label: "Pear" },
];
const VARIETIES: Record<string, Row[]> = {
  apple: [
    { id: "apple:gala", label: "Gala" },
    { id: "apple:fuji", label: "Fuji" },
  ],
};

interface Props {
  /** A submenu under Apple: the list keeps the chevron's room on every row. */
  submenu?: boolean;
  multiple?: boolean;
  selectedId?: string;
  selectedSubmenuId?: string;
  selectedIds?: string[];
  openSubmenuOn?: "highlight" | "click";
  submenus?: "beside" | "inline";
  sections?: { id: string; rows: Row[] }[];
  loading?: boolean;
  loadingLabel?: string;
}

/** A FilterMenu of fruit, open, its trigger "Pick", and its list; under single selection unless told. */
function menu({
  submenu = false,
  multiple = false,
  selectedId,
  selectedSubmenuId,
  selectedIds = [],
  sections = [{ id: "fruit", rows: ROWS }],
  ...props
}: Props = {}) {
  const common = {
    ...props,
    open: true,
    query: "",
    onQueryChange: () => {},
    sections,
    renderRow: (row: Row) => row.label,
    getSubmenu: submenu ? (row: Row) => VARIETIES[row.id] : undefined,
    submenuLabel: (row: Row) => `${row.label} varieties`,
    inputLabel: "Filter fruit",
    listLabel: "Fruit",
    children: <button type="button">Pick</button>,
  };
  render(
    multiple ? (
      <FilterMenu<Row>
        {...common}
        selection="multiple"
        selectedIds={selectedIds}
      />
    ) : (
      <FilterMenu<Row>
        {...common}
        selectedId={selectedId}
        selectedSubmenuId={selectedSubmenuId}
      />
    ),
  );
  return screen.getByRole(props.submenus === "inline" ? "tree" : "listbox", {
    name: "Fruit",
  });
}

/** A row of the menu's list or a submenu's, by its words. */
const row = (name: string) =>
  screen.queryByRole("option", { name }) ??
  screen.getByRole("treeitem", { name });

const slot = (el: Element, name: string) => {
  const found = el.querySelector(`[data-slot="${name}"]`);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

const TOUCH = { touch: true } as const;

describe("FilterMenu's list", () => {
  it("carries what its props pick, its submenu's list only the selection", () => {
    const list = menu({
      submenu: true,
      multiple: true,
      openSubmenuOn: "click",
    });
    expect(readPart(list, "filter-menu-list")).toEqual({
      selection: "multiple",
      submenus: "beside",
      "open-submenu-on": "click",
    });
    expect(list.hasAttribute("data-gutter")).toBe(true);
    fireEvent.click(slot(row("Apple"), "filter-menu-submenu-trigger"));
    const sub = screen.getByRole("listbox", { name: "Apple varieties" });
    expect(readPart(sub, "filter-menu-list")).toEqual({
      selection: "multiple",
      submenus: "beside",
      "open-submenu-on": "highlight",
    });
    expect(sub.hasAttribute("data-gutter")).toBe(false);
  });

  it("is a plain list without submenus", () => {
    const list = menu();
    expect(readPart(list, "filter-menu-list")).toEqual({
      selection: "single",
      submenus: "beside",
      "open-submenu-on": "highlight",
    });
    expect(list.hasAttribute("data-gutter")).toBe(false);
    expect(partCascaded(list, "padding-top")).toBe(
      drawn("filter-menu-list", "p-lip", "padding-top"),
    );
  });
});

describe("a FilterMenu row's room after its words", () => {
  // [list, a plain row's room, on touch, where its check stands, on touch]
  const CASES: [string, Props, string, string, string, string][] = [
    ["single", {}, "2rem", "2rem", ".5rem", ".5rem"],
    ["multiple", { multiple: true }, "9px", "9px", "", ""],
    [
      "single, submenus",
      { submenu: true },
      "3.25rem",
      "3.25rem",
      "1.75rem",
      "1.75rem",
    ],
    [
      "multiple, submenus",
      { submenu: true, multiple: true },
      "2rem",
      "2rem",
      "",
      "",
    ],
    [
      "single, submenus by a click",
      { submenu: true, openSubmenuOn: "click" },
      "3.25rem",
      "3.875rem",
      "1.75rem",
      "2.375rem",
    ],
    [
      "multiple, submenus by a click",
      {
        submenu: true,
        openSubmenuOn: "click",
        multiple: true,
      },
      "2rem",
      "2.625rem",
      "",
      "",
    ],
    [
      "single, groups in place",
      { submenu: true, submenus: "inline" },
      "3.25rem",
      "3.875rem",
      "1.75rem",
      "2.375rem",
    ],
    [
      "multiple, groups in place",
      {
        submenu: true,
        submenus: "inline",
        multiple: true,
      },
      "2rem",
      "2.625rem",
      "",
      "",
    ],
  ];

  it.each(CASES)("%s", (_, props, room, touchRoom, check, touchCheck) => {
    menu({ ...props, ...(check ? { selectedId: "pear" } : {}) });
    const pear = row("Pear");
    expect(pear.hasAttribute("data-split")).toBe(false);
    expect(partCascaded(pear, "padding-right")).toBe(room);
    expect(partCascaded(pear, "padding-right", TOUCH)).toBe(touchRoom);
    // The rest of a row's cell is the same in every list.
    expect(partCascaded(pear, "padding-left")).toBe("9px");
    expect(partCascaded(pear, "padding-top")).toBe(".25rem");
    expect(partCascaded(pear, "min-height")).toMatch(
      /^var\(--orz-spacing-row\b/,
    );
    expect(partCascaded(pear, "min-height", TOUCH)).toMatch(
      /^var\(--orz-spacing-touch\b/,
    );
    if (!check) return;
    const mark = slot(pear, "filter-menu-check");
    expect(partCascaded(mark, "position")).toBe("absolute");
    expect(partCascaded(mark, "inset-inline-end")).toBe(check);
    expect(partCascaded(mark, "inset-inline-end", TOUCH)).toBe(touchCheck);
  });

  it.each([
    ["single", false, "2rem"],
    ["multiple", true, "9px"],
  ] as const)(
    "leaves a placeholder row a plain %s list's room, whatever the list keeps for a key",
    (_, multiple, room) => {
      menu({ submenu: true, openSubmenuOn: "click", multiple, loading: true });
      const placeholder = document.querySelector(
        "[data-slot=filter-menu-placeholder]",
      ) as Element;
      for (const touch of [false, true])
        expect(partCascaded(placeholder, "padding-right", { touch })).toBe(
          room,
        );
    },
  );
});

const LIT = "var(--orz-menu-row-lit)";
const CHOSEN = "var(--orz-color-chosen)";
const HELD = "var(--orz-menu-row-held)";
const RING = "var(--orz-focus-width)";
const fill = (el: Element, looks = {}) =>
  partCascaded(el, "background-color", looks);

// A menu's row (css/shared/rows.css), in a menu's states and their order (menu-look.test.tsx).
describe("a FilterMenu row's states", () => {
  it("lights the highlighted row, and rings it where the keys brought the highlight", () => {
    menu({ selectedId: "pear" });
    fireEvent.pointerMove(row("Apple"));
    expect(fill(row("Apple"))).toBe(LIT);
    expect(partCascaded(row("Apple"), "background-image")).toBeUndefined();
    expect(partCascaded(row("Apple"), "outline-width")).not.toBe(RING);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowUp" });
    expect(partCascaded(row("Apple"), "outline-width")).toBe(RING);
  });

  it("keeps the picked one's fill, lit or not, until it is held", () => {
    menu({ selectedId: "pear" });
    expect(row("Pear").hasAttribute("data-highlighted")).toBe(true);
    expect(fill(row("Pear"))).toBe(CHOSEN);
    fireEvent.pointerMove(row("Apple"));
    expect(fill(row("Pear"))).toBe(CHOSEN);
    for (const name of ["Apple", "Pear"]) {
      expect(fill(row(name), { active: true })).toBe(HELD);
      expect(partCascaded(row(name), "--tw-shadow", { active: true })).toBe(
        "var(--orz-shadow-pressed)",
      );
    }
  });

  it("leaves a picked row under multiple selection to its box", () => {
    menu({ multiple: true, selectedIds: ["pear"] });
    expect(row("Pear").hasAttribute("data-selected")).toBe(true);
    expect(fill(row("Pear"))).toBeUndefined();
  });

  it("brings a lit row's quiet parts up to the ink on dark, where it is the lightest ground", () => {
    menu();
    fireEvent.pointerMove(row("Apple"));
    const quiet = "--orz-muted-foreground";
    expect(partCascaded(row("Apple"), quiet)).toBeUndefined();
    expect(partCascaded(row("Apple"), quiet, { dark: true })).toBe(
      "var(--orz-foreground)",
    );
    expect(partCascaded(row("Pear"), quiet, { dark: true })).toBeUndefined();
  });
});

describe("a FilterMenu row whose highlight opens its submenu", () => {
  it("is one row, its check at the end of its words and its chevron where a DropdownMenu's is", () => {
    menu({ submenu: true, selectedId: "apple" });
    const apple = row("Apple");
    const action = slot(apple, "filter-menu-submenu-action");
    const trigger = slot(apple, "filter-menu-submenu-trigger");
    expect(apple.hasAttribute("data-split")).toBe(true);
    expect(fill(apple)).toBe(CHOSEN);
    expect(fill(apple, { active: true })).toBe(HELD);
    fireEvent.pointerMove(row("Pear"));
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowUp" });
    expect(partCascaded(apple, "outline-width")).toBe(RING);
    for (const half of [action, trigger]) {
      expect(fill(half)).toBeUndefined();
      expect(fill(half, { hover: true, active: true })).toBeUndefined();
      expect(partCascaded(half, "outline-width")).toBeUndefined();
    }
    // The row is the halves' box: no cell of its own.
    expect(partCascaded(apple, "padding-top")).toBe("0");
    expect(partCascaded(apple, "gap")).toBe("0");
    expect(partCascaded(action, "padding-right")).toBe(
      drawn("filter-menu-submenu-action", "pr-6.5", "padding-right"),
    );
    expect(
      partCascaded(slot(action, "filter-menu-check"), "inset-inline-end"),
    ).toBe(".125rem");
    expect(partCascaded(trigger, "width")).toBe("1.625rem");
    expect(partCascaded(trigger, "justify-content")).toBe("flex-end");
    expect(partCascaded(trigger, "padding-right")).toBe("9px");
  });

  it("points its chevron left where the menu starts at the right (UI-709)", () => {
    menu({ submenu: true });
    const chevron = slot(row("Apple"), "filter-menu-submenu-trigger")
      .lastElementChild as Element;
    expect(partCascaded(chevron, "rotate")).toBeUndefined();
    (row("Apple").closest("[data-slot=filter-menu-list]") as HTMLElement).dir =
      "rtl";
    expect(partCascaded(chevron, "rotate")).toBe("180deg");
  });

  it("leaves a multiple row's action half the room a box's row leaves", () => {
    menu({ submenu: true, multiple: true, selectedIds: ["apple"] });
    const action = slot(row("Apple"), "filter-menu-submenu-action");
    expect(partCascaded(action, "padding-right")).toBe("9px");
  });
});

describe.each([
  ["a click opens beside the menu", { openSubmenuOn: "click" }],
  ["opens in place", { submenus: "inline" }],
] as const)("a FilterMenu row whose rows %s", (_, props) => {
  it("is two blocks a pixel apart, and its action alone takes the row's states", () => {
    menu({ submenu: true, selectedId: "apple", ...props });
    const apple = row("Apple");
    const action = slot(apple, "filter-menu-submenu-action");
    expect(partCascaded(apple, "gap")).toBe("1px");
    expect(partCascaded(action, "border-top-right-radius")).toMatch(/2px/);
    expect(partCascaded(action, "border-top-left-radius")).toBe(
      "var(--orz-radius-item)",
    );
    expect(fill(action)).toBe(CHOSEN);
    fireEvent.pointerMove(row("Pear"));
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowUp" });
    expect(partCascaded(action, "outline-width")).toBe(RING);
    expect(fill(action, { active: true })).toBe(HELD);
    expect(fill(apple)).toBeUndefined();
    expect(fill(apple, { active: true })).toBeUndefined();
    expect(partCascaded(apple, "outline-width")).not.toBe(RING);
  });

  it("has a key at its end, lit under the pointer and sunk while it is held", () => {
    menu({ submenu: true, ...props });
    const trigger = slot(row("Apple"), "filter-menu-submenu-trigger");
    expect(partCascaded(trigger, "justify-content")).toBe("center");
    expect(partCascaded(trigger, "padding-right")).toBe("0");
    expect(fill(trigger)).toBeUndefined();
    expect(partCascaded(trigger, "color")).toBe(
      drawn("filter-menu-submenu-trigger", "text-muted-foreground", "color"),
    );
    expect(fill(trigger, { hover: true })).toBe(LIT);
    expect(fill(trigger, { hover: true, active: true })).toBe(HELD);
  });

  it("turns the key to the words' colour while its rows are open, and holds it down for a submenu alone", () => {
    menu({ submenu: true, ...props });
    const apple = row("Apple");
    const trigger = slot(apple, "filter-menu-submenu-trigger");
    if (apple.getAttribute("aria-expanded") !== "true")
      fireEvent.click(trigger);
    expect(apple.getAttribute("aria-expanded")).toBe("true");
    expect(partCascaded(trigger, "color")).toBe(
      drawn("filter-menu-submenu-trigger", "text-foreground", "color"),
    );
    expect(fill(trigger)).toBe("submenus" in props ? undefined : HELD);
  });
});

describe("a FilterMenu's group opened in place", () => {
  it("sets its rows one icon and its gap further in", () => {
    menu({
      submenu: true,
      submenus: "inline",
      selectedId: "apple",
      selectedSubmenuId: "apple:gala",
    });
    const gala = row("Gala");
    expect(gala.getAttribute("aria-level")).toBe("2");
    // 9px, a 16px icon and the 9px after it.
    expect(partCascaded(gala, "padding-left")).toBe("34px");
    expect(partCascaded(row("Pear"), "padding-left")).toBe("9px");
  });
});

describe("a FilterMenu's submenu", () => {
  it("is never capped to the room beside the menu, which placing it measures", () => {
    menu({ submenu: true, selectedId: "apple" });
    fireEvent.pointerMove(row("Apple"));
    const sub = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest("[data-slot=popover-content]") as HTMLElement;
    expect(sub.hasAttribute("data-below")).toBe(false);
    expect(partCascaded(sub, "max-width")).toBe("none");
    expect(partCascaded(sub, "width")).toBe("15rem");
  });

  /** A bare surface as the submenu draws one, placed on `side`. */
  function surface(side: string, below = false) {
    const sub = document.createElement("div");
    sub.className = `${partClass("popover-content")} ${cls("orz-filter-menu-submenu-content")}`;
    sub.setAttribute("data-side", side);
    if (below) sub.setAttribute("data-below", "");
    document.body.append(sub);
    onTestFinished(() => sub.remove());
    return sub;
  }

  it("steps a pixel out by the side Radix placed it on, its ring on the menu's", () => {
    expect(partCascaded(surface("right"), "margin-left")).toBe("1px");
    expect(partCascaded(surface("left"), "margin-left")).toBe("-1px");
    expect(
      partCascaded(surface("bottom", true), "margin-left"),
    ).toBeUndefined();
  });

  it("takes the popover's cap below its row, flipped above or not", () => {
    for (const side of ["bottom", "top"])
      expect(
        partDeclaration(surface(side, true), "max-width")?.layer,
        side,
      ).toBe("orz.base");
  });
});

describe("FilterMenu's other parts", () => {
  it("draws its empty state as a filtering submenu does", () => {
    menu({ sections: [] });
    const empty = screen.getByText("Nothing to pick");
    expect(readPart(empty, "filter-menu-empty")).toEqual({});
    const theirs = document.createElement("div");
    theirs.className = partClass("dropdown-menu-filter-empty");
    document.body.append(theirs);
    try {
      for (const property of [
        "padding-top",
        "padding-left",
        "text-align",
        "font-size",
        "line-height",
        "color",
      ])
        expect(partCascaded(empty, property), property).toBe(
          partCascaded(theirs, property),
        );
    } finally {
      theirs.remove();
    }
  });

  it("lays a sheet's menu out as what it holds, and hides it while a submenu stands in", () => {
    const box = document.createElement("div");
    box.className = partClass("filter-menu-sheet-menu");
    document.body.append(box);
    onTestFinished(() => box.remove());
    // The list inside stays a flex item of the sheet, so it scrolls.
    expect(partCascaded(box, "display")).toBe("contents");
    // An author's `contents` beats the hidden attribute's own rule, so the base writes it back.
    box.hidden = true;
    const hidden = partDeclaration(box, "display");
    expect(hidden?.value).toBe("none");
    expect(hidden?.layer).toBe("orz.base");
  });

  it("speaks its loading words, never shows them", () => {
    menu({ loading: true, loadingLabel: "Looking up fruit" });
    const label = document.querySelector(
      "[data-slot=filter-menu-loading-label]",
    ) as Element;
    expect(label.textContent).toBe("Looking up fruit");
    expect(readPart(label, "filter-menu-loading-label")).toEqual({});
    expect(partCascaded(label, "position")).toBe("absolute");
    expect(partCascaded(label, "width")).toBe("1px");
    expect(partCascaded(label, "clip-path")).toBe("inset(50%)");
  });

  it("draws its box's magnifier at 16px, sized by nothing round it", () => {
    menu();
    const glass = document.querySelector(
      "[data-slot=dropdown-menu-filter-icon]",
    ) as Element;
    expect(glass.getAttribute("class")).not.toMatch(/(^|\s)size-/);
    expect(drawnIconSize(glass)).toBe("size-4");
  });
});

it("ends at the list what Radix writes over the surface as it places it", async () => {
  menu();
  const list = screen.getByRole("listbox");
  const wrapper = document.querySelector<HTMLElement>(
    "[data-radix-popper-content-wrapper]",
  );
  if (wrapper === null) throw new Error("no wrapper round the surface");
  // Placed a moment after it opens, which is when the available room is written.
  await waitFor(() =>
    expect(
      wrapper.style.getPropertyValue("--radix-popper-available-height"),
    ).not.toBe(""),
  );
  const written = new Set<string>();
  for (let el = list.parentElement; el && el !== document.body; ) {
    for (const [name] of (el.getAttribute("style") ?? "").matchAll(
      /--radix-[\w-]+(?=:)/g,
    ))
      written.add(name);
    el = el.parentElement;
  }
  expect(written.size).toBeGreaterThan(8);
  // Each is inherited: a row under one is styled again whenever it is written.
  for (const name of written)
    expect([name, partDeclaration(list, name)?.value]).toEqual([
      name,
      "initial",
    ]);
});
