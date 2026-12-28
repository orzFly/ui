import { act, fireEvent, render, screen } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { DropdownMenuItem } from "../src/components/dropdown-menu.tsx";
import {
  Tree,
  TreeCount,
  TreeItem,
  TreeLabel,
} from "../src/components/tree.tsx";
import type { TreeNode } from "../src/lib/tree-rows.ts";
import {
  type PartQuery,
  partCascaded,
  partDeclaration,
  px,
} from "./part-css.ts";

// What the tree's look draws for the states a row toggles, read from its CSS (tree.css,
// tree.base.css) through the cascade.

interface Node extends TreeNode<Node> {
  name: string;
}

const n = (id: string, children?: Node[]): Node => ({ id, name: id, children });

// a
//   a1
// b
const ITEMS: Node[] = [n("a", [n("a1")]), n("b")];

function tree(props: Partial<React.ComponentProps<typeof Tree<Node>>> = {}) {
  return render(
    <Tree aria-label="Files" items={ITEMS} defaultExpanded={["a"]} {...props}>
      {(item) => (
        <TreeItem href={`#${item.id}`}>
          <svg data-testid={`icon-${item.id}`} />
          <TreeLabel>{item.name}</TreeLabel>
          {item.children && <TreeCount>{item.children.length}</TreeCount>}
        </TreeItem>
      )}
    </Tree>,
  );
}

const item = (name: string) => screen.getByRole("treeitem", { name });
const rowOf = (name: string) =>
  item(name).closest("[data-slot=tree-row]") as HTMLElement;
const labelOf = (name: string) =>
  item(name).querySelector("[data-slot=tree-label]") as HTMLElement;
const root = () => screen.getByRole("tree");
const slotIn = (el: Element, slot: string) =>
  el.querySelector(`[data-slot=${slot}]`) as HTMLElement;

/**
 * `property` of `el` in px, its variables read from `el`'s inline style (a row's
 * `--orz-tree-level`), the cascade on it, then the tree's root, where the base declares the indent's.
 */
function treePx(el: Element, property: string, query: PartQuery = {}) {
  const value = partCascaded(el, property, query);
  if (value === undefined) throw new Error(`nothing sets ${property}`);
  const read = (name: string): string | undefined =>
    (el as HTMLElement).style.getPropertyValue(name) ||
    partCascaded(el, name, query) ||
    partCascaded(root(), name, query);
  return px(value, read);
}

describe("a Tree's rows", () => {
  it("indent a level a step further, past an inset, on touch the touch spacing tall", () => {
    tree();
    expect(treePx(rowOf("a 1"), "padding-left")).toBe(8);
    expect(treePx(rowOf("a1"), "padding-left")).toBe(8 + 16);
    expect(treePx(rowOf("a1"), "padding-left", { touch: true })).toBe(8 + 24);
    expect(treePx(rowOf("a 1"), "min-height")).toBe(30);
    expect(treePx(rowOf("a 1"), "min-height", { touch: true })).toBe(36);
    // Not virtual: a row grows with what it holds.
    expect(partCascaded(rowOf("a 1"), "height")).toBeUndefined();
  });

  it("point a closed toggle into the row from the right too, and draw the guides from there (UI-709)", () => {
    const { container } = tree();
    const guide = slotIn(rowOf("a1"), "tree-guide");
    expect(guide.style.getPropertyValue("inset-inline-start")).toMatch(/^calc/);
    const turn = () =>
      partCascaded(slotIn(rowOf("a 1"), "tree-chevron"), "rotate");
    fireEvent.keyDown(item("a 1"), { key: "ArrowLeft" });
    expect(turn()).toBeUndefined();
    container.dir = "rtl";
    expect(turn()).toBe("180deg");
    fireEvent.keyDown(item("a 1"), { key: "ArrowRight" });
    expect(turn()).toBe("90deg");
  });

  it("are exactly a row tall in a virtual tree, as its gaps are", () => {
    tree({ virtualize: true });
    expect(root().hasAttribute("data-virtual")).toBe(true);
    expect(treePx(rowOf("a 1"), "height")).toBe(30);
    expect(treePx(rowOf("a 1"), "height", { touch: true })).toBe(36);
  });

  // A virtual tree's row cannot grow: in the flow its toggle, its item and its ⋯ stood one under
  // another, over the rows below. The item is a line as well, or its label, a span, clips nothing
  // and a long name runs under the ⋯.
  it.each(["auto", true] as const)(
    "are each a line of their parts with the look off, virtualize %s",
    (virtualize) => {
      tree({ virtualize });
      for (const line of [rowOf("a 1"), item("a 1")])
        expect(partDeclaration(line, "display")).toMatchObject({
          value: "flex",
          layer: "orz.base",
        });
    },
  );

  it("quiet a cut row's name and fade its icons, and leave the rest", () => {
    tree({ onMove: vi.fn() });
    act(() => item("b").focus());
    fireEvent.keyDown(item("b"), { key: "x", ctrlKey: true });
    expect(rowOf("b").hasAttribute("data-cut")).toBe(true);
    expect(partCascaded(labelOf("b"), "color")).toBe(
      "var(--orz-muted-foreground)",
    );
    expect(partCascaded(screen.getByTestId("icon-b"), "opacity")).toBe(".5");
    expect(partCascaded(labelOf("a1"), "color")).toBeUndefined();
    expect(
      partCascaded(screen.getByTestId("icon-a1"), "opacity"),
    ).toBeUndefined();
  });

  it("hide the name under the rename field", () => {
    tree({ onRename: vi.fn() });
    fireEvent.keyDown(item("b"), { key: "F2" });
    expect(rowOf("b").hasAttribute("data-renaming")).toBe(true);
    expect(partCascaded(labelOf("b"), "visibility")).toBe("hidden");
    expect(partCascaded(labelOf("a1"), "visibility")).toBeUndefined();
  });
});

