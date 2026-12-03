import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { type CSSProperties, type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardCardsFooter,
  BoardColumn,
  BoardColumnEmpty,
  BoardColumnHeader,
  type BoardColumnPlaces,
  BoardColumnTitle,
  type BoardMove,
  BoardPlaceholder,
  type BoardRow,
  moveCards,
  useBoardRows,
} from "../src/components/board.tsx";
import { Checkbox } from "../src/components/checkbox.tsx";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";

const START: BoardColumnPlaces[] = [
  { id: "todo", items: ["a", "b", "c"] },
  { id: "doing", items: ["d"] },
  { id: "done", items: [] },
];
const NAMES: Record<string, string> = {
  todo: "To do",
  doing: "Doing",
  done: "Done",
};

function Example({
  onMove,
  apply = true,
  landsAt,
  count,
  drawn,
  card,
  footer = [],
  initialSelected = [],
  onSelectedChange,
  selectable = true,
  disabled,
  canMove,
  header,
  inside,
  beside,
}: {
  onMove?: (move: BoardMove) => void;
  /** Without it a move the board hands over changes nothing, as one the app turns down. */
  apply?: boolean;
  /** The columns that keep their own order, by id: where cards moved into each land. */
  landsAt?: Record<string, BoardColumnPlaces["landsAt"]>;
  /** How many cards a column holds in all, by id. */
  count?: Record<string, number>;
  /** Whether a column draws a card, as one that draws only those near its view does not. */
  drawn?: (column: string, id: string) => boolean;
  /** More props for a card, as an app that places its cards itself gives them. */
  card?: (id: string) => { className?: string; style?: CSSProperties };
  /** The columns with a foot after their cards, by id. */
  footer?: string[];
  initialSelected?: string[];
  /** Hears each change of the ticks, which the example holds. */
  onSelectedChange?: (selected: string[]) => void;
  /** Without it the board is given no `onSelectedChange`, and no card can be ticked. */
  selectable?: boolean;
  /** More for a column's header to hold, after its title. */
  header?: (column: string) => ReactNode;
  disabled?: boolean;
  canMove?: (id: string) => boolean;
  /** More for a card to hold, after its box; `move` changes the board as an app's own control would. */
  inside?: (id: string, move: (move: BoardMove) => void) => ReactNode;
  /** What stands beside the board, out of it. */
  beside?: (move: (move: BoardMove) => void) => ReactNode;
}) {
  const [columns, setColumns] = useState(() =>
    START.map((column) => ({
      ...column,
      landsAt: landsAt?.[column.id],
      count: count?.[column.id],
    })),
  );
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const move = (move: BoardMove) =>
    setColumns((now) => moveCards(now, move.ids, move.to));
  const board = (
    <Board
      aria-label="Board"
      columns={columns}
      selected={selected}
      onSelectedChange={
        selectable
          ? (next) => {
              onSelectedChange?.(next);
              setSelected(next);
            }
          : undefined
      }
      disabled={disabled}
      canMove={canMove}
      onMove={(each) => {
        onMove?.(each);
        if (apply) move(each);
      }}
    >
      {columns.map((column) => (
        <BoardColumn key={column.id} id={column.id} data-testid={column.id}>
          <BoardColumnHeader>
            <BoardColumnTitle>{NAMES[column.id]}</BoardColumnTitle>
            {header?.(column.id)}
          </BoardColumnHeader>
          <BoardCards>
            {column.items.length === 0 && (
              <BoardColumnEmpty>Nothing</BoardColumnEmpty>
            )}
            {column.items
              .filter((id) => drawn?.(column.id, id) ?? true)
              .map((id) => (
                <BoardCard key={id} id={id} data-testid={id} {...card?.(id)}>
                  <BoardCardLink href={`#${id}`}>Card {id}</BoardCardLink>
                  <BoardCardSelect id={id} />
                  {inside?.(id, move)}
                </BoardCard>
              ))}
            {footer.includes(column.id) && (
              <BoardCardsFooter data-testid={`${column.id}-footer`}>
                More
              </BoardCardsFooter>
            )}
          </BoardCards>
        </BoardColumn>
      ))}
    </Board>
  );
  return (
    <>
      {board}
      {beside?.(move)}
    </>
  );
}

const order = (column: string) =>
  [
    ...screen
      .getByTestId(column)
      .querySelectorAll<HTMLElement>("[data-slot=board-card]"),
  ].map((card) => card.dataset.testid);
const link = (id: string) =>
  screen
    .getByTestId(id)
    .querySelector("[data-slot=board-card-link]") as HTMLElement;
const box = (id: string) =>
  screen.getByTestId(id).querySelector("[role=checkbox]") as HTMLElement;

afterEach(cleanup);

