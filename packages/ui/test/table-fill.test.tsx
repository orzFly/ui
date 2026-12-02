import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../src/components/table.tsx";

function parts(fill: boolean) {
  const { container } = render(
    <Table fill={fill}>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Ready</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
  const slot = (name: string) =>
    // biome-ignore lint/style/noNonNullAssertion: every table renders each slot
    container.querySelector(`[data-slot="${name}"]`)!;
  const classes = (name: string) => slot(name).className.split(/\s+/);
  return { slot, classes };
}

describe("a table that fills its pane", () => {
  it("takes the pane's height and scrolls inside it", () => {
    const { classes } = parts(true);
    expect(classes("table-container")).toEqual(
      expect.arrayContaining(["flex", "h-full", "min-h-0", "flex-1"]),
    );
    expect(classes("table-scroller")).toEqual(
      expect.arrayContaining(["min-h-0", "flex-1", "overflow-y-auto"]),
    );
  });

  it("keeps its header at the top, clear of what scrolls under it", () => {
    const { slot, classes } = parts(true);
    expect(slot("table").hasAttribute("data-fill")).toBe(true);
    expect(classes("table-header")).toEqual(
      expect.arrayContaining([
        "group-data-fill/table:sticky",
        "group-data-fill/table:top-0",
      ]),
    );
    expect(classes("table-scroller")).toContain(
      "scroll-pt-(--spacing-row-head)",
    );
  });

  it("is a table of its rows' height without fill", () => {
    const { slot, classes } = parts(false);
    expect(slot("table").hasAttribute("data-fill")).toBe(false);
    expect(classes("table-container")).not.toContain("flex-1");
    expect(classes("table-scroller")).not.toContain("overflow-y-auto");
  });

  // A scroller paints its rows over its own inset shadow: the well is the
  // frame round it.
  it.each([true, false])(
    "draws raymond's well round the scroller (fill %s)",
    (fill) => {
      const { slot, classes } = parts(fill);
      expect(classes("table-container")).toContain("raymond:shadow-sunken");
      expect(slot("table-scroller").parentElement).toBe(
        slot("table-container"),
      );
      expect(
        classes("table-scroller").filter(
          (c) => c.includes("shadow") || c.includes("bg-"),
        ),
      ).toEqual([]);
      expect(
        classes("table-container").filter((c) => c.includes("overflow")),
      ).toEqual([]);
    },
  );
});
