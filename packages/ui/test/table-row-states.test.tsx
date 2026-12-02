import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "../src/components/table.tsx";

function rowClasses(): string[] {
  const { container } = render(
    <Table>
      <TableBody>
        <TableRow>
          <TableCell>Ready</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
  // biome-ignore lint/style/noNonNullAssertion: the table renders its one row
  return container.querySelector("tr")!.className.split(/\s+/);
}

const BOX = ":has([role=checkbox],[type=checkbox])";

// A table's rows take a list box's states (list-states.test.tsx): the current
// row the fill and tick, a selected one only the bar.
describe("a table row's states", () => {
  // A current row draws as that even when it is selected too: two looks on
  // one row would fight over its fill and its cue.
  it("draws a selected row only when it is not the current one", () => {
    const picked = rowClasses().filter(
      (c) => c.includes("data-[state=selected]:") && !c.startsWith("raymond:"),
    );
    expect(picked.length).toBeGreaterThan(0);
    for (const c of picked) {
      expect(c, c).toMatch(
        /^data-\[state=selected\]:not-aria-\[current=true\]:/,
      );
    }
    expect(picked.some((c) => c.endsWith(":pick-cue"))).toBe(true);
    expect(picked.some((c) => /:bg-|:state-cue$/.test(c))).toBe(false);
  });

  it("lifts the current row and gives it the fill and tick", () => {
    const current = rowClasses().filter((c) =>
      c.startsWith("aria-[current=true]:"),
    );
    expect(current).toEqual(
      expect.arrayContaining([
        "aria-[current=true]:bg-accent",
        "aria-[current=true]:text-accent-foreground",
        "aria-[current=true]:shadow-surface",
        "aria-[current=true]:*:first:state-cue",
      ]),
    );
  });

  // Under raymond the face marks a selected row only where a ticked box
  // beside it already carries the state; on its own the face barely parts
  // from the well, so a selected row without a box keeps the highlight.
  it("gives a selected row the face under raymond only beside a checkbox", () => {
    const classes = rowClasses();
    expect(classes.filter((c) => c.includes("bg-(--3d-face)"))).toEqual([
      `raymond:[&[data-state=selected]:not([aria-current=true])${BOX}]:bg-(--3d-face)`,
    ]);
    expect(classes).toContain(
      `raymond:[&:is([aria-current=true],[data-state=selected]:not(${BOX}))]:bg-primary`,
    );
  });
});
