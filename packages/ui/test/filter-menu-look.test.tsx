import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, onTestFinished } from "vitest";
import {
  FilterMenu,
  type FilterMenuRow,
  MatchedText,
} from "../src/components/filter-menu.tsx";
import { cls, partClass, readPart } from "../src/names/index.ts";
import { drawnIconSize } from "./icon-size.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

// What FilterMenu's look draws, read from its CSS (part-css.ts), for what the style probe cannot
// force: a state of the row a part reads (a split row's highlight, an open group or submenu), and
// the room each kind of list leaves after a row's words, which the list's props pick. Each case
// draws a tree of its own: happy-dom keeps what a selector matched when only an ancestor changes.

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
      drawn("filter-menu-list", "p-1", "padding-top"),
    );
  });
});

describe("a FilterMenu row's room after its words", () => {
  // [list, a plain row's room, on touch, where its check stands, on touch]
  const CASES: [string, Props, string, string, string, string][] = [
    ["single", {}, "2rem", "2rem", ".5rem", ".5rem"],
    ["multiple", { multiple: true }, ".375rem", ".375rem", "", ""],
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
    expect(partCascaded(pear, "padding-left")).toBe(".375rem");
    expect(partCascaded(pear, "padding-top")).toBe(".25rem");
    expect(partCascaded(pear, "min-height")).toMatch(/^var\(--spacing-row\b/);
    expect(partCascaded(pear, "min-height", TOUCH)).toMatch(
      /^var\(--spacing-touch\b/,
    );
    if (!check) return;
    const mark = slot(pear, "filter-menu-check");
    expect(partCascaded(mark, "position")).toBe("absolute");
    expect(partCascaded(mark, "right")).toBe(check);
    expect(partCascaded(mark, "right", TOUCH)).toBe(touchCheck);
  });

  it.each([
    ["single", false, "2rem"],
    ["multiple", true, ".375rem"],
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

describe("a FilterMenu row with a submenu", () => {
  it("lights its action half alone, the check at that half's end", () => {
    menu({ submenu: true, selectedId: "apple" });
    const apple = row("Apple");
    expect(apple.hasAttribute("data-highlighted")).toBe(true);
    expect(apple.hasAttribute("data-split")).toBe(true);
    // The row is the halves' box: no fill, no cell of its own.
    expect(partCascaded(apple, "background-color")).toBeUndefined();
    expect(partCascaded(apple, "padding-top")).toBe("0");
    expect(partCascaded(apple, "padding-right")).toBeUndefined();
    expect(partCascaded(apple, "column-gap")).toBeUndefined();
    const action = slot(apple, "filter-menu-submenu-action");
    for (const [property, classes] of [
      ["background-color", "bg-accent"],
      ["color", "text-accent-foreground"],
      ["background-image", "state-cue"],
      ["padding-right", "pr-6.5"],
      ["padding-top", "py-1"],
    ] as const)
      expect(partCascaded(action, property), property).toBe(
        drawn("filter-menu-submenu-action", classes, property),
      );
    expect(partCascaded(slot(action, "filter-menu-check"), "right")).toBe(
      ".125rem",
    );
    // The key, the row's other half, is not lit, and quiet while its submenu is shut.
    const trigger = slot(apple, "filter-menu-submenu-trigger");
    expect(partCascaded(trigger, "background-color")).toBeUndefined();
    expect(partCascaded(trigger, "color")).toBe(
      drawn("filter-menu-submenu-trigger", "text-muted-foreground", "color"),
    );
    expect(partCascaded(trigger, "width")).toBe("1.625rem");
    expect(
      partCascaded(slot(trigger, "filter-menu-submenu-divider"), "opacity"),
    ).toBe(".2");
  });

  it("leaves its action half unlit while another row is highlighted", () => {
    menu({ submenu: true, selectedId: "pear" });
    const action = slot(row("Apple"), "filter-menu-submenu-action");
    expect(partCascaded(action, "background-color")).toBeUndefined();
    expect(partCascaded(action, "color")).toBeUndefined();
  });

  it("leaves a multiple row's action half the room a box's row leaves", () => {
    menu({ submenu: true, multiple: true, selectedIds: ["apple"] });
    const action = slot(row("Apple"), "filter-menu-submenu-action");
    expect(partCascaded(action, "padding-right")).toBe(".375rem");
  });

  it("turns its key to the words' colour while its submenu is open", () => {
    menu({ submenu: true, openSubmenuOn: "click" });
    const apple = row("Apple");
    fireEvent.click(slot(apple, "filter-menu-submenu-trigger"));
    expect(apple.getAttribute("aria-expanded")).toBe("true");
    const trigger = slot(apple, "filter-menu-submenu-trigger");
    expect(partCascaded(trigger, "color")).toBe(
      drawn("filter-menu-submenu-trigger", "text-foreground", "color"),
    );
    expect(partCascaded(trigger, "justify-content")).toBe("center");
    expect(partCascaded(trigger, "padding-right")).toBe("0");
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
    expect(partCascaded(gala, "padding-left")).toBe("1.75rem");
    expect(partCascaded(row("Pear"), "padding-left")).toBe(".375rem");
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
    const box = (hidden: boolean) => {
      const el = document.createElement("div");
      el.className = partClass("filter-menu-sheet-menu");
      el.hidden = hidden;
      document.body.append(el);
      onTestFinished(() => el.remove());
      return el;
    };
    // The list inside stays a flex item of the sheet, so it scrolls.
    expect(partCascaded(box(false), "display")).toBe("contents");
    // An author's `contents` beats the hidden attribute's own rule, so the base writes it back.
    const hidden = partDeclaration(box(true), "display");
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

  it("marks a match in bold and underlined, in the words' own colour", () => {
    render(<MatchedText text="Pineapple" query="apple" />);
    const mark = document.querySelector("mark") as Element;
    expect(readPart(mark, "filter-menu-match")).toEqual({});
    expect(mark.textContent).toBe("apple");
    expect(partCascaded(mark, "font-weight")).toBe("600");
    expect(partCascaded(mark, "text-decoration-line")).toBe("underline");
    expect(partCascaded(mark, "color")).toBe("inherit");
    expect(partCascaded(mark, "background-color")).toBe(
      drawn("filter-menu-match", "bg-transparent", "background-color"),
    );
  });
});
