import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useMemo, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  FilterMenu,
  type FilterMenuSection,
} from "../src/components/filter-menu.tsx";
import { matchText } from "../src/components/matched-text.tsx";
import { roundedEdgePadding } from "../src/lib/collision-padding.ts";
import { cls } from "../src/names/index.ts";
import { closeWindows, openWindow, renderThere } from "./other-window.tsx";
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
  onHighlight,
  onSelect = () => {},
  openSubmenuOn,
}: {
  selectedId?: string;
  selectedSubmenuId?: string;
  onHighlight?: (row: Row | null) => void;
  onSelect?: (row: Row) => void;
  openSubmenuOn?: "highlight" | "click";
}) {
  const [query, setQuery] = useState("");
  const sections = useMemo<FilterMenuSection<Row>[]>(
    () => [
      {
        id: "fruit",
        rows: ROWS.filter((row) => matchText(row.label, query)),
      },
    ],
    [query],
  );
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={sections}
      selectedId={selectedId}
      selectedSubmenuId={selectedSubmenuId}
      getSubmenu={(row) => VARIETIES[row.id]}
      submenuLabel={(row) => `${row.label} varieties`}
      onHighlight={onHighlight}
      onSelect={onSelect}
      renderRow={(row) => row.label}
      inputLabel="Filter fruit"
      listLabel="Fruit"
      openSubmenuOn={openSubmenuOn}
    >
      <button type="button">Pick</button>
    </FilterMenu>
  );
}

function open() {
  fireEvent.click(screen.getByRole("button", { name: "Pick" }));
  return screen.getByRole("combobox", { name: "Filter fruit" });
}

function highlighted() {
  const id = screen.getByRole("combobox").getAttribute("aria-activedescendant");
  return id ? document.getElementById(id)?.textContent : undefined;
}

function key(el: HTMLElement, k: string) {
  fireEvent.keyDown(el, { key: k });
}

const ids = (fn: ReturnType<typeof vi.fn>) =>
  fn.mock.calls.map(([row]) => (row as Row | null)?.id ?? null);

