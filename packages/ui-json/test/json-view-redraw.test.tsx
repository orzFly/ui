// Which rows a toggle draws again. A row draws its chevron and its ⋯ icon each time it is
// drawn, so counting the icons' renders counts the rows drawn.
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const drawn = vi.hoisted(() => ({ chevron: 0, more: 0 }));
vi.mock("lucide-react", async (importOriginal) => {
  const icons = await importOriginal<typeof import("lucide-react")>();
  const counted =
    (Icon: typeof icons.ChevronRightIcon, name: keyof typeof drawn) =>
    (props: Parameters<typeof Icon>[0]) => {
      drawn[name]++;
      return <Icon {...props} />;
    };
  return {
    ...icons,
    ChevronRightIcon: counted(icons.ChevronRightIcon, "chevron"),
    MoreHorizontalIcon: counted(icons.MoreHorizontalIcon, "more"),
  };
});

import { JsonView } from "../src/json-view.tsx";

const rect = (height: number) =>
  ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 800,
    bottom: height,
    width: 800,
    height,
    toJSON() {},
  }) as DOMRect;

beforeEach(() => {
  // happy-dom lays nothing out: give the tree a viewport and the probe a row.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return rect(this.getAttribute("role") === "tree" ? 600 : 22);
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.getAttribute("role") === "tree" ? 600 : 22;
    },
  );
});

afterEach(() => vi.restoreAllMocks());

const value = {
  first: { a: 1, b: { c: 2 } },
  second: [1, { d: 3 }],
  third: { e: { f: 4 } },
  fourth: "x",
};

const chevronOf = (path: string) =>
  document.querySelector(`[data-path='${path}'] [data-chevron]`) as Element;

it("draws again only the row a toggle changes, and the rows it brings in", () => {
  render(<JsonView value={value} />);
  const rows = document.querySelectorAll("[data-row]").length;
  expect(rows).toBeGreaterThan(8);
  drawn.chevron = 0;
  drawn.more = 0;

  // Closing the first container moves every row below it up, and draws none of them again.
  fireEvent.click(chevronOf("$.first"));
  expect(document.querySelector("[data-path='$.first.a']")).toBeNull();
  expect(drawn).toEqual({ chevron: 1, more: 0 });

  // Opening it again draws it and the three rows it brings back, and nothing else.
  drawn.chevron = 0;
  fireEvent.click(chevronOf("$.first"));
  expect(document.querySelectorAll("[data-row]")).toHaveLength(rows);
  expect(drawn).toEqual({ chevron: 2, more: 3 });
});

it("draws no row again that is only selected, or no longer", () => {
  const { rerender } = render(<JsonView value={value} />);
  drawn.chevron = 0;
  for (const selection of [
    { type: "value", path: "$.second" },
    { type: "key", path: "$.third" },
    null,
  ] as const) {
    rerender(<JsonView value={value} selection={selection} />);
    const selected = document.querySelectorAll("[data-row][data-selected]");
    expect(selected.length > 0).toBe(selection !== null);
  }
  expect(drawn.chevron).toBe(0);
});