describe("a selectable Tree's icons", () => {
  it("give way to the checkbox on a selected row, and on every row on touch once one is", () => {
    tree({ selectable: true, defaultSelected: ["b"] });
    expect(
      rowOf("b")
        .querySelector("[data-slot=tree-select]")
        ?.hasAttribute("data-placed"),
    ).toBe(true);
    expect(root().hasAttribute("data-selecting")).toBe(true);
    expect(partCascaded(screen.getByTestId("icon-b"), "visibility")).toBe(
      "hidden",
    );
    // The name stays.
    expect(partCascaded(labelOf("b"), "visibility")).toBeUndefined();
    expect(
      partCascaded(screen.getByTestId("icon-a1"), "visibility"),
    ).toBeUndefined();
    expect(
      partCascaded(screen.getByTestId("icon-a1"), "visibility", {
        touch: true,
      }),
    ).toBe("hidden");
  });

  it("stay while nothing is selected", () => {
    tree({ selectable: true });
    expect(root().hasAttribute("data-selecting")).toBe(false);
    expect(
      partCascaded(screen.getByTestId("icon-b"), "visibility", { touch: true }),
    ).toBeUndefined();
  });
});

describe("a Tree row's ⋯", () => {
  const menu = () => <DropdownMenuItem>Open</DropdownMenuItem>;
  // Named by the row's label.
  const button = (label: string) =>
    screen.getByRole("button", { name: `Actions for ${label}` });

  it("keeps its column empty but on the current row, under the pointer and on touch", () => {
    tree({ menu, current: "a" });
    expect(partCascaded(button("b"), "visibility")).toBe("hidden");
    expect(partCascaded(button("b"), "visibility", { hover: true })).toBe(
      "visible",
    );
    expect(partCascaded(button("b"), "visibility", { touch: true })).toBe(
      "visible",
    );
    expect(partCascaded(button("a"), "visibility")).toBe("visible");
    button("a1").setAttribute("aria-expanded", "true");
    expect(partCascaded(button("a1"), "visibility")).toBe("visible");
  });

  it("is never drawn while its row is renamed", () => {
    tree({ menu, current: "b", onRename: vi.fn() });
    fireEvent.keyDown(item("b"), { key: "F2" });
    expect(rowOf("b").hasAttribute("data-renaming")).toBe(true);
    for (const query of [{}, { hover: true }, { touch: true }])
      expect(partCascaded(button("b"), "visibility", query)).toBe("hidden");
  });
});

describe("a Tree's rename field", () => {
  it("is the row's xs control tall, on touch a field's height", () => {
    tree({ onRename: vi.fn() });
    fireEvent.keyDown(item("b"), { key: "F2" });
    const field = document.querySelector(
      "[data-slot=tree-rename]",
    ) as HTMLElement;
    expect(treePx(field, "height")).toBe(22);
    expect(treePx(field, "height", { touch: true })).toBe(32);
  });
});