describe("Board", () => {
  it("draws its columns and cards, and what an empty column shows", () => {
    render(<Example />);
    expect(order("todo")).toEqual(["a", "b", "c"]);
    expect(screen.getByTestId("done").textContent).toContain("Nothing");
    expect(link("a").getAttribute("href")).toBe("#a");
    expect(box("a").getAttribute("aria-label")).toBe("Select Card a");
  });

  it("sets a card's title in medium, not bold (UI-461)", () => {
    render(<Example />);
    const weights = link("a")
      .className.split(/\s+/)
      .filter((name) => name.startsWith("font-"));
    expect(weights).toEqual(["font-medium"]);
  });

  it("labels a card's box with the card's name from the first render, on the server too", () => {
    const named = (
      <Board columns={[{ id: "todo", items: ["a"] }]} onMove={() => {}}>
        <BoardColumn id="todo">
          <BoardCards>
            <BoardCard id="a" name="Alpha" data-testid="a">
              <BoardCardLink href="#a">Card a</BoardCardLink>
              <BoardCardSelect id="a" />
            </BoardCard>
          </BoardCards>
        </BoardColumn>
      </Board>
    );
    expect(renderToStaticMarkup(named)).toContain('aria-label="Select Alpha"');
    render(named);
    expect(box("a").getAttribute("aria-label")).toBe("Select Alpha");
  });

  it("is a group its label names, or the role its caller gives", () => {
    const { unmount } = render(<Example />);
    expect(screen.getByRole("group", { name: "Board" })).toBeTruthy();
    unmount();
    render(
      <Board columns={[]} onMove={() => {}} role="region" aria-label="Pulls" />,
    );
    expect(screen.getByRole("region", { name: "Pulls" })).toBeTruthy();
  });

  it("moves a card a column over with Alt and an arrow, keeps the focus on it, and says where it went", async () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} />);
    link("b").focus();
    fireEvent.keyDown(link("b"), { key: "ArrowRight", altKey: true });
    expect(onMove).toHaveBeenCalledWith({
      ids: ["b"],
      to: { column: "doing", index: 1 },
    });
    expect(order("doing")).toEqual(["d", "b"]);
    expect(document.activeElement).toBe(link("b"));
    expect(document.querySelector("[role=status]")?.textContent).toBe(
      "Card b moved to Doing, 2 of 2",
    );
    fireEvent.keyDown(link("b"), { key: "ArrowUp", altKey: true });
    expect(order("doing")).toEqual(["b", "d"]);
  });

  it("leaves a plain arrow and the board's ends alone", () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} />);
    // fireEvent returns false once the event's default is prevented.
    expect(fireEvent.keyDown(link("a"), { key: "ArrowRight" })).toBe(true);
    expect(
      fireEvent.keyDown(link("a"), {
        key: "ArrowLeft",
        altKey: true,
        shiftKey: true,
      }),
    ).toBe(true);
    expect(
      fireEvent.keyDown(link("a"), { key: "ArrowLeft", altKey: true }),
    ).toBe(false);
    fireEvent.keyDown(link("a"), { key: "ArrowUp", altKey: true });
    expect(onMove).not.toHaveBeenCalled();
  });

  it("holds Alt and an arrow from the browser on a card that cannot move", () => {
    const onMove = vi.fn();
    const { unmount } = render(<Example onMove={onMove} disabled />);
    expect(
      fireEvent.keyDown(link("b"), { key: "ArrowLeft", altKey: true }),
    ).toBe(false);
    unmount();
    render(<Example onMove={onMove} canMove={(id) => id !== "b"} />);
    expect(
      fireEvent.keyDown(link("b"), { key: "ArrowRight", altKey: true }),
    ).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("gives the focus back to a card a control in it moved to another column", () => {
    const toDoing = (id: string) => ({
      ids: [id],
      to: { column: "doing", index: 0 },
    });
    // A plain button in the card, and one on body as a ⋯ menu's item is.
    for (const portaled of [false, true]) {
      const { unmount } = render(
        <Example
          inside={(id, move) => {
            const button = (
              <button type="button" onClick={() => move(toDoing(id))}>
                Move {id}
              </button>
            );
            return portaled ? createPortal(button, document.body) : button;
          }}
        />,
      );
      const button = screen.getByRole("button", { name: "Move b" });
      button.focus();
      fireEvent.click(button);
      expect(order("doing")).toEqual(["b", "d"]);
      expect(document.activeElement).toBe(link("b"));
      unmount();
    }
  });

  it("leaves the focus where it is when a card moves under it from elsewhere", () => {
    render(
      <Example
        beside={(move) => (
          <button
            type="button"
            onClick={() =>
              move({ ids: ["b"], to: { column: "doing", index: 0 } })
            }
          >
            Elsewhere
          </button>
        )}
      />,
    );
    link("b").focus();
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
    elsewhere.focus();
    fireEvent.click(elsewhere);
    expect(order("doing")).toEqual(["b", "d"]);
    expect(document.activeElement).toBe(elsewhere);
  });

  it("ticks cards, a range with Shift, in the board's order", () => {
    render(<Example />);
    fireEvent.click(box("a"));
    expect(screen.getByTestId("a").hasAttribute("data-selected")).toBe(true);
    fireEvent.click(box("d"), { shiftKey: true });
    for (const id of ["a", "b", "c", "d"])
      expect(screen.getByTestId(id).hasAttribute("data-selected")).toBe(true);
    fireEvent.click(box("b"));
    expect(screen.getByTestId("b").hasAttribute("data-selected")).toBe(false);
  });

  it("carries the ticked cards with the one moved", () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} initialSelected={["c", "a"]} />);
    fireEvent.keyDown(link("c"), { key: "ArrowRight", altKey: true });
    expect(onMove).toHaveBeenCalledWith({
      ids: ["a", "c"],
      to: { column: "doing", index: 1 },
    });
    expect(order("doing")).toEqual(["d", "a", "c"]);
    expect(document.querySelector("[role=status]")?.textContent).toBe(
      "2 cards moved to Doing, 2 of 3",
    );
  });
});

// Columns 200 wide and 12 apart, their cards shown from 50 down to 600; cards and the open
// place 40 tall and 8 apart, from 50 down, less how far the column has scrolled.
function lay() {
  const proto = HTMLElement.prototype;
  const real = proto.getBoundingClientRect;
  const tall = Object.getOwnPropertyDescriptor(proto, "clientHeight");
  Object.defineProperty(proto, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      if (this.dataset.slot === "board-cards") return 550;
      return tall?.get?.call(this) ?? 0;
    },
  });
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const slot = this.dataset.slot;
    const columnEl = this.closest<HTMLElement>("[data-slot=board-column]");
    const columns = [...document.querySelectorAll("[data-slot=board-column]")];
    const ci = columnEl ? columns.indexOf(columnEl) : 0;
    const left = ci * 212;
    if (slot === "board-column" || slot === "board-cards") {
      const top = slot === "board-column" ? 0 : 50;
      return {
        left,
        right: left + 200,
        top,
        bottom: 600,
        width: 200,
        height: 600 - top,
        x: left,
        y: top,
      } as DOMRect;
    }
    if (slot === "board-card" || slot === "board-placeholder") {
      const shown = [
        ...(columnEl?.querySelectorAll<HTMLElement>(
          "[data-slot=board-card]:not([data-dragging]), [data-slot=board-placeholder]",
        ) ?? []),
      ].sort((a, b) => Number(a.style.order || 0) - Number(b.style.order || 0));
      // A row an app lays out stands at its own index.
      const i =
        this.dataset.index === undefined
          ? shown.indexOf(this)
          : Number(this.dataset.index);
      const scrolled =
        columnEl?.querySelector("[data-slot=board-cards]")?.scrollTop ?? 0;
      const top = 50 + Math.max(0, i) * 48 - scrolled;
      return {
        left,
        right: left + 200,
        top,
        bottom: top + 40,
        width: 200,
        height: 40,
        x: left,
        y: top,
      } as DOMRect;
    }
    return real.call(this);
  };
  return () => {
    proto.getBoundingClientRect = real;
    if (tall) Object.defineProperty(proto, "clientHeight", tall);
  };
}

const pointer = (
  type: string,
  x: number,
  y: number,
  target: EventTarget = window,
) =>
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "mouse",
        clientX: x,
        clientY: y,
        bubbles: true,
      }),
    );
  });

