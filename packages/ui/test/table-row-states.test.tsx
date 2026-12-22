import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "../src/components/table.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

// A table's rows take a list box's states (list-states.test.tsx): the current row the fill and
// tick, a selected one only the bar. What a row draws is read from its CSS (part-css.ts) and
// held to the classes it was written in; each case renders a table of its own, as happy-dom
// keeps a selector's match after an ancestor changes.

type RowProps = React.ComponentProps<typeof TableRow>;

/** A table with one row of two cells, the row given `props`, in a prose table with `prose`. */
function row(props: RowProps = {}, { prose = false } = {}) {
  const { container } = render(
    <Table variant={prose ? "prose" : "data"}>
      <TableBody>
        <TableRow {...props}>
          <TableCell>Ready</TableCell>
          <TableCell>1.0.0</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
  const tr = container.querySelector("tr");
  if (tr === null) throw new Error("no row");
  return { tr, first: tr.cells[0] as Element, second: tr.cells[1] as Element };
}

const SELECTED = { "data-state": "selected" } as RowProps;
const CURRENT = { "aria-current": "true" } as RowProps;
const PICK_CUE = { pseudo: "::before" } as const;

describe("a table row's states", () => {
  // A current row draws as that even when it is selected too: two looks on
  // one row would fight over its fill and its cue.
  // The cue goes on the row's first cell, which reads the row's mark (--table-cue) rather than
  // its state (UI-508).
  it("draws a selected row only when it is not the current one", () => {
    const picked = row(SELECTED);
    expect(partCascaded(picked.tr, "--table-cue")).toBe("picked");
    // Only the pick cue's bar, a layer over the first cell, no fill and no tick.
    expect(partCascaded(picked.first, "background-image", PICK_CUE)).toBe(
      drawn("table-cell", "before:pick-cue", "background-image", {
        pseudo: "::before",
      }),
    );
    expect(partCascaded(picked.first, "position")).toBe("relative");
    for (const [property, cls] of [
      ["position", "before:absolute"],
      ["pointer-events", "before:pointer-events-none"],
      ["inset", "before:inset-[-1px_0_0]"],
    ] as const)
      expect(partCascaded(picked.first, property, PICK_CUE), property).toBe(
        drawn("table-cell", cls, property, { pseudo: "::before" }),
      );
    expect(partCascaded(picked.first, "background-image")).toBeUndefined();
    expect(partCascaded(picked.tr, "background-color")).toBeUndefined();
    // On the first cell alone.
    expect(
      partCascaded(picked.second, "background-image", PICK_CUE),
    ).toBeUndefined();

    const both = row({ ...SELECTED, ...CURRENT });
    expect(partCascaded(both.tr, "--table-cue")).toBe("current");
    expect(
      partCascaded(both.first, "background-image", PICK_CUE),
    ).toBeUndefined();
    expect(partCascaded(both.first, "background-image")).toBe(
      drawn("table-cell", "state-cue", "background-image"),
    );
    expect(partCascaded(both.tr, "background-color")).toBe(
      drawn("table-row", "bg-accent", "background-color"),
    );
  });

  it("gives the current row the fill and tick flush in the grid", () => {
    const current = row(CURRENT);
    expect(readPart(current.tr, "table-row")).toEqual({});
    expect(partCascaded(current.tr, "--table-cue")).toBe("current");
    // The fill under the pointer too.
    for (const hover of [false, true])
      expect(
        partCascaded(current.tr, "background-color", { hover }),
        `${hover}`,
      ).toBe(drawn("table-row", "bg-accent", "background-color"));
    expect(partCascaded(current.tr, "color")).toBe(
      drawn("table-row", "text-accent-foreground", "color"),
    );
    expect(partCascaded(current.first, "background-image")).toBe(
      drawn("table-cell", "state-cue", "background-image"),
    );
    expect(partCascaded(current.second, "background-image")).toBeUndefined();
    // Flush: stacked over the rows round it, so its fill covers the rule above it.
    expect(partCascaded(current.tr, "position")).toBe("relative");
    expect(partCascaded(current.tr, "z-index")).toBe("1");
  });

  it("draws no cue on a row at rest, tinting it under the pointer and while it holds an open menu", () => {
    const rest = row();
    expect(partCascaded(rest.tr, "--table-cue")).toBe("initial");
    expect(partCascaded(rest.first, "background-image")).toBeUndefined();
    expect(
      partCascaded(rest.first, "background-image", PICK_CUE),
    ).toBeUndefined();
    expect(partCascaded(rest.tr, "background-color")).toBeUndefined();
    const tint = drawn("table-row", "bg-muted/50", "background-color");
    expect(partCascaded(rest.tr, "background-color", { hover: true })).toBe(
      tint,
    );
    // No hover on touch.
    expect(
      partCascaded(rest.tr, "background-color", { hover: true, touch: true }),
    ).toBeUndefined();

    const { container } = render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>
              <button type="button" aria-expanded="true">
                Menu
              </button>
            </TableCell>
          </TableRow>
          <TableRow aria-current="true">
            <TableCell>
              <button type="button" aria-expanded="true">
                Menu
              </button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const [menu, currentMenu] = container.querySelectorAll("tr");
    expect(partCascaded(menu as Element, "background-color")).toBe(tint);
    // The current row's fill over it.
    expect(partCascaded(currentMenu as Element, "background-color")).toBe(
      drawn("table-row", "bg-accent", "background-color"),
    );
  });

  it("draws a prose table's rows with no hover, its current row keeping its fill under the pointer", () => {
    const rest = row({}, { prose: true });
    expect(partCascaded(rest.tr, "background-color", { hover: true })).toBe(
      drawn("table-row", "hover:bg-transparent", "background-color", {
        hover: true,
      }),
    );
    const current = row(CURRENT, { prose: true });
    expect(partCascaded(current.tr, "background-color", { hover: true })).toBe(
      drawn("table-row", "bg-accent", "background-color"),
    );
  });

  it("takes no hover in the header, and draws no rule under a body's last row but in prose", () => {
    const { container } = render(
      <>
        <Table>
          <TableHeader>
            <TableRow data-testid="head" />
          </TableHeader>
          <TableBody>
            <TableRow data-testid="data-first" />
            <TableRow data-testid="data-last" />
          </TableBody>
        </Table>
        <Table variant="prose">
          <TableBody>
            <TableRow data-testid="prose-last" />
          </TableBody>
        </Table>
      </>,
    );
    const byId = (id: string) => {
      const el = container.querySelector(`[data-testid="${id}"]`);
      if (el === null) throw new Error(`no ${id}`);
      return el;
    };
    expect(
      partCascaded(byId("head"), "background-color", { hover: true }),
    ).toBe(
      drawn("table-row", "hover:bg-transparent", "background-color", {
        hover: true,
      }),
    );
    const rule = drawn("table-row", "border-b", "border-bottom-width");
    expect(partCascaded(byId("head"), "border-bottom-width")).toBe(rule);
    expect(partCascaded(byId("data-first"), "border-bottom-width")).toBe(rule);
    expect(partCascaded(byId("data-last"), "border-bottom-width")).toBe(
      drawn("table-row", "border-0", "border-bottom-width"),
    );
    expect(partCascaded(byId("prose-last"), "border-bottom-width")).toBe(rule);
  });
});
