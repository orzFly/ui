import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { Fragment } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  List,
  ListItem,
  ListItemSelect,
  ListSet,
} from "../src/components/list.tsx";
import { useSelection } from "../src/hooks/use-selection.ts";
import { type PartQuery, partCascaded } from "./part-css.ts";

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
    <List variant="collection" selection={selection} asChild>
      <ul data-testid="frame">{rows}</ul>
    </List>
  ) : (
    <List variant="listbox" selection={selection} data-testid="frame">
      {rows}
    </List>
  );
}

/** The same rows in two lists of one set: the first two, then the rest. */
function SetExample({ heard }: { heard?: (selected: string[]) => void }) {
  const selection = useSelection(IDS, { onSelectedChange: heard });
  return (
    <ListSet selection={selection} data-testid="frame">
      {[IDS.slice(0, 2), IDS.slice(2)].map((ids) => (
        <List key={ids[0]} variant="listbox" framed>
          {ids.map((id) => (
            <ListItem key={id} value={id} data-testid={`row-${id}`}>
              <ListItemSelect aria-label={`Select ${id}`} />
              <List variant="collection">
                <ListItem value={id} data-testid={`in-${id}`}>
                  Kept in {id}
                </ListItem>
              </List>
            </ListItem>
          ))}
        </List>
      ))}
    </ListSet>
  );
}

const rowEls = () => [
  ...document.querySelectorAll<HTMLElement>("[data-testid^=row-]"),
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
        <List variant="listbox">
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

describe("a set's selection", () => {
  it("ticks a run from one list into the next, with Shift and with a sweep", () => {
    render(<SetExample />);
    fireEvent.click(box("drafts"));
    fireEvent.click(box("spam"), { shiftKey: true });
    expect(ticked()).toEqual(["drafts", "sent", "spam"]);
    expect(picked()).toEqual(["drafts", "sent", "spam"]);
    cleanup();
    render(<SetExample />);
    sweep("inbox", "sent");
    expect(ticked()).toEqual(["inbox", "drafts", "sent"]);
  });

  it("is its own lists' alone, and none of a list's in one of their rows", () => {
    render(<SetExample />);
    fireEvent.click(box("inbox"));
    const inner = screen.getByTestId("in-inbox");
    expect(inner.hasAttribute("data-selected")).toBe(false);
    expect(inner.hasAttribute("data-sweep-key")).toBe(false);
  });
});

describe("a box in its row's icon's place", () => {
  function Senders({ set }: { set: boolean }) {
    const selection = useSelection(IDS);
    const Root = set ? ListSet : Fragment;
    const rows = IDS.map((id) => (
      <ListItem key={id} value={id}>
        <ListItemSelect
          icon={<i data-testid={`face-${id}`} />}
          aria-label={`Select ${id}`}
        />
      </ListItem>
    ));
    return (
      <Root {...(set && { selection })}>
        <List
          variant="listbox"
          selection={set ? undefined : selection}
          data-testid="list"
        >
          {rows}
        </List>
      </Root>
    );
  }
  const parts = (id: string) => ({
    icon: screen.getByTestId(`face-${id}`).parentElement as Element,
    box: screen.getByLabelText(`Select ${id}`).parentElement as Element,
  });

  it.each([
    ["a list", false],
    ["a set", true],
  ])(
    "shows on the pointer's row, a ticked one, and on touch every row once %s holds one",
    (_, set) => {
      render(<Senders set={set} />);
      const { icon, box } = parts("drafts");
      const shown = (el: Element, looks?: PartQuery) =>
        partCascaded(el, "opacity", looks);
      expect(shown(icon)).toBeUndefined();
      expect(shown(box)).toBe("0");
      expect(shown(icon, { hover: true })).toBe("0");
      expect(shown(box, { hover: true })).toBe("1");
      expect(shown(box, { touch: true })).toBe("0");

      fireEvent.click(screen.getByLabelText("Select inbox"));
      expect(shown(parts("inbox").icon)).toBe("0");
      expect(shown(parts("inbox").box)).toBe("1");
      // The others keep their icon, but where no pointer can bring their box out.
      expect(shown(box)).toBe("0");
      expect(shown(icon, { touch: true })).toBe("0");
      expect(shown(box, { touch: true })).toBe("1");
    },
  );
});