describe("Board drag", () => {
  it("lifts a card past 4px, opens its place where it would land, and moves it there on release", async () => {
    const restore = lay();
    const onMove = vi.fn();
    try {
      render(<Example onMove={onMove} />);
      // Card a: 50–90 in the first column.
      fireEvent.pointerDown(screen.getByTestId("a"), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "mouse",
        clientX: 100,
        clientY: 70,
      });
      await pointer("pointermove", 102, 72);
      expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(false);
      await pointer("pointermove", 320, 120);
      expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(true);
      expect(document.querySelector("[data-slot=board-ghost]")).not.toBeNull();
      const slot = screen
        .getByTestId("doing")
        .querySelector<HTMLElement>("[data-slot=board-placeholder]");
      // Below d's middle (50–90 → 70): after it.
      expect(slot?.style.order).toBe("2");
      // The release and the click the browser fires right after it, which lands nowhere.
      const clicked = vi.fn();
      link("b").addEventListener("click", clicked);
      act(() => {
        window.dispatchEvent(
          new PointerEvent("pointerup", {
            pointerId: 1,
            isPrimary: true,
            button: 0,
            pointerType: "mouse",
            clientX: 320,
            clientY: 120,
            bubbles: true,
          }),
        );
        fireEvent.click(link("b"));
      });
      expect(onMove).toHaveBeenCalledWith({
        ids: ["a"],
        to: { column: "doing", index: 1 },
      });
      expect(clicked).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it("does not start on a card's box to tick, and Escape puts a lifted card back", async () => {
    const restore = lay();
    const onMove = vi.fn();
    try {
      render(<Example onMove={onMove} />);
      fireEvent.pointerDown(box("a"), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "mouse",
        clientX: 180,
        clientY: 60,
      });
      await pointer("pointermove", 320, 120);
      expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(false);
      await pointer("pointerup", 320, 120);

      fireEvent.pointerDown(screen.getByTestId("a"), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "mouse",
        clientX: 100,
        clientY: 70,
      });
      await pointer("pointermove", 320, 120);
      expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(true);
      await act(() => {
        window.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      await pointer("pointerup", 320, 120);
      expect(onMove).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  // A card's ⋯ menu renders on body, out of the card; React still hands its events to the card.
  const menu = (id: string) =>
    id === "a" &&
    createPortal(<div data-testid="menu">Move to</div>, document.body);

  it("does not lift a card from a menu it opened on body", async () => {
    const restore = lay();
    const onMove = vi.fn();
    try {
      render(<Example onMove={onMove} inside={menu} />);
      fireEvent.pointerDown(screen.getByTestId("menu"), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "mouse",
        clientX: 100,
        clientY: 70,
      });
      await pointer("pointermove", 320, 120);
      expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(false);
      expect(document.querySelector("[data-slot=board-ghost]")).toBeNull();
      await pointer("pointerup", 320, 120);
      expect(onMove).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it("does not move a card for Alt and an arrow in a menu it opened on body", () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} inside={menu} />);
    fireEvent.keyDown(screen.getByTestId("menu"), {
      key: "ArrowRight",
      altKey: true,
    });
    expect(onMove).not.toHaveBeenCalled();
  });

  it("does not lift a card under a finger resting on a menu it opened on body", () => {
    vi.useFakeTimers();
    const restore = lay();
    try {
      render(<Example inside={menu} />);
      fireEvent.pointerDown(screen.getByTestId("menu"), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "touch",
        clientX: 100,
        clientY: 70,
      });
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(false);
      expect(document.querySelector("[data-slot=board-ghost]")).toBeNull();
    } finally {
      restore();
      vi.useRealTimers();
    }
  });
});

/** Presses card `id` at a point, as a mouse does before it drags. */
const grab = (id: string, x: number, y: number) =>
  fireEvent.pointerDown(screen.getByTestId(id), {
    pointerId: 1,
    isPrimary: true,
    button: 0,
    pointerType: "mouse",
    clientX: x,
    clientY: y,
  });
const placeholder = (column: string) =>
  screen
    .getByTestId(column)
    .querySelector<HTMLElement>("[data-slot=board-placeholder]");
const said = () => document.querySelector("[role=status]")?.textContent ?? "";
const listOf = (column: string) =>
  screen
    .getByTestId(column)
    .querySelector("[data-slot=board-cards]") as HTMLElement;

describe("Board column a field orders", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = lay();
  });
  afterEach(() => restore());

  it("opens the place a card dragged in lands at its landsAt, wherever the pointer is", async () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} landsAt={{ doing: 0 }} />);
    grab("a", 100, 70);
    // Below d's middle, where a column ordered by hand would open its place after d.
    await pointer("pointermove", 320, 120);
    expect(placeholder("doing")?.style.order).toBe("0");
    await pointer("pointerup", 320, 120);
    expect(onMove).toHaveBeenCalledWith({
      ids: ["a"],
      to: { column: "doing", index: 0 },
    });
  });

  it("asks a landsAt function with the cards dragged", async () => {
    const heard: (readonly string[])[] = [];
    render(
      <Example
        landsAt={{
          doing: (ids) => {
            heard.push(ids);
            return 1;
          },
        }}
      />,
    );
    grab("a", 100, 70);
    // Above d's middle.
    await pointer("pointermove", 320, 55);
    expect(placeholder("doing")?.style.order).toBe("2");
    expect(heard.at(-1)).toEqual(["a"]);
    await pointer("pointerup", 320, 55);
  });

  it("keeps a card dragged within the column where it was, and moves nothing on the drop", async () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} landsAt={{ todo: 0 }} />);
    // c, the third, dragged to the top and back down past b.
    grab("c", 100, 160);
    await pointer("pointermove", 100, 55);
    expect(placeholder("todo")?.style.order).toBe("4");
    await pointer("pointermove", 100, 110);
    expect(placeholder("todo")?.style.order).toBe("4");
    await pointer("pointerup", 100, 110);
    expect(onMove).not.toHaveBeenCalled();
    expect(order("todo")).toEqual(["a", "b", "c"]);
    expect(said()).toBe("");
  });

  it("takes no step up or down for Alt and ↑ or ↓, and lands Alt and → at the next column's landsAt", () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} landsAt={{ todo: 0, doing: 0 }} />);
    expect(fireEvent.keyDown(link("b"), { key: "ArrowUp", altKey: true })).toBe(
      false,
    );
    expect(
      fireEvent.keyDown(link("b"), { key: "ArrowDown", altKey: true }),
    ).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
    expect(said()).toBe("");
    fireEvent.keyDown(link("b"), { key: "ArrowRight", altKey: true });
    expect(onMove).toHaveBeenCalledWith({
      ids: ["b"],
      to: { column: "doing", index: 0 },
    });
    expect(order("doing")).toEqual(["b", "d"]);
  });

  it("names only ← and → as its cards' shortcuts", () => {
    render(<Example landsAt={{ doing: 0 }} />);
    expect(link("d").getAttribute("aria-keyshortcuts")).toBe(
      "Alt+ArrowLeft Alt+ArrowRight",
    );
    expect(link("a").getAttribute("aria-keyshortcuts")).toBe(
      "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown",
    );
  });

  it("does not scroll at its foot under a drag, where a column ordered by hand does", async () => {
    vi.useFakeTimers();
    try {
      render(<Example landsAt={{ doing: 0 }} />);
      grab("a", 100, 70);
      await pointer("pointermove", 320, 590);
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(listOf("doing").scrollTop).toBe(0);
      await pointer("pointermove", 532, 590);
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(listOf("done").scrollTop).toBeGreaterThan(0);
      await pointer("pointerup", 532, 590);
      // The guard against the release's click comes down on a timer.
      act(() => {
        vi.advanceTimersByTime(500);
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Board saying a move", () => {
  // What the app does once it hears a move, as a server's answer would, and someone else's
  // change to another card.
  const later = (move: (move: BoardMove) => void) => (
    <>
      <button
        type="button"
        onClick={() => move({ ids: ["b"], to: { column: "doing", index: 1 } })}
      >
        Saved
      </button>
      <button
        type="button"
        onClick={() => move({ ids: ["d"], to: { column: "done", index: 0 } })}
      >
        Elsewhere
      </button>
    </>
  );
  const press = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));

  it("says nothing of a move the app turned down, and leaves the focus be, when the board changes otherwise", () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} apply={false} beside={later} />);
    link("b").focus();
    fireEvent.keyDown(link("b"), { key: "ArrowRight", altKey: true });
    expect(onMove).toHaveBeenCalledOnce();
    press("Elsewhere");
    expect(order("done")).toEqual(["d"]);
    expect(said()).toBe("");
    expect(document.activeElement).toBe(link("b"));
  });

  it("says a move once the board shows it, but leaves the focus where the reader has since put it", () => {
    render(<Example apply={false} beside={later} />);
    link("b").focus();
    fireEvent.keyDown(link("b"), { key: "ArrowRight", altKey: true });
    link("a").focus();
    press("Saved");
    expect(order("doing")).toEqual(["d", "b"]);
    expect(said()).toBe("Card b moved to Doing, 2 of 2");
    expect(document.activeElement).toBe(link("a"));
  });

  it("says a move that shows late, after a change that did not show it, and gives the focus back then", () => {
    render(<Example apply={false} beside={later} />);
    link("b").focus();
    fireEvent.keyDown(link("b"), { key: "ArrowRight", altKey: true });
    press("Elsewhere");
    expect(said()).toBe("");
    press("Saved");
    expect(order("doing")).toEqual(["b"]);
    expect(said()).toBe("Card b moved to Doing, 1 of 1");
    expect(document.activeElement).toBe(link("b"));
  });

  it("names the card as it was when it moved, though its new column does not draw it", () => {
    render(
      <Example drawn={(column, id) => !(column === "doing" && id === "a")} />,
    );
    link("a").focus();
    fireEvent.keyDown(link("a"), { key: "ArrowRight", altKey: true });
    expect(screen.queryByTestId("a")).toBeNull();
    expect(said()).toBe("Card a moved to Doing, 1 of 2");
  });

  it("counts a column's cards from its count", () => {
    render(<Example count={{ doing: 729 }} />);
    fireEvent.keyDown(link("a"), { key: "ArrowRight", altKey: true });
    expect(said()).toBe("Card a moved to Doing, 1 of 729");
  });
});

