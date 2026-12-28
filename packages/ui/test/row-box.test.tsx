import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Checkbox } from "../src/components/checkbox.tsx";
import { List, ListItem } from "../src/components/list.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "../src/components/table.tsx";
import { FakeResizeObserver } from "./fake-resize-observer.ts";

// An app that hides its boxes on touch leaves them in the page, so no selector tells the open row
// whether it shows one. The row asks layout, and marks each box while it is not drawn.

beforeEach(() => {
  FakeResizeObserver.instances = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});
afterEach(() => vi.unstubAllGlobals());

/** Whether the boxes are drawn: happy-dom lays nothing out. */
let drawn = true;
beforeEach(() => {
  drawn = true;
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(
    () => (drawn ? [new DOMRect(0, 0, 16, 16)] : []) as unknown as DOMRectList,
  );
});
afterEach(() => vi.restoreAllMocks());

const list = (current: boolean, box = true) => (
  <List variant="listbox" framed beside>
    <ListItem current={current}>
      {box && <Checkbox aria-label="Pick" />}
    </ListItem>
  </List>
);
const table = (current: boolean, box = true) => (
  <Table beside>
    <TableBody>
      <TableRow aria-current={current ? "true" : undefined}>
        <TableCell>{box && <Checkbox aria-label="Pick" />}</TableCell>
      </TableRow>
    </TableBody>
  </Table>
);
/** The observers still watching, and what the browser reports to them: the row, as a hidden box has no size. */
const watching = () =>
  FakeResizeObserver.instances.filter(({ observed }) => observed.length > 0);
const report = () => {
  for (const observer of watching()) observer.fire();
};

it.each([
  ["a list", list, "[data-slot=list-item]"],
  ["a table", table, "[data-slot=table-row]"],
] as const)(
  "marks the box in the open row of %s while it is not drawn",
  (_, ui, slot) => {
    const { container, rerender } = render(ui(false));
    const row = container.querySelector(slot) as Element;
    const marked = () => row.querySelector("[data-undrawn]") !== null;
    // Only the open one watches, and it watches itself: a box hidden from the start reports nothing.
    expect(watching().some(({ observed }) => observed.includes(row))).toBe(
      false,
    );

    rerender(ui(true));
    expect(watching().some(({ observed }) => observed.includes(row))).toBe(
      true,
    );
    report();
    expect(marked()).toBe(false);
    drawn = false;
    report();
    expect(marked()).toBe(true);
    drawn = true;
    report();
    expect(marked()).toBe(false);

    // A box that comes later is asked too, and none in a row that closes stays marked.
    drawn = false;
    report();
    rerender(ui(true, false));
    report();
    expect(marked()).toBe(false);
    rerender(ui(true));
    report();
    expect(marked()).toBe(true);
    rerender(ui(false));
    expect(marked()).toBe(false);
  },
);

it("hands the row on to a ref of the caller's", () => {
  const seen: (string | undefined)[] = [];
  const { unmount } = render(
    <>
      <ListItem ref={(el) => void seen.push(el?.tagName)}>Row</ListItem>
      <ListItem asChild ref={(el) => void seen.push(el?.tagName)}>
        <a href="#row">Row</a>
      </ListItem>
      <table>
        <tbody>
          <TableRow ref={(el) => void seen.push(el?.tagName)} />
        </tbody>
      </table>
    </>,
  );
  expect(seen).toEqual(["DIV", "A", "TR"]);
  unmount();
  expect(seen).toHaveLength(6);
});