afterEach(() => {
  document.body.style.direction = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("FilterMenu submenus", () => {
  it("opens the highlighted row's submenu as its own listbox", () => {
    render(<Harness selectedSubmenuId="apple:fuji" />);
    const box = open();
    const apple = screen.getByRole("option", { name: "Apple" });
    expect(apple.getAttribute("aria-haspopup")).toBe("listbox");
    expect(apple.getAttribute("aria-expanded")).toBe("false");
    expect(
      screen
        .getByRole("option", { name: "Pear" })
        .hasAttribute("aria-haspopup"),
    ).toBe(false);
    expect(
      screen.queryByRole("listbox", { name: "Apple varieties" }),
    ).toBeNull();

    key(box, "ArrowUp");
    expect(apple.getAttribute("aria-expanded")).toBe("true");
    const sub = screen.getByRole("listbox", { name: "Apple varieties" });
    const options = [...sub.querySelectorAll('[role="option"]')];
    expect(options.map((o) => o.textContent)).toEqual(["Gala", "Fuji", "Crab"]);
    expect(
      options
        .filter((o) => o.hasAttribute("data-selected"))
        .map((o) => o.textContent),
    ).toEqual(["Fuji"]);
    // The parent's check is the list's; selectedSubmenuId does not check it.
    expect(apple.hasAttribute("data-selected")).toBe(false);
    expect(highlighted()).toBe("Apple");
  });

  it("puts the submenu against the surface's border, beside its row", async () => {
    // happy-dom lays nothing out, so floating-ui would clamp into a 0×0 viewport.
    const root = document.documentElement;
    vi.spyOn(root, "clientWidth", "get").mockReturnValue(1000);
    vi.spyOn(root, "clientHeight", "get").mockReturnValue(800);
    render(<Harness />);
    const box = open();
    const surface = box.closest('[data-slot="popover-content"]') as HTMLElement;
    const apple = screen.getByRole("option", { name: "Apple" });
    // The row is inset by the list's padding and, here, a 15px scrollbar.
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 10, y: 20, width: 200, height: 300 }),
    );
    vi.spyOn(apple, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 15, y: 80, width: 175, height: 28 }),
    );
    key(box, "ArrowUp");
    const wrapper = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest("[data-radix-popper-content-wrapper]") as HTMLElement;
    await waitFor(() =>
      expect(wrapper.style.transform).toBe("translate(210px, 80px)"),
    );
  });

  it("opens the submenu below its row where neither side has room, and beside it again once one has", async () => {
    const root = document.documentElement;
    const width = vi.spyOn(root, "clientWidth", "get").mockReturnValue(400);
    vi.spyOn(root, "clientHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(240);
    render(<Harness />);
    const box = open();
    const surface = box.closest('[data-slot="popover-content"]') as HTMLElement;
    const apple = screen.getByRole("option", { name: "Apple" });
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 16, y: 20, width: 256, height: 300 }),
    );
    vi.spyOn(apple, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 21, y: 80, width: 246, height: 28 }),
    );
    key(box, "ArrowUp");
    const sub = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    const wrapper = sub.closest(
      "[data-radix-popper-content-wrapper]",
    ) as HTMLElement;
    await waitFor(() =>
      expect(wrapper.style.transform).toBe("translate(16px, 108px)"),
    );
    expect(sub.dataset.side).toBe("bottom");

    width.mockReturnValue(1000);
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
    });
    await waitFor(() => expect(sub.dataset.side).toBe("right"));
    expect(wrapper.style.transform).toBe("translate(272px, 80px)");
  });

  it("drops the submenu below its row on a narrowing resize, though PopoverContent caps its width to the room beside", async () => {
    const root = document.documentElement;
    const width = vi.spyOn(root, "clientWidth", "get").mockReturnValue(1000);
    vi.spyOn(root, "clientHeight", "get").mockReturnValue(800);
    // happy-dom lays nothing out, so stand in for PopoverContent's max-width:
    // the room right of the menu, less the right collision padding it hands
    // Radix; none where the submenu's look takes the cap off, as it does
    // beside the menu (part-css.ts reads the look).
    const { right: padding = 0 } = roundedEdgePadding(8);
    const uncapped = (el: HTMLElement) =>
      el.classList.contains(cls("orz-filter-menu-submenu-content")) &&
      partCascaded(el, "max-width") === "none";
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
      function (this: HTMLElement) {
        return uncapped(this)
          ? 240
          : Math.min(240, root.clientWidth - 272 - padding);
      },
    );
    render(<Harness />);
    const box = open();
    const surface = box.closest('[data-slot="popover-content"]') as HTMLElement;
    const apple = screen.getByRole("option", { name: "Apple" });
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 16, y: 20, width: 256, height: 300 }),
    );
    vi.spyOn(apple, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 21, y: 80, width: 246, height: 28 }),
    );
    key(box, "ArrowUp");
    const sub = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    await waitFor(() => expect(sub.dataset.side).toBe("right"));

    width.mockReturnValue(450);
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
    });
    await waitFor(() => expect(sub.dataset.side).toBe("bottom"));
  });

  it("enters with → only at the end of the query, and walks within the submenu", () => {
    const onHighlight = vi.fn();
    render(<Harness onHighlight={onHighlight} />);
    const box = open();
    fireEvent.change(box, { target: { value: "ap" } });
    expect(highlighted()).toBe("Apple");
    (box as HTMLInputElement).setSelectionRange(0, 0);
    key(box, "ArrowRight");
    expect(highlighted()).toBe("Apple");
    (box as HTMLInputElement).setSelectionRange(2, 2);
    key(box, "ArrowRight");
    expect(highlighted()).toBe("Gala");
    const parent = screen.getByRole("option", { name: "Apple" });
    expect(parent.hasAttribute("data-highlighted")).toBe(true);
    expect(parent.getAttribute("aria-selected")).toBe("false");
    key(box, "ArrowDown");
    expect(highlighted()).toBe("Fuji");
    // Crab is disabled, and the walk does not wrap or leave the submenu.
    key(box, "ArrowDown");
    expect(highlighted()).toBe("Fuji");
    key(box, "Home");
    expect(highlighted()).toBe("Gala");
    key(box, "End");
    expect(highlighted()).toBe("Fuji");
    key(box, "ArrowLeft");
    expect(highlighted()).toBe("Apple");
    expect(ids(onHighlight)).toEqual([
      "apple",
      "apple:gala",
      "apple:fuji",
      "apple:gala",
      "apple:fuji",
      "apple",
    ]);
  });

  // The menu starts at the right there: a row's › points left, and the submenu opens beside it.
  it("enters with ← and comes back with → where the menu is read from the right (UI-709)", async () => {
    document.body.style.direction = "rtl";
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(
      1000,
    );
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(240);
    render(<Harness />);
    const box = open() as HTMLInputElement;
    const surface = box.closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 400, y: 20, width: 256, height: 300 }),
    );
    fireEvent.change(box, { target: { value: "ap" } });
    expect(highlighted()).toBe("Apple");
    // The caret's first, until it stands at the end of the text.
    box.setSelectionRange(0, 0);
    key(box, "ArrowLeft");
    expect(highlighted()).toBe("Apple");
    box.setSelectionRange(2, 2);
    key(box, "ArrowRight");
    expect(highlighted()).toBe("Apple");
    key(box, "ArrowLeft");
    expect(highlighted()).toBe("Gala");
    const sub = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    await waitFor(() => expect(sub.dataset.side).toBe("left"));
    // At the end of a page that may be read the other way, with nothing to tell it.
    expect(sub.dir).toBe("rtl");
    key(box, "ArrowLeft");
    expect(highlighted()).toBe("Gala");
    key(box, "ArrowRight");
    expect(highlighted()).toBe("Apple");
  });

  it("goes back to the parent on Escape, and closes on the next", async () => {
    const onHighlight = vi.fn();
    render(<Harness onHighlight={onHighlight} />);
    const box = open();
    key(box, "ArrowUp");
    key(box, "ArrowRight");
    expect(highlighted()).toBe("Gala");
    key(box, "Escape");
    expect(highlighted()).toBe("Apple");
    expect(screen.getByRole("listbox", { name: "Fruit" })).toBeTruthy();
    key(box, "Escape");
    expect(screen.queryByRole("listbox", { name: "Fruit" })).toBeNull();
    expect(onHighlight.mock.calls.at(-1)?.[0]).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Pick" }),
      ),
    );
  });

  it("closes on Escape with the submenu open but the highlight in the list", () => {
    render(<Harness />);
    const box = open();
    key(box, "ArrowUp");
    expect(
      screen.getByRole("listbox", { name: "Apple varieties" }),
    ).toBeTruthy();
    key(box, "Escape");
    expect(screen.queryByRole("listbox", { name: "Fruit" })).toBeNull();
  });

  it("picks a submenu row with Enter or a click", () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    let box = open();
    key(box, "ArrowUp");
    key(box, "ArrowRight");
    key(box, "ArrowDown");
    key(box, "Enter");
    expect(onSelect).toHaveBeenLastCalledWith(VARIETIES.apple?.[1], PICKED);
    expect(screen.queryByRole("listbox")).toBeNull();

    box = open();
    key(box, "ArrowDown");
    expect(highlighted()).toBe("Plum");
    const damson = screen.getByRole("option", { name: "Damson" });
    expect(fireEvent.mouseDown(damson)).toBe(false);
    fireEvent.click(damson);
    expect(onSelect).toHaveBeenLastCalledWith(VARIETIES.plum?.[0], PICKED);
  });

  it("highlights submenu rows under the pointer, and leaving into the submenu reports no null", () => {
    const onHighlight = vi.fn();
    render(<Harness onHighlight={onHighlight} />);
    open();
    const apple = screen.getByRole("option", { name: "Apple" });
    fireEvent.pointerMove(apple);
    const fuji = screen.getByRole("option", { name: "Fuji" });
    fireEvent.pointerLeave(screen.getByRole("listbox", { name: "Fruit" }), {
      relatedTarget: fuji,
    });
    expect(highlighted()).toBe("Apple");
    fireEvent.pointerMove(fuji);
    expect(highlighted()).toBe("Fuji");
    // Back onto the parent row moves the highlight out of the submenu.
    fireEvent.pointerMove(apple);
    expect(highlighted()).toBe("Apple");
    fireEvent.pointerMove(fuji);
    const surface = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    fireEvent.pointerLeave(surface, { relatedTarget: document.body });
    expect(highlighted()).toBeUndefined();
    expect(ids(onHighlight)).toEqual([
      "apple",
      "apple:fuji",
      "apple",
      "apple:fuji",
      null,
    ]);
  });

  it("keeps the parent highlighted across rows crossed toward the submenu, for 300 ms", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const onHighlight = vi.fn();
    render(<Harness onHighlight={onHighlight} />);
    open();
    const apple = screen.getByRole("option", { name: "Apple" });
    const pear = screen.getByRole("option", { name: "Pear" });
    fireEvent.pointerMove(apple);
    const surface = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 200, y: 0, width: 150, height: 200 }),
    );

    fireEvent.pointerLeave(apple, {
      clientX: 100,
      clientY: 10,
      relatedTarget: pear,
    });
    fireEvent.pointerMove(pear, { clientX: 150, clientY: 30 });
    expect(highlighted()).toBe("Apple");
    // Off the triangle: the crossed row takes the highlight.
    fireEvent.pointerMove(pear, { clientX: 20, clientY: 40 });
    expect(highlighted()).toBe("Pear");

    fireEvent.pointerMove(apple);
    fireEvent.pointerLeave(apple, {
      clientX: 100,
      clientY: 10,
      relatedTarget: pear,
    });
    vi.advanceTimersByTime(301);
    fireEvent.pointerMove(pear, { clientX: 150, clientY: 30 });
    expect(highlighted()).toBe("Pear");
    expect(ids(onHighlight)).toEqual(["apple", "pear", "apple", "pear"]);
  });

  it("keeps the submenu across the menu's border it sits flush against, either way", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const onHighlight = vi.fn();
    render(<Harness onHighlight={onHighlight} />);
    const box = open();
    const menu = box.closest('[data-slot="popover-content"]') as HTMLElement;
    const list = screen.getByRole("listbox", { name: "Fruit" });
    const apple = screen.getByRole("option", { name: "Apple" });
    fireEvent.pointerEnter(list, { clientX: 100, clientY: 10 });
    fireEvent.pointerMove(apple, { clientX: 100, clientY: 10 });
    const sub = screen.getByRole("listbox", { name: "Apple varieties" });
    const surface = sub.closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 200, y: 0, width: 150, height: 200 }),
    );
    const gala = screen.getByRole("option", { name: "Gala" });

    // Out over the scrollbar, slower than the grace, then over the border.
    fireEvent.pointerLeave(apple, {
      clientX: 185,
      clientY: 10,
      relatedTarget: list,
    });
    vi.advanceTimersByTime(400);
    fireEvent.pointerLeave(list, {
      clientX: 199.5,
      clientY: 10,
      relatedTarget: menu,
    });
    fireEvent.pointerEnter(surface, { clientX: 200, clientY: 10 });
    fireEvent.pointerMove(gala, { clientX: 210, clientY: 10 });
    vi.advanceTimersByTime(400);
    expect(highlighted()).toBe("Gala");

    // Back over the border to the parent row.
    fireEvent.pointerLeave(surface, {
      clientX: 199.5,
      clientY: 10,
      relatedTarget: menu,
    });
    expect(highlighted()).toBe("Gala");
    fireEvent.pointerEnter(list, { clientX: 195, clientY: 10 });
    fireEvent.pointerMove(apple, { clientX: 195, clientY: 10 });
    vi.advanceTimersByTime(400);
    expect(highlighted()).toBe("Apple");
    expect(screen.getByRole("listbox", { name: "Apple varieties" })).toBe(sub);

    // Off the border to nowhere: the highlight goes once the grace is up.
    fireEvent.pointerLeave(list, {
      clientX: 199.5,
      clientY: 10,
      relatedTarget: menu,
    });
    act(() => vi.advanceTimersByTime(299));
    expect(highlighted()).toBe("Apple");
    act(() => vi.advanceTimersByTime(2));
    expect(highlighted()).toBeUndefined();
    expect(ids(onHighlight)).toEqual(["apple", "apple:gala", "apple", null]);
  });

  it("lets a pointer moving straight down the list take the next row", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    render(<Harness />);
    open();
    const apple = screen.getByRole("option", { name: "Apple" });
    const pear = screen.getByRole("option", { name: "Pear" });
    fireEvent.pointerMove(apple, { clientX: 100, clientY: 18 });
    const surface = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 200, y: 0, width: 150, height: 200 }),
    );
    fireEvent.pointerLeave(apple, {
      clientX: 100,
      clientY: 20,
      relatedTarget: pear,
    });
    // Inside the triangle's lower edge, but not heading for the submenu.
    fireEvent.pointerMove(pear, { clientX: 100, clientY: 22 });
    expect(highlighted()).toBe("Pear");
  });

  it("takes the direction a row was left in from the move before the leave", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    render(<Harness />);
    open();
    const apple = screen.getByRole("option", { name: "Apple" });
    const pear = screen.getByRole("option", { name: "Pear" });
    fireEvent.pointerMove(apple, { clientX: 98, clientY: 8 });
    const surface = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 200, y: 0, width: 150, height: 200 }),
    );
    // A browser fires the leave at the point of the move that crossed out,
    // and that move follows it with the same coordinates.
    fireEvent.pointerLeave(apple, {
      clientX: 100,
      clientY: 10,
      relatedTarget: pear,
    });
    fireEvent.pointerMove(pear, { clientX: 100, clientY: 10 });
    expect(highlighted()).toBe("Apple");
  });

  it("lets the crossed row take a pointer that left the row moving away from the submenu", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    render(<Harness />);
    open();
    const apple = screen.getByRole("option", { name: "Apple" });
    const pear = screen.getByRole("option", { name: "Pear" });
    fireEvent.pointerMove(apple, { clientX: 102, clientY: 18 });
    const surface = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 200, y: 0, width: 150, height: 200 }),
    );
    fireEvent.pointerLeave(apple, {
      clientX: 100,
      clientY: 20,
      relatedTarget: pear,
    });
    fireEvent.pointerMove(pear, { clientX: 100, clientY: 22 });
    expect(highlighted()).toBe("Pear");
  });

  it("keeps heading for the submenu through a sample with no sideways movement", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    render(<Harness />);
    open();
    const apple = screen.getByRole("option", { name: "Apple" });
    const pear = screen.getByRole("option", { name: "Pear" });
    fireEvent.pointerMove(apple);
    const surface = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 200, y: 0, width: 150, height: 200 }),
    );
    fireEvent.pointerLeave(apple, {
      clientX: 100,
      clientY: 10,
      relatedTarget: pear,
    });
    fireEvent.pointerMove(pear, { clientX: 140, clientY: 30 });
    fireEvent.pointerMove(pear, { clientX: 140, clientY: 32 });
    expect(highlighted()).toBe("Apple");
  });

  it("opens the submenu from the chevron, past the divider, without picking the row", () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    open();
    const chevron = (name: string) =>
      screen
        .getByRole("option", { name })
        .querySelector(
          '[data-slot="filter-menu-submenu-trigger"]',
        ) as HTMLElement | null;
    expect(chevron("Pear")).toBeNull();
    const apple = chevron("Apple") as HTMLElement;
    expect(
      apple.querySelector('[data-slot="filter-menu-submenu-divider"]'),
    ).not.toBeNull();
    // A tap: no hover moved the highlight first.
    fireEvent.click(apple);
    expect(highlighted()).toBe("Apple");
    expect(
      screen.getByRole("listbox", { name: "Apple varieties" }),
    ).toBeTruthy();
    fireEvent.click(apple);
    expect(
      screen.getByRole("listbox", { name: "Apple varieties" }),
    ).toBeTruthy();
    fireEvent.click(chevron("Plum") as HTMLElement);
    expect(
      screen.getByRole("listbox", { name: "Plum varieties" }),
    ).toBeTruthy();
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("option", { name: "Plum" }));
    expect(onSelect).toHaveBeenCalledWith(ROWS[2], PICKED);
  });

  it("keeps a split row's content and its check in its left half, the one that picks the row", () => {
    const view = render(<Harness selectedId="apple" />);
    const box = open();
    key(box, "ArrowDown");
    key(box, "ArrowUp");
    const apple = screen.getByRole("option", { name: "Apple" });
    expect(apple.hasAttribute("data-highlighted")).toBe(true);
    expect(apple.hasAttribute("data-split")).toBe(true);
    const action = apple.querySelector(
      '[data-slot="filter-menu-submenu-action"]',
    ) as HTMLElement;
    expect(apple.dataset.slot).toBe("filter-menu-row");
    // The chevron is the other half.
    expect(action.textContent).toBe("Apple");
    expect(action.querySelector("svg")).not.toBeNull();
    expect(
      action.contains(
        apple.querySelector('[data-slot="filter-menu-submenu-trigger"]'),
      ),
    ).toBe(false);
    view.unmount();
    // A row with no submenu has no halves: here the highlight rests on it.
    render(<Harness selectedId="pear" />);
    open();
    const pear = screen.getByRole("option", { name: "Pear" });
    expect(pear.hasAttribute("data-highlighted")).toBe(true);
    expect(pear.hasAttribute("data-split")).toBe(false);
    expect(
      pear.querySelector('[data-slot="filter-menu-submenu-action"]'),
    ).toBeNull();
  });

  it("opens the submenu of a row the highlight rests on once the pointer hovers it", () => {
    render(<Harness selectedId="apple" />);
    open();
    expect(
      screen.queryByRole("listbox", { name: "Apple varieties" }),
    ).toBeNull();
    fireEvent.pointerMove(screen.getByRole("option", { name: "Apple" }));
    expect(
      screen.getByRole("listbox", { name: "Apple varieties" }),
    ).toBeTruthy();
  });

  it("opens a submenu only for a highlight the user moved", () => {
    render(<Harness selectedId="apple" />);
    open();
    expect(highlighted()).toBe("Apple");
    expect(
      screen.queryByRole("listbox", { name: "Apple varieties" }),
    ).toBeNull();
    key(screen.getByRole("combobox"), "ArrowRight");
    expect(highlighted()).toBe("Gala");
  });

  it("keeps the highlight across the gap, and drops it when the pointer never arrives", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const onHighlight = vi.fn();
    render(<Harness onHighlight={onHighlight} />);
    open();
    const apple = screen.getByRole("option", { name: "Apple" });
    const list = screen.getByRole("listbox", { name: "Fruit" });
    fireEvent.pointerEnter(list);
    fireEvent.pointerMove(apple);
    const surface = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 200, y: 0, width: 150, height: 200 }),
    );
    // Out of the row and the list at once, into the gap before the submenu.
    fireEvent.pointerLeave(apple, {
      clientX: 190,
      clientY: 20,
      relatedTarget: document.body,
    });
    expect(highlighted()).toBe("Apple");
    act(() => vi.advanceTimersByTime(300));
    expect(highlighted()).toBeUndefined();
    expect(ids(onHighlight)).toEqual(["apple", null]);
  });
});