describe("Board slide", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = lay();
    vi.useFakeTimers();
  });
  afterEach(() => {
    act(() => {
      vi.runOnlyPendingTimers();
    });
    vi.useRealTimers();
    vi.restoreAllMocks();
    restore();
  });

  it("slides the cards the open place moves on their translate, leaving the app's transform be", async () => {
    const set = vi.spyOn(CSSStyleDeclaration.prototype, "setProperty");
    render(
      <Example
        card={(id) =>
          id === "c" ? { style: { transform: "translateY(120px)" } } : {}
        }
      />,
    );
    grab("a", 100, 70);
    // Past c's middle: b and c move up a place.
    await pointer("pointermove", 100, 200);
    const c = screen.getByTestId("c");
    expect(placeholder("todo")?.style.order).toBe("4");
    expect(set).toHaveBeenCalledWith("translate", "0 48px");
    expect(c.hasAttribute("data-shifting")).toBe(true);
    expect(c.style.transform).toBe("translateY(120px)");
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(c.hasAttribute("data-shifting")).toBe(false);
    expect(c.style.transform).toBe("translateY(120px)");
    await pointer("pointerup", 100, 200);
  });

  it("lifts a copy that stands under the pointer, wherever the app placed the card", async () => {
    render(
      <Example
        card={(id) =>
          id === "a"
            ? {
                className: "absolute",
                style: { position: "absolute", transform: "translateY(300px)" },
              }
            : {}
        }
      />,
    );
    grab("a", 100, 70);
    await pointer("pointermove", 100, 200);
    const copy = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost] [data-slot=board-card]",
    );
    expect(copy?.style.position).toBe("relative");
    expect(copy?.style.transform).toBe("none");
    await pointer("pointerup", 100, 200);
  });
});

describe("Board column foot", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = lay();
  });
  afterEach(() => restore());
  const orderOf = (el: Element | null) =>
    Number((el as HTMLElement | null)?.style.order || 0);

  it("stands last in its column when nothing is dragged", () => {
    render(<Example footer={["todo"]} />);
    const list = listOf("todo");
    expect(list.lastElementChild).toBe(screen.getByTestId("todo-footer"));
  });

  it("stays after every card and the open place under a drag", async () => {
    render(<Example footer={["todo", "doing"]} />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const foot = orderOf(screen.getByTestId("doing-footer"));
    for (const el of listOf("doing").querySelectorAll(
      "[data-slot=board-card], [data-slot=board-placeholder]",
    ))
      expect(orderOf(el)).toBeLessThan(foot);
    // Under the last card in its own column: the place after the two that stay.
    await pointer("pointermove", 100, 300);
    expect(placeholder("todo")?.style.order).toBe("4");
    expect(orderOf(placeholder("todo"))).toBeLessThan(
      orderOf(screen.getByTestId("todo-footer")),
    );
    await pointer("pointerup", 100, 300);
  });
});

