import { act, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useState } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { DropdownMenuItem } from "../src/components/dropdown-menu.tsx";
import {
  FilterMenu,
  type FilterMenuSection,
} from "../src/components/filter-menu.tsx";
import { matchText } from "../src/components/matched-text.tsx";
import { SHEET_ROOM } from "../src/components/menu-sheet/sheet-style.ts";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarMenu,
} from "../src/components/toolbar.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

/** A phone: no fine pointer, narrower than md. */
function stubPhone() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query !== POINTER_FINE && query !== MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(stubPhone);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

interface Row {
  id: string;
  label: string;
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
  ],
};

function Fruit({
  submenuLabel,
  multiple = false,
  header,
}: {
  submenuLabel?: (row: Row) => string;
  multiple?: boolean;
  header?: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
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
    submenuLabel,
    renderRow: (row: Row) => row.label,
    inputLabel: "Filter fruit",
    listLabel: "Fruit",
    header,
    children: <button type="button">Pick</button>,
  };
  return multiple ? (
    <FilterMenu
      {...common}
      selection="multiple"
      selectedIds={picked}
      onSelect={(row, event) =>
        setPicked((now) =>
          event.selected ? [...now, row.id] : now.filter((id) => id !== row.id),
        )
      }
    />
  ) : (
    <FilterMenu {...common} selectedId="pear" />
  );
}

const pick = () => screen.getByRole("button", { name: "Pick" });

function tap(target: Element) {
  fireEvent.pointerDown(target, { button: 0, pointerType: "touch" });
  fireEvent.click(target);
}

function open() {
  tap(pick());
  return screen.getByRole("dialog");
}

function sheetNamed(name: string) {
  const sheet = screen.getByRole("dialog", { name });
  expect(sheet.getAttribute("data-form")).toBe("sheet");
  expect(sheet.getAttribute("aria-modal")).toBe("true");
  return sheet;
}

/** The split row's other half, which opens its submenu. */
const chevron = (name: string) =>
  screen
    .getByRole("option", { name })
    .querySelector('[data-slot="filter-menu-submenu-trigger"]') as Element;

const highlighted = () => {
  const id = screen
    .getByRole("combobox", { name: "Filter fruit" })
    .getAttribute("aria-activedescendant");
  return id ? document.getElementById(id)?.textContent : undefined;
};

