import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "../src/components/table.tsx";

const HIGHLIGHT =
  "raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox],[type=checkbox])))]";

// Collapsing primary into the highlight's text colour drew a filled chip, a
// default Badge, in its own text colour: a blank box.
describe("a table row's raymond highlight", () => {
  it("swaps primary and its text colour in its cells", () => {
    const { container } = render(
      <Table>
        <TableBody>
          <TableRow data-state="selected">
            <TableCell>Ready</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    // biome-ignore lint/style/noNonNullAssertion: the table renders its one row
    const classes = container.querySelector("tr")!.className.split(/\s+/);
    // The highlight marks the row, and the swap is drawn on its cells where it is marked (UI-508).
    const CELLS = "[@container_style(--table-swap:1)]:[&&&&>*]";
    expect(classes).toEqual(
      expect.arrayContaining([
        `${HIGHLIGHT}:[--list-highlight:var(--primary)]`,
        `${HIGHLIGHT}:[--list-highlight-text:var(--primary-foreground)]`,
        `${HIGHLIGHT}:[--table-swap:1]`,
        `${CELLS}:[--primary:var(--list-highlight-text)]`,
        `${CELLS}:[--primary-foreground:var(--list-highlight)]`,
      ]),
    );
    expect(classes).not.toContain(
      `${CELLS}:[--primary:var(--primary-foreground)]`,
    );
  });

  // In the ring's own colour, a focused name link's dotted rectangle was dark
  // dots on the highlight; a List's and a Tree's rows already took their text.
  it("draws a focus rectangle in it in the highlight's text colour", () => {
    const { container } = render(
      <Table>
        <TableBody>
          <TableRow aria-current="true">
            <TableCell>Ready</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    // biome-ignore lint/style/noNonNullAssertion: the table renders its one row
    const classes = container.querySelector("tr")!.className.split(/\s+/);
    expect(classes).toContain(
      `${HIGHLIGHT}:[--ring:var(--primary-foreground)]`,
    );
  });
});
