import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "../src/components/table.tsx";
import { readPart } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";
import { drawnAs } from "./row-look.ts";

// A table's rows are blocks in its groove, and a row's cells paint it, as a row's own background is
// not cut to its corners: what a row is, is properties of the row its cells read. The open row is a
// ground and a shape, a selected one a colour, so one row can wear both.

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
/** The layer over a row that carries its light, or its edge. */
const OVER = { pseudo: "::after" } as const;

/** What a row's cells paint it. */
const fill = (tr: Element, looks = {}) => drawnAs(tr, "--orz-table-row", looks);

const REST = "var(--orz-card)";
const WASHED = "var(--orz-color-card-hover)";
const CHOSEN = "var(--orz-color-chosen)";
/** On dark, a step lighter than a picked row's. */
const OPEN_CHOSEN = /var\(--orz-selection\) 50%,\s*var\(--orz-popover\)/;

describe("a table row's states", () => {
  it("is painted on its cells, each the row's one fill, light and corners", () => {
    const { tr, first, second } = row();
    expect(fill(tr)).toBe(REST);
    expect(partCascaded(tr, "background-color")).toBeUndefined();
    for (const cell of [first, second]) {
      expect(partCascaded(cell, "background-color")).toBe(
        "var(--orz-table-row)",
      );
      expect(partCascaded(cell, "box-shadow")).toBe("var(--orz-shadow-row)");
    }
    // The row's corners are its first and last cells' outer ones.
    expect(partCascaded(first, "border-top-left-radius")).toBe(
      "var(--orz-radius-row-top)",
    );
    expect(partCascaded(first, "border-top-right-radius")).toBeUndefined();
    expect(partCascaded(second, "border-bottom-right-radius")).toBe(
      "var(--orz-radius-row-end)",
    );
  });

  it("fills a selected row, stands the open one up, and draws both on a row that is both", () => {
    const picked = row(SELECTED);
    const current = row(CURRENT);
    const both = row({ ...SELECTED, ...CURRENT });
    // Under the pointer too.
    for (const looks of [{}, { hover: true }]) {
      expect(fill(picked.tr, looks)).toBe(CHOSEN);
      expect(fill(current.tr, looks)).toBe(REST);
      expect(fill(current.tr, { ...looks, dark: true })).toBe(
        "var(--orz-popover)",
      );
      expect(fill(both.tr, looks)).toBe(CHOSEN);
      expect(fill(both.tr, { ...looks, dark: true })).toMatch(OPEN_CHOSEN);
    }
    for (const { tr } of [current, both]) {
      expect(readPart(tr, "table-row")).toEqual({});
      expect(partCascaded(tr, "box-shadow", OVER)).toBe(
        "var(--orz-shadow-raised-hover)",
      );
      // It takes no pointer, and lies over the rows round it whole.
      expect(partCascaded(tr, "pointer-events", OVER)).toBe("none");
      expect(partCascaded(tr, "position")).toBe("relative");
      expect(partCascaded(tr, "z-index")).toBe("1");
      // A ring is the keyboard's place, and never this.
      expect(partCascaded(tr, "border-top-width", OVER)).toBeUndefined();
    }
    // A picked one's edge lies on it the same way.
    expect(partCascaded(picked.tr, "position")).toBe("relative");
    expect(partCascaded(picked.tr, "box-shadow", OVER)).toBe(
      "0 0 0 1px var(--orz-color-card-edge)",
    );
  });

  it("leaves the rows round an open one as they are with none open", () => {
    const table = (open: boolean) => {
      const { container } = render(
        <Table>
          <TableBody>
            <TableRow {...(open ? CURRENT : {})}>
              <TableCell>Open</TableCell>
            </TableRow>
            <TableRow data-testid="rest">
              <TableCell>Rest</TableCell>
            </TableRow>
            <TableRow data-testid="picked" {...SELECTED}>
              <TableCell>Picked</TableCell>
            </TableRow>
            <TableRow data-testid="menu">
              <TableCell>
                <button type="button" aria-expanded="true">
                  Menu
                </button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>,
      );
      return (id: string) =>
        container.querySelector(`[data-testid="${id}"]`) as Element;
    };
    const [shut, open] = [table(false), table(true)];
    for (const id of ["rest", "picked", "menu"])
      for (const mode of [{}, { dark: true }])
        for (const state of [{}, { hover: true }]) {
          const looks = { ...mode, ...state };
          for (const property of [
            "--orz-table-row",
            "--orz-shadow-row",
            "--orz-muted-foreground",
          ])
            expect(
              drawnAs(open(id), property, looks),
              `${id} ${property} ${JSON.stringify(looks)}`,
            ).toBe(drawnAs(shut(id), property, looks));
        }
    expect(fill(open("rest"))).toBe(REST);
    expect(fill(open("rest"), { hover: true })).toBe(WASHED);
    expect(fill(open("picked"))).toBe(CHOSEN);
    expect(fill(open("menu"))).toBe(WASHED);
  });

  it("changes nothing that places the rows round an open one", () => {
    const rowsOf = (open: number) => [
      ...render(
        <Table>
          <TableBody>
            {[0, 1, 2].map((i) => (
              <TableRow key={i} {...(i === open ? CURRENT : {})}>
                <TableCell>Row</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>,
      ).container.querySelectorAll("tr"),
    ];
    const shut = rowsOf(-1);
    for (const at of [0, 1, 2])
      for (const [i, tr] of rowsOf(at).entries())
        for (const [el, was, properties] of [
          [tr, shut[i], ["--orz-radius-row-top", "--orz-radius-row-end"]],
          [
            tr.cells[0],
            shut[i]?.cells[0],
            ["height", "padding-top", "padding-left", "border-width"],
          ],
        ] as const)
          for (const property of properties)
            expect(
              partCascaded(el as Element, property),
              `${at} ${i} ${property}`,
            ).toBe(partCascaded(was as Element, property));
  });

  it("washes a row under the pointer and one that holds an open menu", () => {
    const rest = row();
    expect(fill(rest.tr, { hover: true })).toBe(WASHED);
    // No hover on touch.
    expect(fill(rest.tr, { hover: true, touch: true })).toBe(REST);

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
          <TableRow data-state="selected">
            <TableCell>
              <button type="button" aria-expanded="true">
                Menu
              </button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const [menu, pickedMenu] = container.querySelectorAll("tr");
    expect(fill(menu as Element)).toBe(WASHED);
    // A selected row's fill over it.
    expect(fill(pickedMenu as Element)).toBe(CHOSEN);
  });

  it("draws a prose table's rows with no hover", () => {
    expect(fill(row({}, { prose: true }).tr, { hover: true })).toBe(REST);
    expect(fill(row(SELECTED, { prose: true }).tr, { hover: true })).toBe(
      CHOSEN,
    );
  });

  // A table in a cell would otherwise draw the row round it: hovered, picked or the last.
  it("sets every property its cells read on each row", () => {
    const { tr } = row();
    for (const property of [
      "--orz-table-row",
      "--orz-shadow-row",
      "--orz-radius-row-top",
      "--orz-radius-row-end",
    ])
      expect(partCascaded(tr, property), property).toBeDefined();
  });

  it("rounds the stack's outer corners as the groove's less the lip, and no other row's", () => {
    const { container } = render(
      <Table>
        <TableHeader>
          <TableRow data-testid="head">
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow data-testid="first" />
          <TableRow data-testid="middle" />
          <TableRow data-testid="last" />
        </TableBody>
        <TableFooter>
          <TableRow data-testid="foot" />
        </TableFooter>
      </Table>,
    );
    const corners = (id: string) => {
      const el = container.querySelector(`[data-testid="${id}"]`);
      if (el === null) throw new Error(`no ${id}`);
      return [
        partCascaded(el, "--orz-radius-row-top"),
        partCascaded(el, "--orz-radius-row-end"),
      ];
    };
    const round = "var(--orz-radius-table)";
    expect(corners("first")).toEqual([round, "2px"]);
    expect(corners("middle")).toEqual(["2px", "2px"]);
    expect(corners("last")).toEqual(["2px", round]);
    // The heads and the totals are words cut into the groove, under the pointer too.
    for (const id of ["head", "foot"]) {
      const el = container.querySelector(`[data-testid="${id}"]`) as Element;
      for (const looks of [{}, { hover: true }])
        expect(fill(el, looks), id).toBe("transparent");
      expect(partCascaded(el, "--orz-shadow-row"), id).toBe("0 0 #0000");
    }
  });
});
