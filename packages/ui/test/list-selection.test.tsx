import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { List, ListItem, ListItemSelect } from "../src/components/list.tsx";
import { useSelection } from "../src/hooks/use-selection.ts";

// happy-dom lays nothing out: each row stands 30px tall from the top of the
// window, in the order the list holds them.
const IDS = ["inbox", "drafts", "sent", "spam"];
const ROW = 30;

function Example({
  heard,
  asChild = false,
  selected,
}: {
  heard?: (selected: string[]) => void;
  /** The frame a `ul` and each row an `li`, as a collection's are. */
  asChild?: boolean;
  /** What each row says of itself, over the selection. */
  selected?: (id: string) => boolean | undefined;
}) {
  const selection = useSelection(IDS, { onSelectedChange: heard });
  const rows = IDS.map((id) => {
    const inner = (
      <>
        <ListItemSelect aria-label={`Select ${id}`} />
        <span data-testid={`name-${id}`}>{id}</span>
      </>
    );
    return asChild ? (
      <ListItem
        key={id}
        asChild
        value={id}
        selected={selected?.(id)}
        data-testid={`row-${id}`}
      >
        <li>{inner}</li>
      </ListItem>
    ) : (
      <ListItem
        key={id}
        value={id}
        selected={selected?.(id)}
        data-testid={`row-${id}`}
      >
        {inner}
      </ListItem>
    );
  });
  return asChild ? (
    <List purpose="collection" selection={selection} asChild>
      <ul data-testid="frame">{rows}</ul>
    </List>
  ) : (
    <List purpose="listbox" selection={selection} data-testid="frame">
      {rows}
    </List>
  );
}

const rowEls = () => [
  ...document.querySelectorAll<HTMLElement>("[data-slot=list-item]"),
];
const yOf = (id: string) => IDS.indexOf(id) * ROW + ROW / 2;
const box = (id: string) =>
  screen.getByRole("checkbox", { name: `Select ${id}` });
const ticked = () =>
  IDS.filter((id) => box(id).getAttribute("aria-checked") === "true");
const picked = () =>
  IDS.filter((id) =>
    screen.getByTestId(`row-${id}`).hasAttribute("data-selected"),
  );

beforeEach(() => {
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: (_x: number, y: number) => {
      const row = rowEls()[Math.floor(y / ROW)];
      const out = [screen.getByTestId("frame"), document.body];
      return row ? [row.lastElementChild, row, ...out] : out;
    },
  });
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "elementsFromPoint");
});

function sweep(from: string, to: string) {
  fireEvent.pointerDown(box(from), {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    clientX: 5,
    clientY: yOf(from),
  });
  act(() => {
    window.dispatchEvent(
      new PointerEvent("pointermove", {
        pointerId: 1,
        clientX: 5,
        clientY: yOf(to),
      }),
    );
  });
  act(() => {
    document.body.dispatchEvent(
      new PointerEvent("pointerup", { pointerId: 1, bubbles: true }),
    );
  });
}

describe("a List given a selection", () => {
  it("ticks a row's box, the run from the last one with Shift, and draws the row picked", () => {
    render(<Example />);
    fireEvent.click(box("drafts"));
    expect(ticked()).toEqual(["drafts"]);
    expect(picked()).toEqual(["drafts"]);
    fireEvent.click(box("spam"), { shiftKey: true });
    expect(ticked()).toEqual(["drafts", "sent", "spam"]);
    expect(picked()).toEqual(["drafts", "sent", "spam"]);
  });

  it("sweeps the rows a press on a box crosses, and back off from a ticked one", () => {
    const heard = vi.fn();
    render(<Example heard={heard} />);
    sweep("spam", "drafts");
    expect(ticked()).toEqual(["drafts", "sent", "spam"]);
    expect(heard).toHaveBeenLastCalledWith(["drafts", "sent", "spam"]);
    sweep("sent", "inbox");
    expect(ticked()).toEqual(["spam"]);
  });

  it("starts no sweep from a row's name", () => {
    render(<Example />);
    fireEvent.pointerDown(screen.getByTestId("name-inbox"), {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 5,
      clientY: yOf("inbox"),
    });
    expect(screen.getByTestId("frame").hasAttribute("data-sweeping")).toBe(
      false,
    );
  });

  it("works on the caller's own frame and rows", () => {
    render(<Example asChild />);
    expect(screen.getByTestId("frame").tagName).toBe("UL");
    expect(screen.getByTestId("row-inbox").tagName).toBe("LI");
    expect(screen.getByTestId("row-inbox").getAttribute("data-sweep-key")).toBe(
      "inbox",
    );
    sweep("inbox", "sent");
    expect(ticked()).toEqual(["inbox", "drafts", "sent"]);
  });

  it("draws a row as it says over what the selection holds", () => {
    render(<Example selected={(id) => (id === "sent" ? true : undefined)} />);
    expect(picked()).toEqual(["sent"]);
    fireEvent.click(box("inbox"));
    expect(picked()).toEqual(["inbox", "sent"]);
    expect(ticked()).toEqual(["inbox"]);
  });

  it("throws, saying where it goes, for a box out of place", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <List purpose="listbox">
          <ListItem value="inbox">
            <ListItemSelect aria-label="Lost" />
          </ListItem>
        </List>,
      ),
    ).toThrow(
      "ListItemSelect must be in a ListItem with a value, in a List given a selection.",
    );
  });
});
