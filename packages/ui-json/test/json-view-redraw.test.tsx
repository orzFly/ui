// Which rows a toggle draws again. A row draws its chevron and its ⋯ icon each time it is
// drawn, so counting the icons' renders counts the rows drawn.
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const drawn = vi.hoisted(() => ({ chevron: 0, more: 0, bar: 0 }));
// Every icon is a blank one: reading the library's own thousands took a second of each run.
vi.mock("lucide-react", () => {
  const counted = (name: keyof typeof drawn) => () => {
    drawn[name]++;
    return <svg aria-hidden />;
  };
  const Blank = () => <svg aria-hidden />;
  const icons: Record<PropertyKey, unknown> = {
    ChevronRightIcon: counted("chevron"),
    MoreHorizontalIcon: counted("more"),
    ChevronsDownUpIcon: counted("bar"),
  };
  return new Proxy(icons, {
    has: () => true,
    // What a module resolves to is asked whether it is a promise.
    get: (own, name) => own[name] ?? (name === "then" ? undefined : Blank),
  });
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
  // Under wrap a row is measured by its `offsetHeight`: at happy-dom's 0 each, hundreds of rows fit in the
  // window, and drawing them took this file 12 seconds (UI-729).
  for (const measure of ["clientHeight", "offsetHeight"] as const)
    vi.spyOn(HTMLElement.prototype, measure, "get").mockImplementation(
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
  expect(drawn).toMatchObject({ chevron: 1, more: 0 });

  // Opening it again draws it and the three rows it brings back, and nothing else.
  drawn.chevron = 0;
  fireEvent.click(chevronOf("$.first"));
  expect(document.querySelectorAll("[data-row]")).toHaveLength(rows);
  expect(drawn).toMatchObject({ chevron: 2, more: 3 });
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

it("moves the selection without a style written over the rows outside it", async () => {
  // Rows of different widths, so the selection's right edge moves with it.
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(
    function (this: HTMLElement) {
      const height = this.getAttribute("role") === "tree" ? 600 : 22;
      const right = this.hasAttribute("data-end")
        ? 100 + 10 * (this.textContent ?? "").length
        : 800;
      return { ...rect(height), right, width: right } as DOMRect;
    },
  );
  render(<JsonView value={value} defaultSelection={null} />);
  const tree = document.querySelector("[role='tree']") as HTMLElement;
  fireEvent.keyDown(tree, { key: "ArrowDown" });

  const wrote: Element[] = [];
  const observer = new MutationObserver((records) => {
    for (const { target } of records) wrote.push(target as Element);
  });
  observer.observe(document.body, {
    subtree: true,
    attributeFilter: ["style"],
  });
  const edges = new Set<string>();
  for (let i = 0; i < 6; i++) {
    fireEvent.keyDown(tree, { key: "ArrowDown" });
    const picked = tree.querySelector("[data-selected] .orz-json-view-content");
    edges.add((picked as HTMLElement).style.minWidth);
  }
  await new Promise((done) => setTimeout(done));
  observer.disconnect();

  expect(wrote.length).toBeGreaterThan(0);
  for (const element of wrote) {
    expect(element.querySelectorAll("[data-row]")).toHaveLength(0);
  }
  // The edge did move with the selection.
  expect(edges.size).toBeGreaterThan(1);
});

// A Toolbar drawn again measures itself: it took a third of every frame of a scroll (UI-675).
it("leaves its bar alone while the rows scroll, or the selection moves", () => {
  render(<JsonView value={Array.from({ length: 500 }, (_, i) => i)} />);
  const tree = document.querySelector("[role='tree']") as HTMLElement;
  const first = document.querySelector("[data-row='node']")?.id;
  drawn.bar = 0;
  tree.scrollTop = 4000;
  fireEvent.scroll(tree);
  expect(document.querySelector("[data-row='node']")?.id).not.toBe(first);
  fireEvent.keyDown(tree, { key: "ArrowDown" });
  expect(document.querySelector("[data-selected]")).not.toBeNull();
  expect(drawn.bar).toBe(0);
  // Its commands still act on the view as it is by now.
  const wrap = document.querySelector("[aria-label='Wrap lines']") as Element;
  for (const pressed of ["true", "false"]) {
    fireEvent.click(wrap);
    expect(wrap.getAttribute("aria-pressed")).toBe(pressed);
  }
});