describe("FilterMenu on a phone", () => {
  it("opens as a sheet titled by its list, the focus on the list", () => {
    render(<Fruit />);
    const sheet = open();
    expect(sheetNamed("Fruit")).toBe(sheet);
    expect(sheet.getAttribute("data-slot")).toBe("popover-content");
    // Named by the sheet alone until the focus has left it (dialog-names.test.tsx).
    expect(document.activeElement).toBe(screen.getByRole("listbox"));
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("opens a row's submenu in the same sheet, titled by its row", () => {
    render(<Fruit />);
    open();
    tap(chevron("Apple"));
    expect(
      document.querySelectorAll('[data-slot="popover-content"]'),
    ).toHaveLength(1);
    sheetNamed("Apple");
    const sub = screen.getByRole("listbox", { name: "Apple" });
    expect(sub.textContent).toBe("GalaFuji");
    expect(document.activeElement).toBe(sub);
    // The menu's own parts are out of sight meanwhile.
    expect(
      screen
        .getByRole("listbox", { hidden: true, name: "Fruit" })
        .closest("[hidden]"),
    ).not.toBeNull();
  });

  it("names the submenu by submenuLabel when given", () => {
    render(<Fruit submenuLabel={(row) => `${row.label} varieties`} />);
    open();
    tap(chevron("Apple"));
    sheetNamed("Apple varieties");
  });

  it.each([
    [
      "Back",
      (sheet: HTMLElement) => {
        fireEvent.click(screen.getByRole("button", { name: "Back" }));
        return sheet;
      },
    ],
    [
      "Escape",
      (sheet: HTMLElement) => {
        fireEvent.keyDown(document.activeElement ?? sheet, { key: "Escape" });
        return sheet;
      },
    ],
    [
      "←",
      (sheet: HTMLElement) => {
        fireEvent.keyDown(document.activeElement ?? sheet, {
          key: "ArrowLeft",
        });
        return sheet;
      },
    ],
    [
      "→ where the page is read from the right (UI-709)",
      (sheet: HTMLElement) => {
        document.body.style.direction = "rtl";
        onTestFinished(() => {
          document.body.style.direction = "";
        });
        const list = document.activeElement ?? sheet;
        fireEvent.keyDown(list, { key: "ArrowLeft" });
        expect(screen.getByRole("listbox", { name: "Apple" })).toBeTruthy();
        fireEvent.keyDown(list, { key: "ArrowRight" });
        return sheet;
      },
    ],
  ])("goes back to the menu on %s, the highlight on the row", (_, leave) => {
    render(<Fruit />);
    const sheet = open();
    tap(chevron("Apple"));
    leave(sheet);
    expect(screen.queryByRole("listbox", { name: "Apple" })).toBeNull();
    sheetNamed("Fruit");
    expect(highlighted()).toBe("Apple");
    expect(document.activeElement).toBe(
      screen.getByRole("listbox", { name: "Fruit" }),
    );
  });

  it("stays open over several picks, and closes from Close", async () => {
    render(<Fruit multiple />);
    open();
    tap(screen.getByRole("option", { name: "Pear" }));
    tap(screen.getByRole("option", { name: "Plum" }));
    expect(
      screen
        .getAllByRole("option")
        .filter((row) => row.getAttribute("aria-checked") === "true")
        .map((row) => row.textContent),
    ).toEqual(["Pear", "Plum"]);
    expect(screen.getByRole("dialog", { name: "Fruit" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(document.activeElement).toBe(pick());
  });

  it("keeps its height once typed in, as far as the keyboard leaves room", () => {
    render(<Fruit />);
    const sheet = open();
    vi.spyOn(sheet, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ width: 390, height: 300 }),
    );
    expect(sheet.style.minHeight).toBe("");
    fireEvent.change(screen.getByRole("combobox", { name: "Filter fruit" }), {
      target: { value: "pl" },
    });
    expect(sheet.style.minHeight).toBe(`min(300px, ${SHEET_ROOM})`);
  });

  it("puts a submenu's box under the title bar, unfocused after a tap", () => {
    function Filtered() {
      const [query, setQuery] = useState("");
      return (
        <FilterMenu
          query={query}
          onQueryChange={setQuery}
          sections={[{ id: "fruit", rows: ROWS }]}
          getSubmenu={(row, text) =>
            VARIETIES[row.id]?.filter((v) => matchText(v.label, text))
          }
          submenuFilter={() => ({ placeholder: "Filter varieties…" })}
          renderRow={(row) => row.label}
          inputLabel="Filter fruit"
          listLabel="Fruit"
        >
          <button type="button">Pick</button>
        </FilterMenu>
      );
    }
    render(<Filtered />);
    open();
    tap(chevron("Apple"));
    const sheet = sheetNamed("Apple");
    const box = screen.getByRole("combobox", { name: "Filter" });
    const bar = sheet.querySelector('[data-slot="menu-sheet-title-bar"]');
    expect(bar?.nextElementSibling?.nextElementSibling?.contains(box)).toBe(
      true,
    );
    expect(document.activeElement).not.toBe(box);
    // A key typed on a hardware keyboard goes into it.
    fireEvent.keyDown(document.activeElement as Element, { key: "g" });
    expect(document.activeElement).toBe(box);
  });

  it("keeps a popover in its header a popover", () => {
    render(
      <Fruit
        header={
          <Popover>
            <PopoverTrigger>Options</PopoverTrigger>
            <PopoverContent>Sort by name</PopoverContent>
          </Popover>
        }
      />,
    );
    open();
    tap(screen.getByRole("button", { name: "Options" }));
    const inner = screen.getByText("Sort by name");
    expect(inner.getAttribute("data-slot")).toBe("popover-content");
    expect(inner.hasAttribute("data-form")).toBe(false);
  });
});

describe("FilterMenu in a phone's ⋯ menu", () => {
  let layout: ReturnType<typeof stubToolbarLayout>;
  beforeEach(() => {
    layout = stubToolbarLayout(1000);
  });
  afterEach(() => layout.restore());

  function Filters() {
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("open");
    return (
      <Toolbar aria-label="Issues">
        <ToolbarButton aria-label="Archive">A</ToolbarButton>
        <FilterMenu
          query={query}
          onQueryChange={setQuery}
          sections={[
            {
              id: "all",
              rows: [
                { id: "open", label: "Open" },
                { id: "closed", label: "Closed" },
              ],
            },
          ]}
          renderRow={(row) => row.label}
          selectedId={status}
          onSelect={(row) => setStatus(row.id)}
          listLabel="Status"
          toolbarValue={status === "open" ? "Open" : "Closed"}
        >
          <button type="button" data-test-width="90">
            Status
          </button>
        </FilterMenu>
      </Toolbar>
    );
  }

  const settle = () => act(async () => {});
  const more = () =>
    document.querySelector<HTMLElement>("[data-slot=toolbar-overflow-trigger]");

  async function openMore() {
    tap(more() as HTMLElement);
    await settle();
    return sheetNamed("More actions");
  }

  it("hands the ⋯ menu's sheet to its own, and Back hands it back", async () => {
    render(<Filters />);
    await settle();
    await layout.resize(60);
    await openMore();
    const handedOver: (string | null)[] = [];
    const watch = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (!(node instanceof Element)) continue;
          const gone = node.querySelector(
            "[data-slot=toolbar-overflow-content]",
          );
          if (gone) handedOver.push(gone.getAttribute("data-handoff"));
        }
      }
    });
    watch.observe(document.body, { childList: true });
    tap(screen.getByRole("menuitem", { name: "Status Open" }));
    await settle();
    await settle();
    watch.disconnect();
    // Neither plays its motion: the ⋯ menu's sheet left without, this one came without.
    expect(handedOver).toEqual([""]);
    expect(screen.queryByRole("dialog", { name: "More actions" })).toBeNull();
    const status = sheetNamed("Status");
    expect(status.hasAttribute("data-handoff")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await settle();
    await settle();
    expect(screen.queryByRole("dialog", { name: "Status" })).toBeNull();
    const back = sheetNamed("More actions");
    expect(back.hasAttribute("data-handoff")).toBe(true);
  });

  it("goes back to the ⋯ menu on Escape too", async () => {
    render(<Filters />);
    await settle();
    await layout.resize(60);
    await openMore();
    tap(screen.getByRole("menuitem", { name: "Status Open" }));
    await settle();
    await settle();
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    await settle();
    await settle();
    sheetNamed("More actions");
  });

  it("names a ToolbarMenu's sheet by its label, not the value after it", async () => {
    render(
      <Toolbar aria-label="Issues">
        <ToolbarMenu label="Owner" value="Anyone">
          <DropdownMenuItem>Anyone</DropdownMenuItem>
          <DropdownMenuItem>Me</DropdownMenuItem>
        </ToolbarMenu>
      </Toolbar>,
    );
    await settle();
    const owner = screen.getByRole("button", { name: "Owner Anyone" });
    tap(owner);
    await settle();
    sheetNamed("Owner");
  });

  it("closes from Close, the focus on the ⋯", async () => {
    render(<Filters />);
    await settle();
    await layout.resize(60);
    await openMore();
    tap(screen.getByRole("menuitem", { name: "Status Open" }));
    await settle();
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await settle();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(more());
  });
});