/**
 * Done's rows as a virtualizer draws them: ten from `from`, each placed by its index, with a gap
 * the column's own `row-gap` sets.
 */
function Rows({
  from,
  scrollToRow,
  rowsSeen,
}: {
  from: number;
  scrollToRow: (index: number) => void;
  rowsSeen?: (rows: readonly BoardRow[]) => void;
}) {
  const rows = useBoardRows();
  rowsSeen?.(rows);
  return (
    <BoardCards scrollToRow={scrollToRow} style={{ rowGap: "8px" }}>
      {rows.slice(from, from + 10).map((row, k) => {
        const index = from + k;
        const style = {
          position: "absolute",
          transform: `translateY(${index * 48}px)`,
        } as const;
        return row.type === "card" ? (
          <BoardCard
            key={row.id}
            id={row.id}
            data-testid={row.id}
            data-index={index}
            style={style}
          >
            <BoardCardLink href={`#${row.id}`}>Card {row.id}</BoardCardLink>
          </BoardCard>
        ) : (
          <BoardPlaceholder key="place" data-index={index} style={style} />
        );
      })}
    </BoardCards>
  );
}

/** To do, and a Done of 60 cards that draws only ten rows, from the 20th until it is scrolled. */
function Virtual({
  onMove,
  landsAt,
  initialSelected = [],
  scrollToRow,
  follow = true,
  inside,
  beside,
  rowsSeen,
}: {
  onMove?: (move: BoardMove) => void;
  /** Where cards moved into Done land, which then keeps its own order. */
  landsAt?: number;
  initialSelected?: string[];
  scrollToRow?: (index: number) => void;
  /** Without it Done draws no other rows for `scrollToRow`; `beside`'s `show` scrolls it. */
  follow?: boolean;
  inside?: (id: string, move: (move: BoardMove) => void) => ReactNode;
  beside?: (
    show: (from: number) => void,
    move: (move: BoardMove) => void,
  ) => ReactNode;
  rowsSeen?: (rows: readonly BoardRow[]) => void;
}) {
  const [columns, setColumns] = useState<BoardColumnPlaces[]>(() => [
    { id: "todo", items: ["a", "b", "c"] },
    {
      id: "done",
      items: Array.from({ length: 60 }, (_, i) => `d${i}`),
      landsAt,
    },
  ]);
  const [from, setFrom] = useState(20);
  const [selected, setSelected] = useState(initialSelected);
  const move = (each: BoardMove) =>
    setColumns((now) => moveCards(now, each.ids, each.to));
  return (
    <>
      <Board
        aria-label="Board"
        columns={columns}
        selected={selected}
        onSelectedChange={setSelected}
        onMove={(each) => {
          onMove?.(each);
          move(each);
        }}
      >
        <BoardColumn id="todo" data-testid="todo">
          <BoardCards>
            {columns[0]?.items.map((id) => (
              <BoardCard key={id} id={id} data-testid={id}>
                <BoardCardLink href={`#${id}`}>Card {id}</BoardCardLink>
                {inside?.(id, move)}
              </BoardCard>
            ))}
          </BoardCards>
        </BoardColumn>
        <BoardColumn id="done" data-testid="done">
          <Rows
            from={from}
            rowsSeen={rowsSeen}
            scrollToRow={(index) => {
              scrollToRow?.(index);
              if (follow) setFrom(index);
            }}
          />
        </BoardColumn>
      </Board>
      {beside?.(setFrom, move)}
    </>
  );
}

