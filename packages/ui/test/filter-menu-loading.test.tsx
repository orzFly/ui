import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { readPart } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";

interface Issue {
  id: string;
  label: string;
}

const ISSUES: Issue[] = [
  { id: "812", label: "Board columns lose their scroll" },
  { id: "809", label: "Remove the footer popover" },
];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A ref picker whose candidates come from a server, `rows` once they are in. */
function picker({
  query = "",
  rows = [] as Issue[],
  loading = false,
  loadingLabel,
  onSelect = () => {},
  multiple = false,
}: {
  query?: string;
  rows?: Issue[];
  loading?: boolean;
  loadingLabel?: string;
  onSelect?: (row: Issue) => void;
  multiple?: boolean;
}) {
  const common = {
    query,
    onQueryChange: () => {},
    sections: [{ id: "issues", rows }],
    renderRow: (row: Issue) => row.label,
    onSelect,
    inputLabel: "Filter issues",
    listLabel: "Issues",
    empty: () => "No matching issues",
    loading,
    loadingLabel,
    children: <button type="button">Reference</button>,
  };
  return multiple ? (
    <FilterMenu {...common} selection="multiple" selectedIds={[]} />
  ) : (
    <FilterMenu {...common} />
  );
}

function open() {
  fireEvent.click(screen.getByRole("button", { name: "Reference" }));
  return screen.getByRole("combobox", { name: "Filter issues" });
}

const list = () =>
  within(screen.getByRole("dialog", { name: "Issues" })).getByRole("listbox");
const placeholder = () =>
  list().querySelector<HTMLElement>("[data-slot=filter-menu-loading]");
const placeholderRows = () => [
  ...(placeholder()?.querySelectorAll<HTMLElement>(
    "[data-slot=delayed-skeleton] > div",
  ) ?? []),
];
const options = () =>
  screen.queryAllByRole("option").map((el) => el.textContent);
const said = () =>
  screen
    .queryAllByRole("status")
    .map((el) => el.textContent)
    .join("");

