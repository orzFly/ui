import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableHeadSelect,
  TableRow,
  TableRowSelect,
} from "../src/components/table.tsx";
import { useSelection } from "../src/hooks/use-selection.ts";

// Two groups under their headings, keyed by number. happy-dom lays nothing
// out: each row of the body stands 30px tall from the top of the window, the
// headings among them, and the header over all of them above.
const GROUPS = [
  { name: "Web", ids: [1, 2, 3] },
  { name: "Api", ids: [4, 5] },
];
const IDS = GROUPS.flatMap((group) => group.ids);
const ROW = 30;

function Example({
  heard,
  onRowClick,
}: {
  heard?: (selected: number[]) => void;
  onRowClick?: (id: number) => void;
}) {
  const selection = useSelection(IDS, { onSelectedChange: heard });
  return (
    <Table selection={selection}>
      <TableHeader>
        <TableRow data-testid="header">
          <TableHead>
            <TableHeadSelect />
          </TableHead>
          <TableHead>Name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {GROUPS.flatMap((group) => [
          <TableRow key={group.name} data-testid={`group-${group.name}`}>
            <TableHead>
              <TableHeadSelect
                keys={group.ids}
                aria-label={`Select ${group.name}`}
              />
            </TableHead>
            <TableHead>{group.name}</TableHead>
          </TableRow>,
          ...group.ids.map((id) => (
            <TableRow
              key={id}
              value={id}
              data-testid={`row-${id}`}
              onClick={() => onRowClick?.(id)}
            >
              <TableCell>
                <TableRowSelect aria-label={`Select ${id}`} />
              </TableCell>
              <TableCell data-testid={`name-${id}`}>Release {id}</TableCell>
            </TableRow>
          )),
        ])}
      </TableBody>
    </Table>
  );
}

const body = () => [...document.querySelectorAll<HTMLElement>("tbody > tr")];
const yOf = (testid: string) =>
  body().indexOf(screen.getByTestId(testid)) * ROW + ROW / 2;
const box = (name: string) => screen.getByRole("checkbox", { name });
const ticked = () =>
  IDS.filter(
    (id) => box(`Select ${id}`).getAttribute("aria-checked") === "true",
  );
const stateOf = (name: string) => box(name).getAttribute("data-state");

beforeEach(() => {
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: (_x: number, y: number) => {
      const row = body()[Math.floor(y / ROW)];
      const table = document.querySelector("table");
      const out = [table, document.body, document.documentElement];
      return row ? [row.lastElementChild, row, row.parentElement, ...out] : out;
    },
  });
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "elementsFromPoint");
});

function press(el: Element, testid: string) {
  fireEvent.pointerDown(el, {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    clientX: 5,
    clientY: yOf(testid),
  });
}
function moveTo(testid: string) {
  act(() => {
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        pointerId: 1,
        clientX: 5,
        clientY: yOf(testid),
      }),
    );
  });
}
function release(target: Element = document.body) {
  act(() => {
    target.dispatchEvent(
      new PointerEvent("pointerup", { pointerId: 1, bubbles: true }),
    );
  });
}

describe("a Table given a selection", () => {
  it("ticks a row's box, and the run from the last one with Shift", () => {
    render(<Example />);
    fireEvent.click(box("Select 2"));
    expect(ticked()).toEqual([2]);
    expect(screen.getByTestId("row-2").getAttribute("data-state")).toBe(
      "selected",
    );
    expect(screen.getByTestId("row-1").hasAttribute("data-state")).toBe(false);
    fireEvent.click(box("Select 5"), { shiftKey: true });
    expect(ticked()).toEqual([2, 3, 4, 5]);
  });

  it("leaves the box alone when the app prevents its click", () => {
    render(<TableWithBox onClick={(event) => event.preventDefault()} />);
    fireEvent.click(box("Only"));
    expect(box("Only").getAttribute("aria-checked")).toBe("false");
  });

  it("sweeps the rows a press on a box crosses, and back off from a ticked one", () => {
    render(<Example />);
    press(box("Select 1"), "row-1");
    moveTo("row-3");
    release();
    expect(ticked()).toEqual([1, 2, 3]);
    press(box("Select 2"), "row-2");
    moveTo("row-3");
    release();
    expect(ticked()).toEqual([1]);
  });

  it("reports the list's own keys, numbers here, in its order", () => {
    const heard = vi.fn();
    render(<Example heard={heard} />);
    press(box("Select 5"), "row-5");
    moveTo("row-3");
    release();
    expect(heard).toHaveBeenLastCalledWith([3, 4, 5]);
  });

  it("leaves the headings' boxes out of a sweep, and starts none from them", () => {
    render(<Example />);
    // From 3 down across Api's heading to 4.
    press(box("Select 3"), "row-3");
    moveTo("row-4");
    release();
    expect(ticked()).toEqual([3, 4]);
    press(box("Select Web"), "group-Web");
    expect(document.querySelector("table")?.hasAttribute("data-sweeping")).toBe(
      false,
    );
    moveTo("row-2");
    release();
    expect(ticked()).toEqual([3, 4]);
  });

  it("opens no row when released in the first one after a sweep", () => {
    const opened = vi.fn();
    render(<Example onRowClick={opened} />);
    press(box("Select 1"), "row-1");
    moveTo("row-2");
    moveTo("row-1");
    release(screen.getByTestId("name-1"));
    fireEvent.click(screen.getByTestId("row-1"));
    expect(opened).not.toHaveBeenCalled();
    expect(ticked()).toEqual([1, 2]);
  });

  it("ticks every row from the header, the rest from part of them, and none from all", () => {
    render(<Example />);
    expect(stateOf("Select all")).toBe("unchecked");
    fireEvent.click(box("Select 2"));
    expect(stateOf("Select all")).toBe("indeterminate");
    fireEvent.click(box("Select all"));
    expect(ticked()).toEqual(IDS);
    expect(stateOf("Select all")).toBe("checked");
    fireEvent.click(box("Select all"));
    expect(ticked()).toEqual([]);
  });

  it("ticks a group's rows from its heading, and only those", () => {
    render(<Example />);
    fireEvent.click(box("Select 5"));
    expect(stateOf("Select Api")).toBe("indeterminate");
    expect(stateOf("Select Web")).toBe("unchecked");
    fireEvent.click(box("Select Api"));
    expect(ticked()).toEqual([4, 5]);
    expect(stateOf("Select Api")).toBe("checked");
    fireEvent.click(box("Select Web"));
    expect(ticked()).toEqual(IDS);
    fireEvent.click(box("Select Api"));
    expect(ticked()).toEqual([1, 2, 3]);
  });

  it("throws, saying where they go, for a box out of place", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <Table>
          <TableBody>
            <TableRow value={1}>
              <TableCell>
                <TableRowSelect aria-label="Lost" />
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>,
      ),
    ).toThrow(
      "TableRowSelect must be in a TableRow with a value, in a Table given a selection.",
    );
    expect(() => render(<TableWithBox value={null} />)).toThrow(
      "TableRowSelect must be in a TableRow with a value, in a Table given a selection.",
    );
    expect(() =>
      render(
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <TableHeadSelect />
              </TableHead>
            </TableRow>
          </TableHeader>
        </Table>,
      ),
    ).toThrow("TableHeadSelect must be in a Table given a selection.");
  });
});

function TableWithBox({
  value = 1,
  onClick,
}: {
  value?: number | null;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const selection = useSelection([1]);
  return (
    <Table selection={selection}>
      <TableBody>
        <TableRow value={value ?? undefined}>
          <TableCell>
            <TableRowSelect aria-label="Only" onClick={onClick} />
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}