describe("Board column that draws only the rows near its view", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = lay();
  });
  afterEach(() => restore());
  // Done shows its rows from the 20th.
  const scrolled = () => {
    listOf("done").scrollTop = 20 * 48;
  };
  /** Where row `index` of Done stands, scrolled to its 20th: its left edge and its top. */
  const row = (index: number) => ({ x: 312, y: 50 + index * 48 - 20 * 48 });

  it("gives its cards as rows, less those lifted, with the place a drag opens", async () => {
    let seen: readonly BoardRow[] = [];
    render(<Virtual rowsSeen={(rows) => (seen = rows)} />);
    expect(seen).toHaveLength(60);
    expect(seen.every((each) => each.type === "card")).toBe(true);
    scrolled();
    grab("d21", row(21).x, row(21).y + 20);
    await pointer("pointermove", row(21).x, 200);
    expect(seen).toHaveLength(60);
    expect(seen).not.toContainEqual({ type: "card", id: "d21" });
    expect(seen[23]).toEqual({ type: "place", height: 40 });
    await pointer("pointerup", row(21).x, 200);
  });

  it("draws no place of its own and puts its cards in no order", async () => {
    render(<Virtual />);
    scrolled();
    grab("d21", row(21).x, row(21).y + 20);
    await pointer("pointermove", row(21).x, 200);
    const places = screen
      .getByTestId("done")
      .querySelectorAll<HTMLElement>("[data-slot=board-placeholder]");
    expect(places).toHaveLength(1);
    expect(places[0]?.dataset.index).toBe("23");
    for (const card of screen
      .getByTestId("done")
      .querySelectorAll<HTMLElement>("[data-slot=board-card]"))
      expect(card.style.order).toBe("");
    await pointer("pointerup", row(21).x, 200);
  });

  it("counts the cards it has not drawn above the first it has as above the pointer", async () => {
    const onMove = vi.fn();
    render(<Virtual onMove={onMove} />);
    scrolled();
    grab("a", 100, 70);
    // The lower half of the 25th row.
    await pointer("pointermove", row(25).x, row(25).y + 30);
    await pointer("pointerup", row(25).x, row(25).y + 30);
    expect(onMove).toHaveBeenCalledWith({
      ids: ["a"],
      to: { column: "done", index: 26 },
    });
  });

  it("scrolls to a card Alt and an arrow moved where it draws none, and gives it the focus once drawn", () => {
    const scrollToRow = vi.fn();
    render(<Virtual landsAt={0} scrollToRow={scrollToRow} />);
    link("a").focus();
    fireEvent.keyDown(link("a"), { key: "ArrowRight", altKey: true });
    expect(scrollToRow).toHaveBeenCalledExactlyOnceWith(0);
    expect(document.activeElement).toBe(link("a"));
  });

  it("scrolls to a card a control in it moved where it draws none, and gives it the focus", () => {
    const scrollToRow = vi.fn();
    render(
      <Virtual
        scrollToRow={scrollToRow}
        inside={(id, move) => (
          <button
            type="button"
            onClick={() =>
              move({ ids: [id], to: { column: "done", index: 0 } })
            }
          >
            Move {id}
          </button>
        )}
      />,
    );
    const button = screen.getByRole("button", { name: "Move a" });
    button.focus();
    fireEvent.click(button);
    expect(scrollToRow).toHaveBeenCalledExactlyOnceWith(0);
    expect(document.activeElement).toBe(link("a"));
  });

  const show = (show: (from: number) => void) => (
    <button type="button" onClick={() => show(0)}>
      Show the top
    </button>
  );

  it("leaves the focus be once the reader presses a key before the card is drawn", () => {
    const scrollToRow = vi.fn();
    render(
      <Virtual
        landsAt={0}
        scrollToRow={scrollToRow}
        follow={false}
        beside={show}
      />,
    );
    link("a").focus();
    fireEvent.keyDown(link("a"), { key: "ArrowRight", altKey: true });
    expect(scrollToRow).toHaveBeenCalledWith(0);
    fireEvent.keyDown(document.body, { key: "Shift" });
    fireEvent.click(screen.getByRole("button", { name: "Show the top" }));
    expect(screen.getByTestId("a")).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
  });

  it("leaves the focus where the reader puts it before the card is drawn", () => {
    render(<Virtual landsAt={0} follow={false} beside={show} />);
    link("a").focus();
    fireEvent.keyDown(link("a"), { key: "ArrowRight", altKey: true });
    link("b").focus();
    fireEvent.click(screen.getByRole("button", { name: "Show the top" }));
    expect(screen.getByTestId("a")).toBeTruthy();
    expect(document.activeElement).toBe(link("b"));
  });

  it("does not scroll back to a card that only scrolled out with the focus", () => {
    const scrollToRow = vi.fn();
    render(
      <Virtual
        scrollToRow={scrollToRow}
        beside={(show, move) => (
          <>
            <button type="button" onClick={() => show(40)}>
              Scroll on
            </button>
            <button
              type="button"
              onClick={() =>
                move({ ids: ["c"], to: { column: "todo", index: 0 } })
              }
            >
              Elsewhere
            </button>
          </>
        )}
      />,
    );
    link("d22").focus();
    fireEvent.click(screen.getByRole("button", { name: "Scroll on" }));
    expect(screen.queryByTestId("d22")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Elsewhere" }));
    expect(order("todo")).toEqual(["c", "a", "b"]);
    expect(scrollToRow).not.toHaveBeenCalled();
  });

  it("opens a place as tall as the grabbed card for each lifted card it has not drawn", async () => {
    let seen: readonly BoardRow[] = [];
    render(
      <Virtual
        initialSelected={["d0", "d1", "d21"]}
        rowsSeen={(rows) => (seen = rows)}
      />,
    );
    scrolled();
    grab("d21", row(21).x, row(21).y + 20);
    await pointer("pointermove", row(21).x, row(21).y + 30);
    // Three cards 40 tall, and the column's gap between each two.
    expect(seen.find((each) => each.type === "place")).toEqual({
      type: "place",
      height: 136,
    });
    expect(placeholder("done")?.style.height).toBe("136px");
    await pointer("pointerup", row(21).x, row(21).y + 30);
  });

  it("asks the column to scroll to where cards land once the drag has stayed over it", async () => {
    vi.useFakeTimers();
    try {
      const scrollToRow = vi.fn();
      render(<Virtual landsAt={0} scrollToRow={scrollToRow} />);
      scrolled();
      grab("a", 100, 70);
      await pointer("pointermove", row(25).x, row(25).y);
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(scrollToRow).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(scrollToRow).toHaveBeenCalledWith(0);
      await pointer("pointerup", row(25).x, row(25).y);
      act(() => {
        vi.runOnlyPendingTimers();
      });
    } finally {
      vi.useRealTimers();
    }
  });

  /** A finger down on Done's 21st card, on its link: the node the touch's events go to. */
  const touchDown = () => {
    const origin = link("d21");
    fireEvent.pointerDown(origin, {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: "touch",
      clientX: row(21).x,
      clientY: row(21).y + 20,
    });
    return origin;
  };
  /** The board's HOLD_MS: a finger resting this long lifts the card. */
  const hold = () =>
    act(() => {
      vi.advanceTimersByTime(400);
    });

  /**
   * A move of the finger that came down on `origin`, as the browser sends it: to that node for
   * as long as the touch lasts, though it has left the page since. Its default is the
   * browser's scroll, which calls the drag off with a `pointercancel`.
   */
  const touchMove = (origin: Element) => {
    const event = new TouchEvent("touchmove", {
      bubbles: true,
      cancelable: true,
    });
    origin.dispatchEvent(event);
    return event;
  };

  it("keeps a finger's moves its own once the card it lifted is no row, and drops the card", async () => {
    vi.useFakeTimers();
    try {
      const onMove = vi.fn();
      render(<Virtual onMove={onMove} />);
      scrolled();
      const origin = touchDown();
      // Before the hold the finger scrolls.
      expect(touchMove(origin).defaultPrevented).toBe(false);
      hold();
      expect(screen.queryByTestId("d21")).toBeNull();
      expect(origin.isConnected).toBe(false);
      expect(touchMove(origin).defaultPrevented).toBe(true);
      // Below c, the last in To do.
      await pointer("pointermove", 100, 200);
      expect(touchMove(origin).defaultPrevented).toBe(true);
      await pointer("pointerup", 100, 200);
      expect(onMove).toHaveBeenCalledExactlyOnceWith({
        ids: ["d21"],
        to: { column: "todo", index: 3 },
      });
      act(() => {
        vi.runOnlyPendingTimers();
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves no listener behind once a finger's drag is dropped, called off, or its board goes", async () => {
    vi.useFakeTimers();
    try {
      for (const end of ["drop", "cancel", "unmount"] as const) {
        const { unmount } = render(<Virtual />);
        scrolled();
        const added = listening({ window, origin: link("d21") });
        try {
          touchDown();
          hold();
          await pointer("pointermove", 100, 200);
          expect(added.live()).toEqual(
            expect.arrayContaining(["window touchmove", "origin touchmove"]),
          );
          if (end === "unmount") {
            unmount();
            expect(
              added.live().filter((each) => each.endsWith("move")),
            ).toEqual([]);
          }
          await pointer(
            end === "cancel" ? "pointercancel" : "pointerup",
            100,
            200,
          );
          act(() => {
            vi.runOnlyPendingTimers();
          });
          expect(added.live()).toEqual([]);
        } finally {
          added.stop();
          if (end !== "unmount") unmount();
        }
      }
    } finally {
      vi.useRealTimers();
    }
  });
});

/**
 * The listeners put on each of `targets` since, less those taken off, as `<name> <type>`: what
 * a drag would leave listening.
 */
function listening(targets: Record<string, EventTarget>) {
  const capture = (options?: boolean | EventListenerOptions) =>
    typeof options === "boolean" ? options : Boolean(options?.capture);
  const spied = Object.entries(targets).map(([name, target]) => ({
    name,
    add: vi.spyOn(target, "addEventListener"),
    remove: vi.spyOn(target, "removeEventListener"),
  }));
  return {
    live: () =>
      spied.flatMap(({ name, add, remove }) => {
        const left = [...add.mock.calls];
        for (const [type, listener, options] of remove.mock.calls) {
          const at = left.findIndex(
            ([t, l, o]) =>
              t === type && l === listener && capture(o) === capture(options),
          );
          if (at >= 0) left.splice(at, 1);
        }
        return left.map(([type]) => `${name} ${type}`);
      }),
    stop: () => {
      for (const { add, remove } of spied) {
        add.mockRestore();
        remove.mockRestore();
      }
    },
  };
}

describe("Board column a field orders, scrolled past where cards land", () => {
  /** The board's COLUMN_DWELL_MS: how long a drag stays over a column before it scrolls. */
  const DWELL_MS = 250;
  let restore: () => void;
  beforeEach(() => {
    restore = lay();
    vi.useFakeTimers();
  });
  afterEach(() => {
    // The guard against the release's click comes down on a timer.
    act(() => {
      vi.runOnlyPendingTimers();
    });
    vi.useRealTimers();
    restore();
  });
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  it("brings the place into view once the drag has stayed over the column, and only once", async () => {
    render(<Example landsAt={{ doing: 0 }} />);
    const list = listOf("doing");
    list.scrollTop = 200;
    const scrollTo = vi.spyOn(list, "scrollTo");
    grab("a", 100, 70);
    await pointer("pointermove", 320, 300);
    rest(DWELL_MS - 50);
    expect(scrollTo).not.toHaveBeenCalled();
    rest(100);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    list.scrollTop = 200;
    await pointer("pointermove", 330, 400);
    rest(DWELL_MS * 2);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("brings it into view at once on a drop before the rest, and glides the copy there", async () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} landsAt={{ doing: 0 }} />);
    const list = listOf("doing");
    list.scrollTop = 200;
    const scrollTo = vi.spyOn(list, "scrollTo");
    grab("a", 100, 70);
    await pointer("pointermove", 320, 300);
    rest(DWELL_MS / 2);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    await pointer("pointerup", 320, 300);
    expect(onMove).toHaveBeenCalledOnce();
    // In the frame after the release, once the place is drawn where the cards land.
    rest(20);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
      top: 0,
      behavior: "instant",
    });
    // Doing's top, scrolled into view: its left edge, and its first card's top.
    expect(ghost?.style.transform).toBe("translate(212px, 50px)");
  });

  it("scrolls nothing when the place is in view, or the column is ordered by hand", async () => {
    render(<Example landsAt={{ doing: 0 }} />);
    const doing = vi.spyOn(listOf("doing"), "scrollTo");
    listOf("done").scrollTop = 200;
    const done = vi.spyOn(listOf("done"), "scrollTo");
    grab("a", 100, 70);
    await pointer("pointermove", 320, 300);
    rest(DWELL_MS * 2);
    await pointer("pointermove", 532, 300);
    rest(DWELL_MS * 2);
    await pointer("pointerup", 532, 300);
    expect(doing).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
    expect(listOf("done").scrollTop).toBe(200);
  });
});