describe("FilterMenu while its rows are on their way", () => {
  it("draws placeholder rows in place of the empty state, the list busy", () => {
    const { rerender } = render(picker({ loading: true }));
    open();
    expect(list().getAttribute("aria-busy")).toBe("true");
    expect(options()).toEqual([]);
    expect(list().textContent).not.toContain("No matching issues");
    expect(placeholderRows()).toHaveLength(3);
    // Waiting as a DelayedSkeleton does, hidden from assistive technology.
    const wait = placeholder()?.querySelector("[data-slot=delayed-skeleton]");
    expect(wait?.getAttribute("aria-hidden")).toBe("true");
    // The delay is the look's (skeleton.css).
    expect(wait?.classList).toContain("orz-delayed-skeleton");
    // In the list, where a screen reader walking it finds the rows, the words say why there are none.
    expect(placeholder()?.textContent).toBe("Loading…");
    expect(placeholder()?.getAttribute("role")).toBe("presentation");

    rerender(picker({ loading: false }));
    expect(list().hasAttribute("aria-busy")).toBe(false);
    expect(placeholder()).toBeNull();
    expect(list().textContent).toContain("No matching issues");
  });

  it("draws the placeholder rows after the rows already in", () => {
    render(picker({ rows: ISSUES, loading: true }));
    open();
    expect(options()).toEqual(ISSUES.map((issue) => issue.label));
    expect(list().lastElementChild).toBe(placeholder());
  });

  it("sizes a placeholder row as a row of text is sized", () => {
    /** What sizes a row, under either pointer, and the room after its words. */
    const sizing = (el: HTMLElement) =>
      [false, true].flatMap((touch) =>
        [
          "min-height",
          "padding-top",
          "padding-bottom",
          "padding-right",
          "font-size",
          "line-height",
        ].map((property) => [
          property,
          touch,
          partCascaded(el, property, { touch }),
        ]),
      );
    const widths: (string | undefined)[] = [];
    for (const multiple of [false, true]) {
      const { unmount } = render(
        picker({ rows: ISSUES, loading: true, multiple }),
      );
      open();
      const option = screen.getAllByRole("option")[0] as HTMLElement;
      expect(partCascaded(option, "min-height")).toMatch(
        /^var\(--orz-spacing-row\b/,
      );
      expect(placeholderRows()).toHaveLength(3);
      for (const row of placeholderRows()) {
        expect(readPart(row, "filter-menu-placeholder")).toEqual({});
        expect(sizing(row)).toEqual(sizing(option));
        // The bar stands on a line of the row's own text, as tall as the words.
        const line = row.firstElementChild as HTMLElement;
        expect(partCascaded(line, "height")).toBe("1lh");
        const bar = line.querySelector("[data-slot=skeleton]") as HTMLElement;
        expect(bar).not.toBeNull();
        expect(partCascaded(bar, "height")).toBe(".75rem");
        widths.push(partCascaded(bar, "width"));
      }
      unmount();
    }
    // Three widths, so the wait reads as words rather than a grid.
    expect(widths).toEqual(["60%", "40%", "50%", "60%", "40%", "50%"]);
  });

  it("keeps the keys on the rows that are in", () => {
    const onSelect = vi.fn();
    const { rerender } = render(picker({ loading: true, onSelect }));
    const box = open();
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(box.hasAttribute("aria-activedescendant")).toBe(false);
    rerender(picker({ rows: ISSUES, loading: true, onSelect }));
    fireEvent.keyDown(box, { key: "End" });
    const id = box.getAttribute("aria-activedescendant");
    expect(id && document.getElementById(id)?.textContent).toBe(
      ISSUES[1]?.label,
    );
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(box.getAttribute("aria-activedescendant")).toBe(id);
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(ISSUES[1], expect.anything());
  });

  it("tells a screen reader the rows are coming, then how many came", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { rerender } = render(
      picker({ loading: true, loadingLabel: "Looking up issues" }),
    );
    const box = open();
    act(() => vi.advanceTimersByTime(1000));
    expect(said()).toBe("");
    fireEvent.change(box, { target: { value: "8" } });
    rerender(
      picker({ query: "8", loading: true, loadingLabel: "Looking up issues" }),
    );
    act(() => vi.advanceTimersByTime(500));
    expect(said()).toBe("Looking up issues");
    expect(placeholder()?.textContent).toBe("Looking up issues");
    rerender(
      picker({ query: "8", rows: ISSUES, loadingLabel: "Looking up issues" }),
    );
    act(() => vi.advanceTimersByTime(500));
    expect(said()).toBe("2 results");
  });

  it("speaks the empty state's words once a search came back with nothing", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { rerender } = render(picker({ loading: true }));
    fireEvent.change(open(), { target: { value: "x" } });
    rerender(picker({ query: "x", loading: true }));
    act(() => vi.advanceTimersByTime(500));
    expect(said()).toBe("Loading…");
    rerender(picker({ query: "x" }));
    act(() => vi.advanceTimersByTime(500));
    expect(said()).toBe("No matching issues");
  });

  it("draws the placeholder rows in a phone's sheet", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query !== POINTER_FINE && query !== MD_UP,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    render(picker({ loading: true }));
    const trigger = screen.getByRole("button", { name: "Reference" });
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "touch" });
    fireEvent.click(trigger);
    const sheet = screen.getByRole("dialog");
    expect(sheet.getAttribute("data-form")).toBe("sheet");
    expect(sheet.contains(list())).toBe(true);
    expect(list().getAttribute("aria-busy")).toBe("true");
    expect(placeholderRows()).toHaveLength(3);
    for (const row of placeholderRows()) {
      expect(partCascaded(row, "min-height", { touch: true })).toMatch(
        /^var\(--orz-spacing-touch\b/,
      );
    }
  });
});