describe('FilterMenu submenus, openSubmenuOn="click"', () => {
  const chevron = (name: string) =>
    screen
      .getByRole("option", { name })
      .querySelector(
        '[data-slot="filter-menu-submenu-trigger"]',
      ) as HTMLElement;
  const submenu = (name: string) =>
    screen.queryByRole("listbox", { name: `${name} varieties` });

  it("opens none for a highlight, by pointer or keys", () => {
    render(<Harness openSubmenuOn="click" />);
    const box = open();
    fireEvent.pointerMove(screen.getByRole("option", { name: "Apple" }));
    expect(highlighted()).toBe("Apple");
    expect(submenu("Apple")).toBeNull();
    key(box, "ArrowDown");
    key(box, "ArrowUp");
    expect(highlighted()).toBe("Apple");
    expect(submenu("Apple")).toBeNull();
    expect(
      screen
        .getByRole("option", { name: "Apple" })
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("opens one from its chevron, and closes it once the highlight moves to another row", () => {
    const onSelect = vi.fn();
    render(<Harness openSubmenuOn="click" onSelect={onSelect} />);
    open();
    fireEvent.pointerMove(screen.getByRole("option", { name: "Apple" }));
    fireEvent.click(chevron("Apple"));
    expect(submenu("Apple")).not.toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.pointerMove(screen.getByRole("option", { name: "Pear" }));
    expect(submenu("Apple")).toBeNull();
    // Back on the row, its chevron opens it again; a highlight alone does not.
    fireEvent.pointerMove(screen.getByRole("option", { name: "Apple" }));
    expect(submenu("Apple")).toBeNull();
    fireEvent.click(chevron("Apple"));
    expect(submenu("Apple")).not.toBeNull();
  });

  it("opens one with → at the end of the query, and closes it with ←", () => {
    render(<Harness openSubmenuOn="click" />);
    const box = open();
    key(box, "ArrowUp");
    expect(highlighted()).toBe("Apple");
    key(box, "ArrowRight");
    expect(highlighted()).toBe("Gala");
    expect(submenu("Apple")).not.toBeNull();
    key(box, "ArrowLeft");
    expect(highlighted()).toBe("Apple");
    expect(submenu("Apple")).toBeNull();
  });

  it("picks the row from the rest of it", () => {
    const onSelect = vi.fn();
    render(<Harness openSubmenuOn="click" onSelect={onSelect} />);
    open();
    fireEvent.click(screen.getByRole("option", { name: "Apple" }));
    expect(onSelect).toHaveBeenCalledWith(ROWS[0], PICKED);
  });

  it("gives the chevron a hover look of its own, which the default leaves alone", () => {
    const fill = (el: Element, hover = false) =>
      partCascaded(el, "background-color", { hover });
    const byClick = render(<Harness openSubmenuOn="click" />);
    open();
    expect(fill(chevron("Apple"))).toBeUndefined();
    expect(fill(chevron("Apple"), true)).toBe("var(--orz-menu-row-lit)");
    // As tall as its row, as wide as it on touch.
    expect(partCascaded(chevron("Apple"), "align-self")).toBe("stretch");
    expect(partCascaded(chevron("Apple"), "margin-top")).toBeUndefined();
    expect(partCascaded(chevron("Apple"), "width", { touch: true })).toMatch(
      /^var\(--orz-spacing-touch\b/,
    );
    // Held while its submenu is open, the pointer on it or not.
    fireEvent.click(chevron("Apple"));
    expect(
      screen
        .getByRole("option", { name: "Apple" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    for (const hover of [false, true])
      expect(fill(chevron("Apple"), hover)).toBe("var(--orz-menu-row-held)");
    expect(partCascaded(chevron("Apple"), "--tw-shadow")).toBe(
      "var(--orz-shadow-pressed)",
    );
    byClick.unmount();
    render(<Harness />);
    open();
    expect(fill(chevron("Apple"), true)).toBeUndefined();
    expect(partCascaded(chevron("Apple"), "width", { touch: true })).toBe(
      "1.625rem",
    );
  });
});

/**
 * What draws a surface's edge and depth, from its look and the caller's classes on it: its
 * shadow, its ring and its border; a border taken off is no edge.
 */
const frame = (el: Element | null) => {
  if (el === null) throw new Error("no surface");
  const border = partCascaded(el, "border-width");
  return {
    shadow: partCascaded(el, "--tw-shadow"),
    ring: partCascaded(el, "--tw-ring-shadow"),
    ringColor: partCascaded(el, "--tw-ring-color"),
    border: border === undefined || /^0(px)?$/.test(border) ? "none" : border,
  };
};

describe("FilterMenu's frame", () => {
  it("is a menu's, as DropdownMenu draws its menu and its submenu", async () => {
    const menus = render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuSub open>
            <DropdownMenuSubTrigger>Sort by</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Updated</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await menus.findByRole("menuitem", { name: "Updated" });
    const expected = {
      menu: frame(
        document.querySelector('[data-slot="dropdown-menu-content"]'),
      ),
      sub: frame(
        document.querySelector('[data-slot="dropdown-menu-sub-content"]'),
      ),
    };
    expect(expected.menu.shadow).toBe("var(--orz-shadow-overlay)");
    expect(expected.sub.shadow).toBe("var(--orz-shadow-overlay)");
    menus.unmount();
    render(<Harness />);
    const box = open();
    key(box, "ArrowUp");
    const submenu = screen
      .getByRole("listbox", { name: "Apple varieties" })
      .closest('[data-slot="popover-content"]');
    expect({
      menu: frame(box.closest('[data-slot="popover-content"]')),
      sub: frame(submenu),
    }).toEqual(expected);
  });
});

describe("FilterMenu submenus in another window (UI-466)", () => {
  afterEach(closeWindows);

  it("opens the submenu below its row where that window has room on neither side", async () => {
    // This window has room beside the menu; that one, 400 across, has none.
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(
      1000,
    );
    const other = openWindow();
    const root = other.documentElement;
    vi.spyOn(root, "clientWidth", "get").mockReturnValue(400);
    vi.spyOn(root, "clientHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(240);
    renderThere(other, <Harness />);
    const named = (role: string, name: string) =>
      [...other.querySelectorAll<HTMLElement>(`[role=${role}]`)].find(
        (el) =>
          (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
      ) as HTMLElement;
    fireEvent.click(
      [...other.querySelectorAll("button")].find(
        (el) => el.textContent === "Pick",
      ) as HTMLElement,
    );
    const box = named("combobox", "Filter fruit");
    const surface = box.closest('[data-slot="popover-content"]') as HTMLElement;
    vi.spyOn(surface, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 16, y: 20, width: 256, height: 300 }),
    );
    vi.spyOn(named("option", "Apple"), "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 21, y: 80, width: 246, height: 28 }),
    );

    key(box, "ArrowUp");

    const sub = named("listbox", "Apple varieties").closest(
      '[data-slot="popover-content"]',
    ) as HTMLElement;
    await waitFor(() => expect(sub.dataset.side).toBe("bottom"));
  });
});