describe("Board sweep", () => {
  const OUT = () => [document.body, document.documentElement];
  // What lies under a point on the board `lay` draws: a card's link along its top half and
  // whatever else it holds along the bottom, a column's header above its cards.
  function hits() {
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: (x: number, y: number) => {
        const board = document.querySelector("[data-slot=board]") as Element;
        const columns = [
          ...document.querySelectorAll("[data-slot=board-column]"),
        ];
        const ci = Math.floor(x / 212);
        const column = columns[ci];
        if (!column || x - ci * 212 >= 200 || y < 0) return [board, ...OUT()];
        const under = [column, board, ...OUT()];
        const head = column.querySelector("[data-slot=board-column-header]");
        if (y < 50) {
          const control = head?.querySelector("[role=checkbox]");
          return [...(control ? [control] : []), head, ...under];
        }
        const list = column.querySelector("[data-slot=board-cards]");
        const i = Math.floor((y - 50) / 48);
        const card = column.querySelectorAll("[data-slot=board-card]")[i];
        if (!card || y - 50 - i * 48 >= 40) return [list, ...under];
        const part =
          y - 50 - i * 48 < 20
            ? card.querySelector("[data-slot=board-card-link]")
            : card.querySelector("[data-part=tags]");
        return [...(part ? [part] : []), card, list, ...under];
      },
    });
  }

  const tags = (id: string) => <span data-part="tags">Tags of {id}</span>;
  // Where each card's box stands: at its top right.
  const spot = (id: string) => {
    const at = START.findIndex((column) => column.items.includes(id));
    const i = START[at]?.items.indexOf(id) ?? 0;
    return { x: at * 212 + 180, y: 50 + i * 48 + 10 };
  };
  const down = (
    target: Element,
    x: number,
    y: number,
    init: Partial<PointerEventInit> = {},
  ) =>
    fireEvent.pointerDown(target, {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: "mouse",
      clientX: x,
      clientY: y,
      ...init,
    });
  const pressBox = (id: string, init: Partial<PointerEventInit> = {}) => {
    const { x, y } = spot(id);
    down(box(id), x, y, init);
  };
  const toCard = (id: string) => {
    const { x, y } = spot(id);
    return pointer("pointermove", x - 80, y);
  };
  const up = () => pointer("pointerup", 0, 0, document.body);
  const ticked = () =>
    ["a", "b", "c", "d"].filter((id) =>
      screen.getByTestId(id).hasAttribute("data-selected"),
    );
  const root = () => screen.getByRole("group", { name: "Board" });

  let restore: () => void;
  beforeEach(() => {
    restore = lay();
    hits();
    // A frame would scroll the page, which happy-dom lets run past its top.
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  });
  afterEach(() => {
    restore();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "elementsFromPoint");
  });

  it("is a click on the box when the pointer stays, and leaves Shift to its range", async () => {
    render(<Example inside={tags} />);
    pressBox("b");
    await pointer("pointerup", spot("b").x, spot("b").y, box("b"));
    fireEvent.click(box("b"));
    expect(ticked()).toEqual(["b"]);
    pressBox("a", { shiftKey: true });
    expect(root().hasAttribute("data-sweeping")).toBe(false);
    await toCard("c");
    await up();
    expect(ticked()).toEqual(["b"]);
    fireEvent.click(box("d"), { shiftKey: true });
    expect(ticked()).toEqual(["b", "c", "d"]);
  });

  it("adds from a box not ticked, leaving a card ticked already as it is", async () => {
    const heard = vi.fn();
    render(
      <Example
        inside={tags}
        initialSelected={["c"]}
        onSelectedChange={heard}
      />,
    );
    pressBox("a");
    expect(root().hasAttribute("data-sweeping")).toBe(true);
    await toCard("c");
    await up();
    expect(root().hasAttribute("data-sweeping")).toBe(false);
    expect(ticked()).toEqual(["a", "b", "c"]);
    for (const [call] of heard.mock.calls) expect(call).toContain("c");
  });

  it("removes from a ticked box, leaving a card not ticked as it is", async () => {
    const heard = vi.fn();
    render(
      <Example
        inside={tags}
        initialSelected={["a", "c", "d"]}
        onSelectedChange={heard}
      />,
    );
    pressBox("a");
    await toCard("c");
    await up();
    expect(ticked()).toEqual(["d"]);
    for (const [call] of heard.mock.calls) expect(call).not.toContain("b");
  });

  it("counts a card wherever the pointer crosses it", async () => {
    render(<Example inside={tags} />);
    pressBox("a");
    // b's tags, along its foot, then c's title.
    await pointer("pointermove", 100, 50 + 48 + 30);
    expect(ticked()).toEqual(["a", "b"]);
    await pointer("pointermove", 100, 50 + 96 + 5);
    expect(ticked()).toEqual(["a", "b", "c"]);
    await up();
  });

  it("crosses columns, tells them in the board's order, and runs a Shift-click from the last card crossed", async () => {
    const heard = vi.fn();
    render(<Example inside={tags} onSelectedChange={heard} />);
    pressBox("d");
    await pointer("pointermove", spot("c").x, spot("c").y);
    await up();
    expect(heard).toHaveBeenLastCalledWith(["c", "d"]);
    // From c, the last crossed, to d: both untick, as d's box was ticked.
    fireEvent.click(box("d"), { shiftKey: true });
    expect(ticked()).toEqual([]);
  });

  it("keeps both of two moves that land before the board renders", async () => {
    render(<Example inside={tags} />);
    pressBox("a");
    await act(() => {
      for (const id of ["b", "c"]) {
        const { x, y } = spot(id);
        window.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerId: 1,
            clientX: x - 80,
            clientY: y,
          }),
        );
      }
    });
    await up();
    expect(ticked()).toEqual(["a", "b", "c"]);
  });

  it("moves a card pressed off its box, and moves none pressed on it", async () => {
    render(<Example inside={tags} />);
    pressBox("a");
    await toCard("c");
    expect(document.querySelector("[data-dragging]")).toBeNull();
    await up();
    expect(ticked()).toEqual(["a", "b", "c"]);

    down(link("b"), 100, 50 + 48 + 10);
    await pointer("pointermove", 100, 50 + 96 + 30);
    expect(screen.getByTestId("b").hasAttribute("data-dragging")).toBe(true);
    expect(root().hasAttribute("data-sweeping")).toBe(false);
    expect(ticked()).toEqual(["a", "b", "c"]);
  });

  it("leaves a column header's own box out of it", async () => {
    const all = vi.fn();
    render(
      <Example
        inside={tags}
        header={(column) => (
          <Checkbox
            aria-label={`Select all in ${NAMES[column]}`}
            onCheckedChange={all}
          />
        )}
      />,
    );
    const head = screen.getByRole("checkbox", { name: "Select all in To do" });
    down(head, 150, 20);
    expect(root().hasAttribute("data-sweeping")).toBe(false);
    await toCard("b");
    await up();
    expect(ticked()).toEqual([]);

    pressBox("b");
    await pointer("pointermove", 150, 20);
    await up();
    expect(ticked()).toEqual(["a", "b"]);
    expect(all).not.toHaveBeenCalled();
  });

  it("leaves a finger on a box to scroll", async () => {
    render(<Example inside={tags} />);
    pressBox("a", { pointerType: "touch" });
    expect(root().hasAttribute("data-sweeping")).toBe(false);
    await toCard("c");
    await up();
    expect(ticked()).toEqual([]);
    expect(document.querySelector("[data-dragging]")).toBeNull();
  });

  it("does not sweep a board whose cards cannot be ticked", async () => {
    render(<Example inside={tags} selectable={false} />);
    pressBox("a");
    expect(root().hasAttribute("data-sweeping")).toBe(false);
    await toCard("c");
    await up();
    expect(ticked()).toEqual([]);
  });
});

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("Board in another window$where (UI-466)", ({ realm }) => {
  afterEach(closeWindows);
  if (realm) ownRealm();

  it("leaves the focus be when a card it has left moves from elsewhere", () => {
    const other = openWindow();
    renderThere(
      other,
      <Example
        beside={(move) => (
          <button
            type="button"
            onClick={(event) => {
              // Gone from the button as the move comes, as a menu's item is.
              event.currentTarget.blur();
              move({ ids: ["b"], to: { column: "doing", index: 0 } });
            }}
          >
            Elsewhere
          </button>
        )}
      />,
    );
    const linkThere = (id: string) =>
      other.querySelector(
        `[data-testid="${id}"] [data-slot=board-card-link]`,
      ) as HTMLElement;
    act(() => linkThere("b").focus());
    const elsewhere = [...other.querySelectorAll("button")].find(
      (el) => el.textContent === "Elsewhere",
    ) as HTMLElement;
    act(() => elsewhere.focus());
    fireEvent.click(elsewhere);
    expect(
      other
        .querySelector('[data-testid="doing"] [data-slot=board-card]')
        ?.getAttribute("data-testid"),
    ).toBe("b");
    expect(other.activeElement).toBe(other.body);
  });
});
