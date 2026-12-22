import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Checkbox } from "../src/components/checkbox.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../src/components/table.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partPx } from "./part-css.ts";
import { tokenPx } from "./touch-lengths.ts";

// What a table draws to fill its pane, read from its CSS (part-css.ts) and held to the classes
// it was written in. Each case renders a table of its own: happy-dom keeps a selector's match
// after an ancestor changes.

const TOUCH = { touch: true } as const;
const FILL = ["table-container", "table-scroller", "table"];

function parts(fill: boolean, { box = false } = {}) {
  const { container } = render(
    <Table fill={fill}>
      <TableHeader>
        <TableRow>
          {box && (
            <TableHead>
              <Checkbox aria-label="Select all" />
            </TableHead>
          )}
          <TableHead>Name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          {box && <TableCell />}
          <TableCell>Ready</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
  const slot = (name: string) => {
    const el = container.querySelector(`[data-slot="${name}"]`);
    if (el === null) throw new Error(`no ${name}`);
    return el;
  };
  return { slot };
}

describe("a table that fills its pane", () => {
  it("takes the pane's height and scrolls inside it", () => {
    const { slot } = parts(true);
    const container = slot("table-container");
    expect(readPart(container, "table-container")).toEqual({});
    for (const [property, cls] of [
      ["display", "flex"],
      ["flex-direction", "flex-col"],
      ["height", "h-full"],
      ["min-height", "min-h-0"],
      ["flex-grow", "flex-1"],
      ["flex-basis", "flex-1"],
    ] as const)
      expect(partCascaded(container, property), property).toBe(
        drawn("table-container", cls, property),
      );
    const scroller = slot("table-scroller");
    expect(readPart(scroller, "table-scroller")).toEqual({});
    for (const [property, cls] of [
      ["min-height", "min-h-0"],
      ["flex-grow", "flex-1"],
      ["overflow-y", "overflow-y-auto"],
    ] as const)
      expect(partCascaded(scroller, property), property).toBe(
        drawn("table-scroller", cls, property),
      );
  });

  it("keeps its header at the top, clear of what scrolls under it", () => {
    const { slot } = parts(true);
    for (const name of FILL)
      expect(slot(name).hasAttribute("data-fill"), name).toBe(true);
    const header = slot("table-header");
    expect(partCascaded(header, "position")).toBe("sticky");
    expect(partCascaded(header, "top")).toBe(
      drawn("table-header", "top-0", "top"),
    );
    // Over the current row's lift (table.base.css, z-index 1).
    expect(Number(partCascaded(header, "z-index"))).toBeGreaterThan(1);
    // The head's own height, the table look's token.
    const scroller = slot("table-scroller");
    expect(partCascaded(scroller, "scroll-padding-top")).toBe(
      "var(--spacing-row-head)",
    );
    expect(partCascaded(slot("table-head"), "height")).toBe(
      partCascaded(scroller, "scroll-padding-top"),
    );
  });

  // A head of text keeps the head's height on touch too, which only a browser reads (style-probe):
  // happy-dom matches a `:has()` with a combinator inside, the scroller's `:has(thead > tr > th
  // > …)`, on its first compound alone.
  it("keeps clear of a head a box makes the touch spacing tall on touch", () => {
    const { slot } = parts(true, { box: true });
    const scroller = slot("table-scroller");
    expect(partCascaded(scroller, "scroll-padding-top")).toBe(
      "var(--spacing-row-head)",
    );
    const touch = tokenPx("spacing-touch")[0];
    expect(partPx(scroller, "scroll-padding-top", TOUCH)).toBe(touch);
    expect(partPx(slot("table-head"), "height", TOUCH)).toBe(touch);
  });

  it("is a table of its rows' height without fill", () => {
    const { slot } = parts(false);
    for (const name of FILL)
      expect(slot(name).hasAttribute("data-fill"), name).toBe(false);
    const container = slot("table-container");
    for (const property of ["display", "flex-grow", "height", "min-height"])
      expect(partCascaded(container, property), property).toBeUndefined();
    const scroller = slot("table-scroller");
    for (const property of ["overflow-y", "flex-grow", "scroll-padding-top"])
      expect(partCascaded(scroller, property), property).toBeUndefined();
    expect(partCascaded(slot("table-header"), "position")).toBeUndefined();
    for (const touch of [false, true])
      expect(
        partCascaded(scroller, "scroll-padding-top", { touch }),
      ).toBeUndefined();
  });

  it("runs its box's width and scrolls across, positioned to clip what a cell lays out of the flow, filling or not", () => {
    for (const fill of [false, true]) {
      const { slot } = parts(fill);
      expect(partCascaded(slot("table-container"), "width"), `${fill}`).toBe(
        drawn("table-container", "w-full", "width"),
      );
      expect(partCascaded(slot("table"), "width"), `${fill}`).toBe(
        drawn("table", "w-full", "width"),
      );
      const scroller = slot("table-scroller");
      expect(partCascaded(scroller, "position"), `${fill}`).toBe("relative");
      expect(partCascaded(scroller, "overflow-x"), `${fill}`).toBe(
        drawn("table-scroller", "overflow-x-auto", "overflow-x"),
      );
    }
  });
});
