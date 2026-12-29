import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LANE_TARGET, LANE_TINT } from "@orz/themes";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  type CSSProperties,
  memo,
  Profiler,
  type ReactNode,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANE_EDGE } from "../../themes/src/surfaces.ts";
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
  type BoardLabels,
  type BoardMove,
  BoardPlaceholder,
  type BoardRow,
  type BoardTint,
  moveCards,
  useBoardRows,
} from "../src/components/board.tsx";
import { Checkbox } from "../src/components/checkbox.tsx";
import { tagInk } from "../src/lib/tag-color.ts";
import { readPart } from "../src/names/index.ts";
import { buttonCascaded } from "./button-css.ts";
import { utilityRules } from "./compiled-selectors.ts";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";
import {
  drawn as classDraws,
  compiledFile,
  type PartLooks,
  partCascaded,
  partDeclaration,
  partLength,
  px,
} from "./part-css.ts";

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
  start = START,
  onMove,
  apply = true,
  late,
  clears,
  gap,
  landsAt,
  count,
  drawn,
  card,
  footer = [],
  initialSelected = [],
  onSelectedChange,
  selectable = true,
  initialFolded = [],
  onFoldedChange,
  foldable = false,
  labels,
  disabled,
  canMove,
  header,
  icon,
  inside,
  beside,
}: {
  /** The columns and their cards to start from. */
  start?: BoardColumnPlaces[];
  onMove?: (move: BoardMove) => void;
  /** Without it a move the board hands over changes nothing, as one the app turns down. */
  apply?: boolean;
  /** Applies a move that many ms after it is handed over, as a store that tells of it late. */
  late?: number;
  /** Clears the ticks as a move is handed over, or that many ms after. */
  clears?: true | number;
  /** The space between the cards, which a column's own styles would give it. */
  gap?: number;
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
  /** The columns folded to start with, which the example holds. */
  initialFolded?: string[];
  /** Hears each change of the folded columns. */
  onFoldedChange?: (folded: string[]) => void;
  /** With it the board is given `onFoldedChange`, and its headers their buttons to fold. */
  foldable?: boolean;
  labels?: Partial<BoardLabels>;
  /** More for a column's header to hold, after its title. */
  header?: (column: string) => ReactNode;
  disabled?: boolean;
  canMove?: (id: string) => boolean;
  /** The icon a card's box draws until it shows, by the card's id. */
  icon?: (id: string) => ReactNode;
  /** More for a card to hold, after its box; `move` changes the board as an app's own control would. */
  inside?: (id: string, move: (move: BoardMove) => void) => ReactNode;
  /** What stands beside the board, out of it. */
  beside?: (move: (move: BoardMove) => void) => ReactNode;
}) {
  const [columns, setColumns] = useState(() =>
    start.map((column) => ({
      ...column,
      landsAt: landsAt?.[column.id],
      count: count?.[column.id],
    })),
  );
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [folded, setFolded] = useState<string[]>(initialFolded);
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
      folded={folded}
      onFoldedChange={
        foldable
          ? (next) => {
              onFoldedChange?.(next);
              setFolded(next);
            }
          : undefined
      }
      labels={labels}
      disabled={disabled}
      canMove={canMove}
      onMove={(each) => {
        onMove?.(each);
        if (apply && late === undefined) move(each);
        else if (apply) setTimeout(() => move(each), late);
        if (clears === true) setSelected([]);
        else if (clears !== undefined)
          setTimeout(() => setSelected([]), clears);
      }}
    >
      {columns.map((column) => (
        <BoardColumn key={column.id} id={column.id} data-testid={column.id}>
          <BoardColumnHeader>
            <BoardColumnTitle>{NAMES[column.id]}</BoardColumnTitle>
            {header?.(column.id)}
          </BoardColumnHeader>
          <BoardCards
            style={gap === undefined ? undefined : { rowGap: `${gap}px` }}
          >
            {column.items.length === 0 && (
              <BoardColumnEmpty>Nothing</BoardColumnEmpty>
            )}
            {column.items
              .filter((id) => drawn?.(column.id, id) ?? true)
              .map((id) => (
                <BoardCard key={id} id={id} data-testid={id} {...card?.(id)}>
                  <BoardCardLink href={`#${id}`}>Card {id}</BoardCardLink>
                  <BoardCardSelect id={id} icon={icon?.(id)} />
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
    const weight = partCascaded(link("a"), "font-weight");
    expect(weight).toBe(
      classDraws("board-card-link", "font-medium", "font-weight"),
    );
    expect(weight).not.toBe(
      classDraws("board-card-link", "font-semibold", "font-weight"),
    );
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

  // Read from the right, the board's first column stands at its right end.
  it("moves a card to the side of the page the arrow points to where it is read from the right (UI-702)", () => {
    const onMove = vi.fn();
    render(<Example onMove={onMove} />);
    screen.getByRole("group", { name: "Board" }).style.direction = "rtl";
    const press = (key: string) =>
      fireEvent.keyDown(link("b"), { key, altKey: true });
    link("b").focus();
    press("ArrowRight");
    expect(onMove).not.toHaveBeenCalled();
    press("ArrowLeft");
    expect(order("doing")).toEqual(["d", "b"]);
    expect(said()).toBe("Card b moved to Doing, 2 of 2");
    expect(document.activeElement).toBe(link("b"));
    press("ArrowLeft");
    expect(order("done")).toEqual(["b"]);
    press("ArrowRight");
    press("ArrowUp");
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

  it("ticks cards from boxes drawn over an icon, a range with Shift, in the board's order (UI-495)", () => {
    render(<Example icon={() => <svg />} />);
    expect(box("a").getAttribute("aria-label")).toBe("Select Card a");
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

/**
 * Each column's left and right edge as `lay` places them: 200 wide, a folded one 40, 12 apart,
 * less how far the board has scrolled.
 */
function spans() {
  let left = -(
    document.querySelector<HTMLElement>("[data-slot=board]")?.scrollLeft ?? 0
  );
  return [
    ...document.querySelectorAll<HTMLElement>("[data-slot=board-column]"),
  ].map((el) => {
    const width = el.hasAttribute("data-folded") ? 40 : 200;
    const span = { el, left, right: left + width };
    left += width + 12;
    return span;
  });
}

// Columns 200 wide, a folded one 40, and 12 apart, their cards shown from 50 down to 600; cards
// and the open place 40 tall and 8 apart, from 50 down, less how far the column has scrolled.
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
    const span = spans().find((each) => each.el === columnEl);
    const left = span?.left ?? 0;
    const width = span ? span.right - span.left : 200;
    if (slot === "board-column" || slot === "board-cards") {
      const top = slot === "board-column" ? 0 : 50;
      return {
        left,
        right: left + width,
        top,
        bottom: 600,
        width,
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

// Under a drag the board keeps the cards from hovering, and their text from being selected, by
// holding the pointer and turning down `selectstart`: styles the cards inherit, pointer-events
// and user-select, restyled every element of every card as a drag began and ended (UI-505).
describe("Board drag, kept off the cards (UI-505)", () => {
  let restore: () => void;
  beforeEach(() => {
    restore = lay();
  });
  afterEach(() => {
    restore();
    vi.useRealTimers();
  });
  const root = () => document.querySelector("[data-slot=board]") as HTMLElement;
  /** Whether a selection starting in `el` now is turned down. */
  const refused = (el: Element) => {
    const event = new Event("selectstart", { bubbles: true, cancelable: true });
    el.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("holds a mouse's pointer on the board from the lift to the release", async () => {
    render(<Example />);
    grab("a", 100, 70);
    await pointer("pointermove", 102, 72);
    expect(root().hasPointerCapture(1)).toBe(false);
    await pointer("pointermove", 320, 120);
    expect(root().hasPointerCapture(1)).toBe(true);
    await pointer("pointerup", 320, 120);
    expect(root().hasPointerCapture(1)).toBe(false);
  });

  it("lets the pointer go as Escape calls the drag off, the button still down", async () => {
    render(<Example />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    await act(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(root().hasPointerCapture(1)).toBe(false);
  });

  it("leaves a finger's pointer with the node it came down on", () => {
    vi.useFakeTimers();
    render(<Example />);
    fireEvent.pointerDown(screen.getByTestId("a"), {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: "touch",
      clientX: 100,
      clientY: 70,
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(true);
    expect(root().hasPointerCapture(1)).toBe(false);
  });

  it("turns down a selection from a press on a card until the release, and no other", async () => {
    render(<Example />);
    expect(refused(link("b"))).toBe(false);
    grab("a", 100, 70);
    expect(refused(link("a"))).toBe(true);
    await pointer("pointermove", 320, 120);
    expect(refused(link("b"))).toBe(true);
    await pointer("pointerup", 320, 120);
    expect(refused(link("b"))).toBe(false);
  });
});

// iOS picks a word from a finger held half a second without a `selectstart` to turn down, and scrolls
// the board to its end as it goes on selecting under the drag, so the card dropped into another
// column (UI-733). What it asks is whether the thing under the finger can be selected, and by then
// the board has lifted the card: first the card, then the copy, has to say no.
describe("Board under a held finger (UI-733)", () => {
  let restore: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    restore = lay();
  });
  afterEach(() => {
    restore();
    vi.useRealTimers();
  });
  const at = { pointerId: 1, isPrimary: true, button: 0, pointerType: "touch" };
  const touch = { touch: true };
  const ghost = () =>
    document.querySelector("[data-slot=board-ghost]") as HTMLElement;
  /** Holds a finger on card `a` until it lifts, wandering to `y` on the way. */
  const hold = (y = 70) => {
    fireEvent.pointerDown(screen.getByTestId("a"), {
      ...at,
      clientX: 100,
      clientY: 70,
    });
    act(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", { ...at, clientX: 100, clientY: y }),
      );
      vi.advanceTimersByTime(400);
    });
  };
  const selects = (id: string, looks = {}) =>
    partCascaded(screen.getByTestId(id), "user-select", looks);

  it("selects no word of a card a finger can lift, from before it is held", () => {
    render(<Example canMove={(id) => id !== "b"} />);
    // In the base file, so with the look off too.
    expect(
      partDeclaration(screen.getByTestId("a"), "user-select", touch),
    ).toMatchObject({ value: "none", layer: "orz.base" });
    // A card that stays where it is keeps its words to copy, and so does each under a mouse.
    expect(selects("b", touch)).toBeUndefined();
    expect(selects("a")).toBeUndefined();
  });

  it("leaves the words of every card on a board whose cards do not move", () => {
    render(<Example disabled />);
    for (const id of ["a", "b", "d"])
      expect(selects(id, touch)).toBeUndefined();
  });

  it("follows the board as its cards come to move and no longer do", () => {
    const { rerender } = render(<Example disabled />);
    rerender(<Example />);
    expect(selects("a", touch)).toBe("none");
    rerender(<Example canMove={() => false} />);
    expect(selects("a", touch)).toBeUndefined();
  });

  it("lays the copy under the finger, which selects nothing there and follows no link", () => {
    render(<Example />);
    hold();
    const copy = ghost().firstElementChild as HTMLElement;
    for (const looks of [touch, {}]) {
      expect(partCascaded(ghost(), "pointer-events", looks)).toBe("auto");
      expect(partCascaded(ghost(), "user-select", looks)).toBe("none");
      expect(partCascaded(copy, "pointer-events", looks)).toBe("none");
    }
    // Let go, it glides over cards a tap may be meant for.
    ghost().setAttribute("data-settling", "");
    expect(partCascaded(ghost(), "pointer-events", touch)).toBe("none");
  });

  it("lifts the copy where the finger has wandered to, not where it came down", () => {
    render(<Example />);
    const { left, top } = screen.getByTestId("a").getBoundingClientRect();
    hold(64);
    expect(ghost().style.transform).toBe(`translate(${left}px, ${top - 6}px)`);
  });

  it("leaves a mouse what lies under the copy", () => {
    render(<Example />);
    grab("a", 100, 70);
    act(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          ...at,
          pointerType: "mouse",
          clientX: 320,
          clientY: 120,
        }),
      );
    });
    for (const looks of [touch, {}])
      expect(partCascaded(ghost(), "pointer-events", looks)).toBe("none");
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

// The copy goes from a transition's end or a frame, where React would render the cards after the
// next paint: a frame would show the place open and empty (UI-491).
describe("Board drop, as the copy goes", () => {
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
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  const ghost = () =>
    document.querySelector<HTMLElement>("[data-slot=board-ghost]");

  /** What the board shows of card `id` each time `copy` is taken off the page. */
  function seenAsGone(copy: HTMLElement | null, id: string) {
    if (!copy) throw new Error("no copy");
    const seen: { shown: boolean; open: boolean }[] = [];
    const remove = copy.remove.bind(copy);
    vi.spyOn(copy, "remove").mockImplementation(() => {
      seen.push({
        shown: !screen.getByTestId(id).hasAttribute("data-dragging"),
        open: document.querySelector("[data-slot=board-placeholder]") !== null,
      });
      remove();
    });
    return seen;
  }

  it("shows the card where it landed, the place closed, in the frame the copy goes", async () => {
    render(<Example />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const copy = ghost();
    const seen = seenAsGone(copy, "a");
    await pointer("pointerup", 320, 120);
    // Nothing eases the copy here: it goes in the frame after the release.
    rest(20);
    expect(seen).toEqual([{ shown: true, open: false }]);
    expect(copy?.isConnected).toBe(false);
    expect(order("doing")).toEqual(["d", "a"]);
  });

  it("shows it once the copy's glide into the place ends", async () => {
    render(<Example />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const copy = ghost();
    copy?.style.setProperty("transition-property", "transform");
    copy?.style.setProperty("transition-duration", "150ms");
    const seen = seenAsGone(copy, "a");
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(copy?.hasAttribute("data-settling")).toBe(true);
    expect(seen).toEqual([]);
    act(() => {
      copy?.dispatchEvent(new Event("transitionend"));
    });
    expect(seen).toEqual([{ shown: true, open: false }]);
  });

  it("puts the card in place in the frame after the release when nothing eases the copy, though a duration stays", async () => {
    // As reduced motion leaves it: `transition-none` takes the properties alone.
    render(<Example />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const copy = ghost();
    copy?.style.setProperty("transition-property", "none");
    copy?.style.setProperty("transition-duration", "150ms");
    const seen = seenAsGone(copy, "a");
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(seen).toEqual([{ shown: true, open: false }]);
  });

  it("shows the card back in its place when Escape calls the drag off", async () => {
    render(<Example />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const seen = seenAsGone(ghost(), "a");
    await act(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    rest(20);
    expect(seen).toEqual([{ shown: true, open: false }]);
    expect(order("todo")).toEqual(["a", "b", "c"]);
  });
});

// A glide ends between two frames, and its end is heard in the later, which drew the card a step
// on from the copy's last frame, a few pixels on a glide across two columns. The frame before the
// end draws the copy where it lands and the next the card; a late frame that skips that one
// leaves the copy over the card for a frame (UI-497). The browser's own frames are the probe's,
// on the card; here, the board's reading of the glide's clock.
describe("Board copy's last frame (UI-497)", () => {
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
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  /**
   * Lets a go over Doing, its copy gliding for `ms` as the browser reports it on the fake clock,
   * with what eases inside it beside: the copy's look, ending with the glide, and something
   * endless. Each animation notes when the board finishes it, from the glide's start.
   */
  async function glide(ms = 150, moves = true) {
    render(<Example />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    const copy = ghost?.querySelector<HTMLElement>("[data-slot=board-card]");
    if (!ghost || !copy) throw new Error("no copy");
    ghost.style.setProperty("transition-property", "transform");
    ghost.style.setProperty("transition-duration", "150ms");
    await pointer("pointerup", 320, 120);
    // The frame the glide starts in.
    rest(20);
    const start = performance.now();
    const made = (target: Element, endTime: number) => {
      const animation = {
        effect: {
          target,
          getComputedTiming: () => ({
            endTime,
            localTime: animation.at ?? performance.now() - start,
          }),
        },
        at: undefined as number | undefined,
        finish: vi.fn(() => {
          animation.at = performance.now() - start;
        }),
      };
      return animation;
    };
    const own = made(ghost, ms);
    const look = made(copy, ms);
    const endless = made(copy, Number.POSITIVE_INFINITY);
    const read = vi
      .spyOn(ghost, "getAnimations")
      .mockReturnValue(
        (moves
          ? [own, look, endless]
          : [look, endless]) as unknown as Animation[],
      );
    const board = screen.getByRole("group", { name: "Board" });
    return { ghost, own, look, endless, read, board };
  }

  it("draws the copy where it lands in the last frame before its glide ends, and the card in the next", async () => {
    const { ghost, own, look, endless, board } = await glide();
    for (let i = 0; i < 12 && own.at === undefined; i++) rest(16);
    expect(own.finish).toHaveBeenCalledOnce();
    expect(look.finish).toHaveBeenCalledOnce();
    expect(endless.finish).not.toHaveBeenCalled();
    // With less than a frame to go: the next frame comes at or past the end.
    const left = 150 - (own.at ?? 0);
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(16 + 1);
    expect(board.hasAttribute("data-dragging")).toBe(true);
    expect(ghost.isConnected).toBe(true);
    rest(16);
    expect(board.hasAttribute("data-dragging")).toBe(false);
    expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(false);
    expect(ghost.isConnected).toBe(false);
  });

  it("draws the copy's look as the card's in the last frame before it ends, where the copy glides nowhere", async () => {
    // Let go just where it was lifted: only its lift eases off.
    const { ghost, look, board } = await glide(150, false);
    for (let i = 0; i < 12 && look.at === undefined; i++) rest(16);
    const left = 150 - (look.at ?? 0);
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(16 + 1);
    expect(ghost.isConnected).toBe(true);
    rest(16);
    expect(board.hasAttribute("data-dragging")).toBe(false);
    expect(ghost.isConnected).toBe(false);
  });

  it("keeps the copy over the card for a frame, drawn where it lands, when a late frame skips the glide's last", async () => {
    const { ghost, own, look, endless, board } = await glide();
    rest(16);
    rest(16);
    expect(own.finish).not.toHaveBeenCalled();
    // Its end is heard while the last frame drew it well short of where it lands.
    act(() => {
      ghost.dispatchEvent(new Event("transitionend"));
    });
    expect(own.finish).toHaveBeenCalledOnce();
    expect(look.finish).toHaveBeenCalledOnce();
    expect(endless.finish).not.toHaveBeenCalled();
    expect(board.hasAttribute("data-dragging")).toBe(false);
    expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(false);
    expect(ghost.isConnected).toBe(true);
    // The next frame draws the card, the copy over it (UI-501); the one after, the card alone.
    rest(16);
    expect(ghost.isConnected).toBe(true);
    rest(16);
    expect(ghost.isConnected).toBe(false);
  });

  it("lets the copy go with its glide's end once a frame has drawn it where it lands", async () => {
    // Over before the second frame of it, whenever the first comes.
    const { ghost, own, board } = await glide(8);
    rest(16);
    rest(16);
    act(() => {
      ghost.dispatchEvent(new Event("transitionend"));
    });
    expect(own.finish).not.toHaveBeenCalled();
    expect(board.hasAttribute("data-dragging")).toBe(false);
    expect(ghost.isConnected).toBe(false);
  });

  it("stops reading the glide once the board is gone", async () => {
    const { read } = await glide();
    rest(16);
    expect(read).toHaveBeenCalled();
    cleanup();
    rest(16);
    const calls = read.mock.calls.length;
    rest(64);
    expect(read.mock.calls.length).toBe(calls);
  });

  // A frame the page held up, the app rendering the move say, says nothing of when the next
  // comes: judged by it, the copy landed with half its glide to go (UI-501).
  describe("after a long frame (UI-501)", () => {
    /**
     * Takes the frames over from the fake clock: each `frame(ms)` comes `ms` after the last and
     * runs what was asked for before it, after `heard`, which a frame dispatches first, as it
     * does a transition's end.
     */
    function frames() {
      let asked: { id: number; run: FrameRequestCallback }[] = [];
      let ids = 0;
      vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(
        (run) => {
          asked.push({ id: ++ids, run });
          return ids;
        },
      );
      vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((id) => {
        asked = asked.filter((each) => each.id !== id);
      });
      return (ms: number, heard?: () => void) =>
        act(() => {
          vi.advanceTimersByTime(ms);
          heard?.();
          const now = performance.now();
          const due = asked;
          asked = [];
          for (const each of due) each.run(now);
        });
    }

    it("draws the copy where it lands only in the glide's last frame, though the frame after its first came late", async () => {
      const frame = frames();
      const { ghost, own, look, board } = await glide();
      // The frame the glide starts in, then its first read, with no gap between frames yet.
      frame(16);
      frame(16);
      // Held up 80ms: the glide has 38ms to go, more than a frame.
      frame(80);
      expect(own.finish).not.toHaveBeenCalled();
      expect(look.finish).not.toHaveBeenCalled();
      for (let i = 0; i < 6 && own.at === undefined; i++) frame(16);
      const left = 150 - (own.at ?? 0);
      expect(left).toBeGreaterThan(0);
      expect(left).toBeLessThanOrEqual(16 + 1);
      expect(ghost.isConnected).toBe(true);
      frame(16);
      expect(board.hasAttribute("data-dragging")).toBe(false);
      expect(ghost.isConnected).toBe(false);
    });

    it("still judges by a quicker display's frames", async () => {
      const frame = frames();
      const { own } = await glide();
      frame(8);
      frame(8);
      frame(80);
      for (let i = 0; i < 12 && own.at === undefined; i++) frame(8);
      const left = 150 - (own.at ?? 0);
      expect(left).toBeGreaterThan(0);
      expect(left).toBeLessThanOrEqual(8 + 1);
    });

    it("draws the copy over the card in the frame its end is heard in, and the card alone in the next", async () => {
      const frame = frames();
      const { ghost, own, board } = await glide();
      frame(16);
      frame(16);
      frame(16);
      expect(own.finish).not.toHaveBeenCalled();
      // Held up past the glide's end: the next frame dispatches the end before its callbacks.
      frame(150, () => ghost.dispatchEvent(new Event("transitionend")));
      expect(own.finish).toHaveBeenCalledOnce();
      expect(board.hasAttribute("data-dragging")).toBe(false);
      expect(screen.getByTestId("a").hasAttribute("data-dragging")).toBe(false);
      expect(ghost.isConnected).toBe(true);
      frame(16);
      expect(ghost.isConnected).toBe(false);
    });
  });
});

// What the copy looks like held and let go is its classes' (board-copy-look.test.tsx); here, that
// the board lets it go as the glide starts (UI-492).
describe("Board copy, let go", () => {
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
    restore();
  });
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  /** Lifts ticked a and b, and gives the copy a glide, as its classes do in a browser. */
  async function lift() {
    render(<Example initialSelected={["a", "b"]} />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    ghost?.style.setProperty("transition-property", "transform");
    ghost?.style.setProperty("transition-duration", "150ms");
    const copy = ghost?.querySelector<HTMLElement>("[data-slot=board-card]");
    if (!ghost || !copy) throw new Error("no copy");
    return { ghost, copy };
  }

  it("takes off its held look and its stacked edges as it glides into place", async () => {
    const { ghost, copy } = await lift();
    expect(copy.hasAttribute("data-held")).toBe(true);
    expect(copy.style.boxShadow).toContain("10px 10px");
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(ghost.hasAttribute("data-settling")).toBe(true);
    expect(copy.hasAttribute("data-held")).toBe(false);
    expect(copy.hasAttribute("data-lifted")).toBe(true);
    expect(copy.style.boxShadow).toBe("");
  });

  it("marks the board while the copy fills the place, so the place's edge fades under it", async () => {
    const { copy } = await lift();
    const board = screen.getByRole("group", { name: "Board" });
    expect(board.hasAttribute("data-settling")).toBe(false);
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(board.hasAttribute("data-settling")).toBe(true);
    act(() => {
      copy.dispatchEvent(new Event("transitionend", { bubbles: true }));
    });
    expect(board.hasAttribute("data-settling")).toBe(false);
    expect(board.hasAttribute("data-dragging")).toBe(false);
  });

  it("goes once its glide or its look has eased, not as what fades inside it ends", async () => {
    const { ghost, copy } = await lift();
    await pointer("pointerup", 320, 120);
    rest(20);
    const badge = ghost.lastElementChild;
    const box = copy.querySelector("[role=checkbox]");
    act(() => {
      badge?.dispatchEvent(new Event("transitionend", { bubbles: true }));
      box?.dispatchEvent(new Event("transitionend", { bubbles: true }));
    });
    expect(ghost.isConnected).toBe(true);
    act(() => {
      copy.dispatchEvent(new Event("transitionend", { bubbles: true }));
    });
    expect(ghost.isConnected).toBe(false);
  });
});

// The copy's box shows as the card's will once the copy lands: let go where nothing hovers that
// card, it goes in the glide; where the pointer rests on it, the card holds it up from its first
// frame until the browser's hover, a frame or more behind, has it (UI-493). Which looks these
// attributes draw is board-copy-look.test.tsx's.
describe("Board copy's box, let go (UI-493)", () => {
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
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  /**
   * Lifts a over Doing, where it would land after d, at 98–138 down Doing's 212–412, and gives
   * the copy a glide, as its classes do in a browser.
   */
  async function carry(props: Parameters<typeof Example>[0] = {}) {
    render(<Example {...props} />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    const copy = ghost?.querySelector<HTMLElement>("[data-slot=board-card]");
    if (!ghost || !copy) throw new Error("no copy");
    ghost.style.setProperty("transition-property", "transform");
    ghost.style.setProperty("transition-duration", "150ms");
    return { ghost, copy };
  }
  const land = (ghost: HTMLElement) =>
    act(() => {
      ghost.dispatchEvent(new Event("transitionend"));
    });

  it("shows the box as hovered on the copy while it is held, and the board's ticks there", async () => {
    const { ghost, copy } = await carry();
    expect(copy.hasAttribute("data-hovered")).toBe(true);
    expect(ghost.hasAttribute("data-selecting")).toBe(false);
    await pointer("pointerup", 320, 120);
    rest(20);
    land(ghost);
    cleanup();
    const ticked = await carry({ initialSelected: ["c"] });
    expect(ticked.ghost.hasAttribute("data-selecting")).toBe(true);
  });

  it("lets the copy's box go as the glide starts, where the pointer rests off the place it lands", async () => {
    const { ghost, copy } = await carry();
    // Still after d, the place a step above.
    await pointer("pointermove", 320, 200);
    await pointer("pointerup", 320, 200);
    expect(copy.hasAttribute("data-hovered")).toBe(true);
    rest(20);
    expect(ghost.hasAttribute("data-settling")).toBe(true);
    expect(copy.hasAttribute("data-hovered")).toBe(false);
    land(ghost);
    expect(screen.getByTestId("a").hasAttribute("data-hovered")).toBe(false);
  });

  it("lets it go as Escape puts the card back away from the pointer", async () => {
    const { ghost, copy } = await carry();
    await act(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    rest(20);
    expect(copy.hasAttribute("data-hovered")).toBe(false);
    land(ghost);
    expect(screen.getByTestId("a").hasAttribute("data-hovered")).toBe(false);
  });

  it("keeps it where the card lands under the pointer, on the card from the frame it shows, until the browser's hover has it", async () => {
    const { ghost, copy } = await carry();
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(copy.hasAttribute("data-hovered")).toBe(true);
    const card = screen.getByTestId("a");
    let hover = false;
    const matches = card.matches.bind(card);
    vi.spyOn(card, "matches").mockImplementation((selector) =>
      selector === ":hover" ? hover : matches(selector),
    );
    // Marked before the render that shows it, so its first style has the box up: the box's own
    // fade would otherwise bring it in from nothing once the hover came.
    const shown: boolean[] = [];
    const remove = card.removeAttribute.bind(card);
    vi.spyOn(card, "removeAttribute").mockImplementation((name) => {
      if (name === "data-dragging")
        shown.push(card.hasAttribute("data-hovered"));
      remove(name);
    });
    land(ghost);
    expect(shown).toEqual([true]);
    expect(card.hasAttribute("data-hovered")).toBe(true);
    rest(32);
    expect(card.hasAttribute("data-hovered")).toBe(true);
    hover = true;
    rest(16);
    expect(card.hasAttribute("data-hovered")).toBe(false);
  });

  it("lets it go from the card after a glide's length, should the browser's hover never come", async () => {
    const { ghost } = await carry();
    await pointer("pointerup", 320, 120);
    rest(20);
    land(ghost);
    const card = screen.getByTestId("a");
    expect(card.hasAttribute("data-hovered")).toBe(true);
    rest(150);
    expect(card.hasAttribute("data-hovered")).toBe(true);
    rest(50);
    expect(card.hasAttribute("data-hovered")).toBe(false);
  });

  it("marks no hover under a finger, held or let go, wherever it lets go", async () => {
    render(<Example />);
    fireEvent.pointerDown(screen.getByTestId("a"), {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: "touch",
      clientX: 100,
      clientY: 70,
    });
    rest(400);
    await pointer("pointermove", 320, 120);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    const copy = ghost?.firstElementChild;
    expect(copy?.hasAttribute("data-hovered")).toBe(false);
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(copy?.hasAttribute("data-hovered")).toBe(false);
    rest(200);
    expect(screen.getByTestId("a").hasAttribute("data-hovered")).toBe(false);
  });

  it("lets it go into a folded column's strip, which draws no card", async () => {
    render(<Example foldable initialFolded={["doing"]} />);
    grab("a", 100, 70);
    // Doing's strip, 212–252.
    await pointer("pointermove", 230, 120);
    const copy = document.querySelector(
      "[data-slot=board-ghost] [data-slot=board-card]",
    );
    await pointer("pointerup", 230, 120);
    rest(20);
    expect(copy?.hasAttribute("data-hovered")).toBe(false);
  });
});

// A stack lands in the board's order, so the grabbed card need not be its first: as the copy
// settles, the board lets the other cards down where they land, keeps open the grabbed card's
// place alone, and glides the copy into that (UI-496).
describe("Board stack, let down (UI-496)", () => {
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
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  const ghost = () =>
    document.querySelector<HTMLElement>("[data-slot=board-ghost]");
  const places = () => [
    ...document.querySelectorAll<HTMLElement>("[data-slot=board-placeholder]"),
  ];
  const shown = (id: string) =>
    !screen.getByTestId(id).hasAttribute("data-dragging");
  const landing = (id: string) =>
    screen.getByTestId(id).hasAttribute("data-landing");
  /** Gives the copy a glide, as its classes do in a browser, and returns it. */
  const gliding = () => {
    const copy = ghost();
    if (!copy) throw new Error("no copy");
    copy.style.setProperty("transition-property", "transform");
    copy.style.setProperty("transition-duration", "150ms");
    return copy;
  };

  it("glides the copy into the grabbed card's own place where it is not the first, the others let down beside it", async () => {
    const onMove = vi.fn();
    render(<Example initialSelected={["a", "b"]} onMove={onMove} />);
    // b, the second of the stack, into Doing after d.
    grab("b", 100, 110);
    await pointer("pointermove", 320, 120);
    const copy = gliding();
    expect(places()).toHaveLength(1);
    expect(places()[0]?.style.height).toBe("80px");
    await pointer("pointerup", 320, 120);
    // In the board's order, whichever card was grabbed.
    expect(onMove).toHaveBeenCalledWith({
      ids: ["a", "b"],
      to: { column: "doing", index: 1 },
    });
    expect(order("doing")).toEqual(["d", "a", "b"]);
    rest(20);
    // d, a, then b's place: 50, 98, 146 down Doing at 212.
    const [place] = places();
    expect(places()).toHaveLength(1);
    expect(place?.style.height).toBe("40px");
    expect(place?.style.order).toBe("4");
    expect(screen.getByTestId("a").style.order).toBe("3");
    expect(copy.style.transform).toBe("translate(212px, 146px)");
    expect(shown("a")).toBe(true);
    expect(landing("a")).toBe(true);
    expect(shown("b")).toBe(false);
    act(() => {
      copy.dispatchEvent(new Event("transitionend"));
    });
    expect(shown("b")).toBe(true);
    expect(landing("a")).toBe(false);
    expect(places()).toHaveLength(0);
  });

  it("keeps the grabbed card's place first where it leads the stack", async () => {
    render(<Example initialSelected={["a", "b"]} />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const copy = gliding();
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(places()[0]?.style.order).toBe("2");
    expect(copy.style.transform).toBe("translate(212px, 98px)");
    expect(landing("b")).toBe(true);
    expect(landing("a")).toBe(false);
  });

  it("leaves the place open whole while the app has yet to make the move", async () => {
    render(<Example initialSelected={["a", "b"]} apply={false} />);
    grab("b", 100, 110);
    await pointer("pointermove", 320, 120);
    const copy = gliding();
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(places()).toHaveLength(1);
    expect(places()[0]?.style.height).toBe("80px");
    // To b's share of it, under a's 40 (UI-498).
    expect(copy.style.transform).toBe("translate(212px, 138px)");
    expect(shown("a")).toBe(false);
    expect(landing("a")).toBe(false);
  });

  it("puts each card back where it stood when Escape calls a stack off, and slides the card between them back", async () => {
    const set = vi.spyOn(CSSStyleDeclaration.prototype, "setProperty");
    render(<Example initialSelected={["a", "c"]} />);
    grab("c", 100, 160);
    await pointer("pointermove", 320, 120);
    const copy = gliding();
    await act(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    // The stack's place, under b, until the copy settles.
    expect(places()[0]?.style.height).toBe("80px");
    set.mockClear();
    rest(20);
    // a, b, then c's own place: 50, 98, 146 down To do.
    expect(places()).toHaveLength(1);
    expect(places()[0]?.style.height).toBe("40px");
    expect(copy.style.transform).toBe("translate(0px, 146px)");
    expect(landing("a")).toBe(true);
    // b moves down a place as a comes back above it: it slides there.
    expect(set).toHaveBeenCalledWith("translate", "0 -48px");
    expect(screen.getByTestId("b").hasAttribute("data-shifting")).toBe(true);
    act(() => {
      copy.dispatchEvent(new Event("transitionend"));
    });
    expect(order("todo")).toEqual(["a", "b", "c"]);
  });

  it("lets nothing down for a single card", async () => {
    render(<Example />);
    grab("b", 100, 110);
    await pointer("pointermove", 320, 120);
    const copy = gliding();
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(document.querySelector("[data-landing]")).toBeNull();
    expect(copy.style.transform).toBe("translate(212px, 98px)");
  });
});

// The copy is cloned from the card as it was lifted, ticks and all. An app may clear the ticks
// as it moves the cards: as the copy glides, it takes on the ticks the board shows by then, so
// its ring, edge and box ease off with its shadow, and its box shows the card's own tick
// (UI-500). Which looks the attributes draw is board-copy-look.test.tsx's.
describe("Board copy's ticks, let go (UI-500)", () => {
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
    restore();
  });
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  /** Lifts ticked a over Doing: the copy's holder, the copy and the copy's box to tick. */
  async function lift(props: Parameters<typeof Example>[0] = {}) {
    render(<Example initialSelected={["a", "b"]} {...props} />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    const copy = ghost?.querySelector<HTMLElement>("[data-slot=board-card]");
    const check = copy?.querySelector<HTMLElement>("[role=checkbox]");
    if (!ghost || !copy || !check) throw new Error("no copy");
    ghost.style.setProperty("transition-property", "transform");
    ghost.style.setProperty("transition-duration", "150ms");
    expect(ghost.hasAttribute("data-selecting")).toBe(true);
    expect(copy.hasAttribute("data-selected")).toBe(true);
    expect(check.getAttribute("data-state")).toBe("checked");
    return { ghost, copy, check };
  }
  const unticked = (check: HTMLElement) => ({
    state: check.getAttribute("data-state"),
    checked: check.getAttribute("aria-checked"),
    mark: check.querySelector("[data-slot=checkbox-indicator]") !== null,
  });

  it("takes the ticks off the copy as it glides, where the app clears them on the drop", async () => {
    // Let go where a lands, under the pointer: its box stays, and shows the card's tick.
    const { ghost, copy, check } = await lift({ clears: true });
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(ghost.hasAttribute("data-settling")).toBe(true);
    expect(copy.hasAttribute("data-hovered")).toBe(true);
    expect(ghost.hasAttribute("data-selecting")).toBe(false);
    expect(copy.hasAttribute("data-selected")).toBe(false);
    expect(unticked(check)).toEqual({
      state: "unchecked",
      checked: "false",
      mark: false,
    });
  });

  it("leaves the tick in a box that goes in the glide, which fades with it", async () => {
    // Doing keeps its own order: a lands at its top, off the pointer, and shows no box.
    const { ghost, copy, check } = await lift({
      clears: true,
      landsAt: { doing: 0 },
    });
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(copy.hasAttribute("data-hovered")).toBe(false);
    expect(ghost.hasAttribute("data-selecting")).toBe(false);
    expect(copy.hasAttribute("data-selected")).toBe(false);
    expect(check.getAttribute("data-state")).toBe("checked");
  });

  it("keeps them where the app keeps the ticks", async () => {
    const { ghost, copy, check } = await lift();
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(ghost.hasAttribute("data-selecting")).toBe(true);
    expect(copy.hasAttribute("data-selected")).toBe(true);
    expect(check.getAttribute("data-state")).toBe("checked");
  });

  it("takes them off later in the glide, where the app clears the ticks a task after the drop", async () => {
    const { ghost, copy, check } = await lift({ clears: 30 });
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(copy.hasAttribute("data-selected")).toBe(true);
    rest(20);
    expect(ghost.hasAttribute("data-selecting")).toBe(false);
    expect(copy.hasAttribute("data-selected")).toBe(false);
    expect(check.getAttribute("data-state")).toBe("unchecked");
  });
});

// An app whose store tells the board of a move late, one that notifies its subscribers on a
// timeout say, shows the cards in their new column a frame or more after the drop. The board
// works out where the grabbed card lands from the move it handed over, the stack in its order at
// the place, and glides the copy there at once; it lets the other cards down, fading in, once the
// app shows them (UI-498).
describe("Board stack, moved late (UI-498)", () => {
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
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  const ghost = () =>
    document.querySelector<HTMLElement>("[data-slot=board-ghost]");
  const places = () => [
    ...document.querySelectorAll<HTMLElement>("[data-slot=board-placeholder]"),
  ];
  const shown = (id: string) =>
    !screen.getByTestId(id).hasAttribute("data-dragging");
  const landing = (id: string) =>
    screen.getByTestId(id).hasAttribute("data-landing");
  const gliding = () => {
    const copy = ghost();
    if (!copy) throw new Error("no copy");
    copy.style.setProperty("transition-property", "transform");
    copy.style.setProperty("transition-duration", "150ms");
    return copy;
  };

  it("glides the copy straight to where the grabbed card lands, before the app shows the move", async () => {
    // Cards 40 tall, 8 apart: the lay of the board's tests, here in its styles too.
    render(
      <Example
        initialSelected={["a", "b"]}
        landsAt={{ doing: 0 }}
        late={30}
        gap={8}
      />,
    );
    grab("b", 100, 110);
    await pointer("pointermove", 320, 120);
    const copy = gliding();
    await pointer("pointerup", 320, 120);
    rest(20);
    // Not moved yet. a and b land first in Doing, b second: under a, 98 down.
    expect(order("doing")).toEqual(["d"]);
    expect(places()[0]?.style.height).toBe("88px");
    expect(copy.style.transform).toBe("translate(212px, 98px)");
    expect(shown("a")).toBe(false);
    rest(16);
    rest(16);
    // Moved: b's place alone stays open, where the copy was already going.
    expect(order("doing")).toEqual(["a", "b", "d"]);
    expect(places()).toHaveLength(1);
    expect(places()[0]?.style.height).toBe("40px");
    expect(copy.style.transform).toBe("translate(212px, 98px)");
    expect(shown("a")).toBe(true);
    expect(landing("a")).toBe(true);
    expect(shown("b")).toBe(false);
    act(() => {
      copy.dispatchEvent(new Event("transitionend"));
    });
    expect(shown("b")).toBe(true);
    expect(places()).toHaveLength(0);
  });

  it("turns the copy to the grabbed card's place where the app puts the stack elsewhere than its move said", async () => {
    // The app lands the stack after d, though the move asked for Doing's top.
    const start = [
      { id: "todo", items: ["a", "b", "c"] },
      { id: "doing", items: ["d"] },
      { id: "done", items: [] },
    ];
    function Elsewhere() {
      const [columns, setColumns] = useState(start);
      return (
        <Board
          aria-label="Board"
          columns={columns}
          selected={["a", "b"]}
          onSelectedChange={() => {}}
          onMove={(each) =>
            setTimeout(
              () =>
                setColumns((now) =>
                  moveCards(now, each.ids, { column: "doing", index: 1 }),
                ),
              30,
            )
          }
        >
          {columns.map((column) => (
            <BoardColumn key={column.id} id={column.id} data-testid={column.id}>
              <BoardCards style={{ rowGap: "8px" }}>
                {column.items.map((id) => (
                  <BoardCard key={id} id={id} data-testid={id}>
                    <BoardCardLink href={`#${id}`}>Card {id}</BoardCardLink>
                  </BoardCard>
                ))}
              </BoardCards>
            </BoardColumn>
          ))}
        </Board>
      );
    }
    render(<Elsewhere />);
    grab("b", 100, 110);
    // Over Doing's top half: the place opens above d.
    await pointer("pointermove", 320, 60);
    const copy = gliding();
    await pointer("pointerup", 320, 60);
    rest(20);
    expect(copy.style.transform).toBe("translate(212px, 98px)");
    rest(16);
    rest(16);
    expect(order("doing")).toEqual(["d", "a", "b"]);
    // d, a, then b's place: 146 down.
    expect(copy.style.transform).toBe("translate(212px, 146px)");
  });

  it("keeps the stack's place open whole, the copy going to its card's share, while the app has yet to show the move", async () => {
    render(<Example initialSelected={["a", "b"]} late={500} gap={8} />);
    grab("b", 100, 110);
    await pointer("pointermove", 320, 120);
    const copy = gliding();
    await pointer("pointerup", 320, 120);
    rest(20);
    // d, then the stack's place at 98, b's share of it 48 further down.
    expect(places()[0]?.style.height).toBe("88px");
    expect(copy.style.transform).toBe("translate(212px, 146px)");
    expect(shown("a")).toBe(false);
    expect(landing("a")).toBe(false);
  });
});

// Until the app shows a stack's move, the place stays open for the whole stack, and the copy
// glides into the grabbed card's share of it. Whether the pointer rests on the card as it lands
// is judged by that share, the first card's too: judged by the whole place, a copy let go over
// the cards under it would keep its box until the move showed, then fade it too late (UI-504).
describe("Board stack's copy box, the move shown late (UI-504)", () => {
  let restore: () => void;
  let laid: () => void;
  beforeEach(() => {
    restore = lay();
    // The place as tall as the stack, as a browser lays it out; `lay` draws every row 40 tall.
    const proto = HTMLElement.prototype;
    const rows = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function (this: HTMLElement) {
      const r = rows.call(this);
      if (this.dataset.slot !== "board-placeholder") return r;
      const height = Number.parseFloat(this.style.height) || r.height;
      return { ...r, height, bottom: r.top + height } as DOMRect;
    };
    laid = () => {
      proto.getBoundingClientRect = rows;
    };
    vi.useFakeTimers();
  });
  afterEach(() => {
    act(() => {
      vi.runOnlyPendingTimers();
    });
    vi.useRealTimers();
    laid();
    restore();
  });
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  /**
   * Lifts `id` of the stack a, b over Doing, lets it go at `y`, and reads whether the copy shows
   * its box as hovered once it glides, and still once the app shows the move, 30ms on. The place
   * opens after d, 98 down Doing, 88 tall: a's share is 98–138, b's 146–186.
   */
  async function hovered(id: string, y: number) {
    render(
      <Example initialSelected={["a", "b"]} late={30} gap={8} clears={true} />,
    );
    grab(id, 100, id === "a" ? 70 : 110);
    await pointer("pointermove", 320, y);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    const copy = ghost?.querySelector<HTMLElement>("[data-slot=board-card]");
    if (!ghost || !copy) throw new Error("no copy");
    ghost.style.setProperty("transition-property", "transform");
    ghost.style.setProperty("transition-duration", "150ms");
    expect(
      document.querySelector<HTMLElement>("[data-slot=board-placeholder]")
        ?.style.height,
    ).toBe("88px");
    await pointer("pointerup", 320, y);
    rest(20);
    const gliding = copy.hasAttribute("data-hovered");
    rest(16);
    rest(16);
    expect(order("doing")).toEqual(["d", "a", "b"]);
    const shown = copy.hasAttribute("data-hovered");
    cleanup();
    return [gliding, shown];
  }

  it("judges the first card by its own share, not the whole place", async () => {
    expect(await hovered("a", 120)).toEqual([true, true]);
    expect(await hovered("a", 160)).toEqual([false, false]);
  });

  it("judges a card after the first by its own share", async () => {
    expect(await hovered("b", 120)).toEqual([false, false]);
    expect(await hovered("b", 160)).toEqual([true, true]);
  });
});

// Each part draws from its own share of what the board holds, and draws again only when that
// share changes: an app that renders the board again with the same cards, a drag that moves the
// place, or a drop, draws again only the cards whose place or look changes (UI-506). The app's
// cards and columns here are memoized, as an app's that minds its renders are, and each card
// stands in a Profiler, which hears any render inside it.
describe("Board renders, only what changes (UI-506)", () => {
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
    restore();
  });
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  const START_LONG: BoardColumnPlaces[] = [
    { id: "todo", items: ["a", "b", "c"] },
    { id: "doing", items: ["d", "e"] },
    { id: "done", items: ["f"] },
  ];
  let drawn: string[] = [];
  const heard = (id: string) => drawn.push(id);
  const Card = memo(function Card({ id }: { id: string }) {
    return (
      <Profiler id={id} onRender={heard}>
        <BoardCard id={id} data-testid={id}>
          <BoardCardLink href={`#${id}`}>Card {id}</BoardCardLink>
          <BoardCardSelect id={id} />
        </BoardCard>
      </Profiler>
    );
  });
  const Column = memo(function Column({
    id,
    items,
  }: {
    id: string;
    items: readonly string[];
  }) {
    return (
      <Profiler id={`column ${id}`} onRender={heard}>
        <BoardColumn id={id} data-testid={id}>
          <BoardColumnHeader>
            <BoardColumnTitle>{NAMES[id]}</BoardColumnTitle>
          </BoardColumnHeader>
          <BoardCards>
            {items.map((each) => (
              <Card key={each} id={each} />
            ))}
          </BoardCards>
        </BoardColumn>
      </Profiler>
    );
  });
  /**
   * Renders itself again on `again`, handing the board equal props anew. With `ticks`, it does
   * not move the cards dropped but ticks them that many ms after the drop.
   */
  function App({ ticks }: { ticks?: number }) {
    const [columns, setColumns] = useState(START_LONG);
    const [selected, setSelected] = useState<string[]>([]);
    const [, setTimes] = useState(0);
    return (
      <>
        <button type="button" onClick={() => setTimes((n) => n + 1)}>
          again
        </button>
        <Board
          aria-label="Board"
          columns={columns.map((column) => ({ ...column }))}
          selected={[...selected]}
          onSelectedChange={setSelected}
          onFoldedChange={() => {}}
          labels={{ select: (name) => `Tick ${name}` }}
          onMove={(move) => {
            if (ticks === undefined)
              setColumns((now) => moveCards(now, move.ids, move.to));
            else setTimeout(() => setSelected([...move.ids]), ticks);
          }}
        >
          {columns.map((column) => (
            <Column key={column.id} id={column.id} items={column.items} />
          ))}
        </Board>
      </>
    );
  }

  it("draws no card or column again when the app renders the board with the same cards", () => {
    render(<App />);
    drawn = [];
    fireEvent.click(screen.getByRole("button", { name: "again" }));
    expect(drawn).toEqual([]);
  });

  // A column's Profiler hears its cards' renders as well as its own.
  const cards = () =>
    new Set(drawn.filter((each) => !each.startsWith("column")));

  it("draws again only the card ticked", () => {
    render(<App />);
    drawn = [];
    fireEvent.click(box("b"));
    expect(cards()).toEqual(new Set(["b"]));
    expect(drawn).not.toContain("column doing");
  });

  it("draws no card as the place moves within a column, and on the drop only the cards of the column it lands in", async () => {
    render(<App />);
    grab("a", 100, 70);
    // Over Doing, above d, then between d and e.
    await pointer("pointermove", 320, 60);
    drawn = [];
    await pointer("pointermove", 320, 100);
    expect(cards()).toEqual(new Set());
    drawn = [];
    await pointer("pointerup", 320, 100);
    rest(20);
    expect(order("doing")).toEqual(["d", "a", "e"]);
    // a lands, and d and e stand in their order again; To do's and Done's stay as drawn.
    expect(cards()).toEqual(new Set(["a", "d", "e"]));
    expect(drawn).not.toContain("column done");
  });

  it("gives a gliding copy the tick its card's box draws a render after the board's", async () => {
    render(<App ticks={30} />);
    grab("a", 100, 70);
    await pointer("pointermove", 320, 120);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    const check = ghost?.querySelector("[role=checkbox]");
    if (!ghost || !check) throw new Error("no copy");
    ghost.style.setProperty("transition-property", "transform");
    ghost.style.setProperty("transition-duration", "150ms");
    await pointer("pointerup", 320, 120);
    rest(20);
    expect(check.getAttribute("data-state")).toBe("unchecked");
    // The tick, then the frames after it.
    rest(20);
    rest(20);
    expect(check.getAttribute("data-state")).toBe("checked");
    expect(check.querySelector("[data-slot=checkbox-indicator]")).not.toBe(
      null,
    );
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
  folded,
}: {
  onMove?: (move: BoardMove) => void;
  /** Where cards moved into Done land, which then keeps its own order. */
  landsAt?: number;
  /** The columns folded, each with its button to open it. */
  folded?: string[];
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
        folded={folded}
        onFoldedChange={folded && (() => {})}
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

// A column of rows draws no card the drag lifted: let go, the card is drawn afresh, and one
// that lands under the pointer is marked hovered as it is drawn, as a column's own card is, so
// its box shows from its first frame and does not wait for the browser's hover (UI-499).
describe("Board card let go under the pointer in a column of rows (UI-499)", () => {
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
    restore();
  });
  /**
   * Lifts d21 down Done, scrolled to its 20th row, three rows down, and lets it go there: where
   * the pointer is, or, Done keeping its own order, back in its own place.
   */
  async function drop(landsAt?: number) {
    render(<Virtual landsAt={landsAt} />);
    listOf("done").scrollTop = 20 * 48;
    const y = 50 + 4 * 48 + 20;
    grab("d21", 332, 50 + 48 + 20);
    await pointer("pointermove", 332, y);
    const place = document.querySelector<HTMLElement>(
      "[data-slot=board-placeholder]",
    );
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    if (!place || !ghost) throw new Error("no place");
    ghost.style.setProperty("transition-property", "transform");
    ghost.style.setProperty("transition-duration", "150ms");
    const { top, bottom } = place.getBoundingClientRect();
    await pointer("pointerup", 332, y);
    act(() => {
      vi.advanceTimersByTime(20);
    });
    // Lifted, it is no row of Done's.
    expect(screen.queryByTestId("d21")).toBeNull();
    act(() => {
      ghost.dispatchEvent(new Event("transitionend"));
    });
    return { card: screen.getByTestId("d21"), under: y >= top && y < bottom };
  }

  it("marks the card hovered as it is drawn where it lands under the pointer", async () => {
    const { card, under } = await drop();
    expect(under).toBe(true);
    expect(card.hasAttribute("data-hovered")).toBe(true);
  });

  it("leaves it unmarked where it lands off the pointer", async () => {
    const { card, under } = await drop(0);
    expect(under).toBe(false);
    expect(card.hasAttribute("data-hovered")).toBe(false);
  });
});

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
        const span = spans().find((each) => x >= each.left && x < each.right);
        const column = span?.el;
        if (!column || y < 0) return [board, ...OUT()];
        const under = [column, board, ...OUT()];
        const head = column.querySelector("[data-slot=board-column-header]");
        if (y < 50) {
          const control = head?.querySelector("[role=checkbox]");
          return [...(control ? [control] : []), head, ...under];
        }
        // A folded column has no list: the strip itself is all there is.
        const list = column.querySelector("[data-slot=board-cards]");
        if (!list) return under;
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

  // The icon lies under the box, which takes a press on it; a press on the icon itself is in the
  // box's cell all the same.
  it("starts from a box drawn over an icon, or from the icon, and leaves Shift to its range (UI-495)", async () => {
    const heard = vi.fn();
    render(
      <Example
        inside={tags}
        icon={(id) => <svg data-testid={`icon-${id}`} />}
        onSelectedChange={heard}
      />,
    );
    pressBox("a");
    expect(root().hasAttribute("data-sweeping")).toBe(true);
    await toCard("b");
    await up();
    expect(ticked()).toEqual(["a", "b"]);
    const { x, y } = spot("c");
    down(screen.getByTestId("icon-c"), x, y);
    expect(root().hasAttribute("data-sweeping")).toBe(true);
    await toCard("d");
    await up();
    expect(ticked()).toEqual(["a", "b", "c", "d"]);
    fireEvent.click(box("a"));
    expect(ticked()).toEqual(["b", "c", "d"]);
    pressBox("b", { shiftKey: true });
    expect(root().hasAttribute("data-sweeping")).toBe(false);
    await up();
    fireEvent.click(box("c"), { shiftKey: true });
    expect(ticked()).toEqual(["d"]);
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

  it("crosses a folded column's strip without ticking its cards (UI-486)", async () => {
    const heard = vi.fn();
    render(
      <Example
        start={[
          { id: "todo", items: ["a"] },
          { id: "doing", items: ["c"] },
          { id: "done", items: ["d"] },
        ]}
        initialFolded={["doing"]}
        inside={tags}
        onSelectedChange={heard}
      />,
    );
    // To do 0–200, Doing folded 212–252, Done 264–464: from a's box to d's title.
    pressBox("a");
    await pointer("pointermove", 330, 60);
    await up();
    expect(heard).toHaveBeenLastCalledWith(["a", "d"]);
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

const foldButton = (name: string) => screen.getByRole("button", { name });

describe("Board folded columns (UI-486)", () => {
  // The strip sets its header on its side (`writing-mode: vertical-rl`), where a logical side
  // turns with it: `padding-inline` is the header's top and bottom there. So what takes the open
  // header's room at its left and right away names those sides; part-css reads `padding-inline`
  // as left and right whatever the writing mode, which a cascade read could not tell apart.
  it("takes the open header's left and right room away in a strip, by their names", () => {
    const rules = ["board.css", "board.base.css"].flatMap((file) =>
      utilityRules(compiledFile(file), { layers: true }),
    );
    const strip = rules.filter((rule) =>
      /\[data-folded\][^ ]* \.orz-board-column-header$/.test(rule.selector),
    );
    const declared = strip.flatMap((rule) => rule.declarations);
    expect(declared).toContain("writing-mode: vertical-rl");
    for (const side of ["padding-left", "padding-right"])
      expect(
        declared.some((each) => each.startsWith(`${side}:`)),
        side,
      ).toBe(true);
    expect(
      declared.filter((each) =>
        /^(padding|margin)-(inline|block)\b/.test(each),
      ),
    ).toEqual([]);
  });

  it("draws a button to fold each column with onFoldedChange, and none without", () => {
    const { unmount } = render(<Example foldable initialFolded={["done"]} />);
    expect(foldButton("Fold To do")).toBeTruthy();
    expect(foldButton("Fold Doing")).toBeTruthy();
    expect(foldButton("Unfold Done")).toBeTruthy();
    unmount();
    render(<Example initialFolded={["done"]} />);
    expect(document.querySelector("[data-slot=board-column-fold]")).toBeNull();
    expect(screen.getByTestId("done").hasAttribute("data-folded")).toBe(true);
  });

  it("names its buttons with labels, the column's name, or its title once drawn", () => {
    render(
      <Example
        foldable
        initialFolded={["doing"]}
        labels={{
          fold: (column) => `Collapse ${column}`,
          unfold: (column) => `Expand ${column}`,
        }}
      />,
    );
    expect(foldButton("Collapse To do")).toBeTruthy();
    expect(foldButton("Expand Doing")).toBeTruthy();
    cleanup();
    const board = (
      <Board
        columns={[
          { id: "todo", items: [] },
          { id: "done", items: [] },
        ]}
        onMove={() => {}}
        folded={["done"]}
        onFoldedChange={() => {}}
      >
        <BoardColumn id="todo">
          <BoardColumnHeader>
            <BoardColumnTitle>To do</BoardColumnTitle>
          </BoardColumnHeader>
        </BoardColumn>
        <BoardColumn id="done" name="Done">
          <BoardColumnHeader>
            <BoardColumnTitle>Done and dusted</BoardColumnTitle>
          </BoardColumnHeader>
        </BoardColumn>
      </Board>
    );
    // On the server there is no title to read yet: the column's id stands in for it.
    const html = renderToStaticMarkup(board);
    expect(html).toContain('aria-label="Fold todo"');
    expect(html).toContain('aria-label="Unfold Done"');
    render(board);
    expect(foldButton("Fold To do")).toBeTruthy();
    expect(foldButton("Unfold Done")).toBeTruthy();
  });

  it("folds and opens a column from its button, in the board's order, and keeps the focus on it", () => {
    const heard = vi.fn();
    render(
      <Example foldable initialFolded={["done"]} onFoldedChange={heard} />,
    );
    const button = foldButton("Fold To do");
    button.focus();
    fireEvent.click(button);
    expect(heard).toHaveBeenLastCalledWith(["todo", "done"]);
    expect(button.getAttribute("aria-label")).toBe("Unfold To do");
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(heard).toHaveBeenLastCalledWith(["done"]);
    expect(button.getAttribute("aria-label")).toBe("Fold To do");
    expect(document.activeElement).toBe(button);
  });

  it("keeps the folded ids of a column not on the board, after the board's", () => {
    const heard = vi.fn();
    render(
      <Example
        foldable
        initialFolded={["archived", "done"]}
        onFoldedChange={heard}
      />,
    );
    fireEvent.click(foldButton("Fold To do"));
    expect(heard).toHaveBeenLastCalledWith(["todo", "done", "archived"]);
  });

  it("stretches a folded column's button over its whole strip", () => {
    render(<Example foldable initialFolded={["done"]} />);
    const strip = screen.getByTestId("done");
    const button = foldButton("Unfold Done");
    // The strip places the button's ::before, not the button, nor its hit area on touch, nor
    // a press's nudge, which would shrink the ::before and send the click to the header.
    expect(partCascaded(strip, "position")).toBe("relative");
    const before = { pseudo: "::before" } as const;
    expect(partCascaded(button, "position", before)).toBe("absolute");
    expect(partCascaded(button, "inset", before)).toBe("0");
    expect(partCascaded(button, "content", before)).toBeDefined();
    // A Button is relative from its own CSS, which the board's static wins over; it nudges
    // when held, and on touch contains its layout, both of which the strip's key takes off.
    for (const touch of [false, true]) {
      expect(buttonCascaded(button, "position", { touch })).toBe("static");
      expect(buttonCascaded(button, "translate", { touch, active: true })).toBe(
        "none",
      );
    }
    expect(buttonCascaded(button, "contain", { touch: true })).toBe("none");
    // The open key keeps the Button's own.
    const open = foldButton("Fold To do");
    expect(buttonCascaded(open, "position")).toBe("relative");
    expect(partCascaded(open, "content", before)).toBeUndefined();
  });

  it("draws none of a folded column's cards, nor what it shows empty or at its foot", () => {
    render(
      <Example foldable initialFolded={["todo", "done"]} footer={["todo"]} />,
    );
    expect(order("todo")).toEqual([]);
    expect(screen.queryByTestId("todo-footer")).toBeNull();
    expect(
      screen.getByTestId("todo").querySelector("[data-slot=board-cards]"),
    ).toBeNull();
    expect(screen.getByTestId("done").textContent).not.toContain("Nothing");
    // Its title still names it, in its section.
    expect(screen.getByTestId("todo").querySelector("h3")?.textContent).toBe(
      "To do",
    );
  });

  it("asks a folded column that draws its own rows for none of them", () => {
    const scrollToRow = vi.fn();
    render(<Virtual folded={["done"]} scrollToRow={scrollToRow} />);
    expect(
      screen.getByTestId("done").querySelector("[data-slot=board-card]"),
    ).toBeNull();
    link("a").focus();
    fireEvent.keyDown(link("a"), { key: "ArrowRight", altKey: true });
    expect(scrollToRow).not.toHaveBeenCalled();
  });

  it("shows the button where the pointer can hover once the header has it or the focus does", () => {
    render(<Example foldable initialFolded={["done"]} />);
    const key = foldButton("Fold To do");
    const header = key.closest("[data-slot=board-column-header]");
    const board = key.closest("[data-slot=board]");
    if (!header || !board) throw new Error("no header or board");
    const opacity = (el: Element, looks: PartLooks = {}) =>
      partCascaded(el, "opacity", looks) ?? "1";
    // Where the pointer can hover, it waits for the pointer on its header, or the focus.
    expect(opacity(key)).toBe("0");
    header.setAttribute("data-hover", "");
    expect(opacity(key)).toBe("1");
    header.removeAttribute("data-hover");
    expect(opacity(key, { focusVisible: true })).toBe("1");
    // Where it cannot, it shows throughout; the strip's key shows either way.
    expect(opacity(key, { touch: true })).toBe("1");
    const strip = foldButton("Unfold Done");
    for (const touch of [false, true])
      expect(opacity(strip, { touch })).toBe("1");
    // Nothing else hides it but a drag.
    for (const touch of [false, true])
      expect(partCascaded(key, "visibility", { touch })).toBeUndefined();
    board.setAttribute("data-dragging", "");
    expect(partCascaded(key, "visibility")).toBe("hidden");
    expect(partCascaded(key, "pointer-events")).toBe("none");
  });
});

describe("Board folded columns, by key (UI-486)", () => {
  it("moves a card with Alt and an arrow to a folded column's top, says so, and gives the focus to its button", () => {
    const onMove = vi.fn();
    render(
      <Example
        start={[
          { id: "todo", items: ["a"] },
          { id: "doing", items: ["b", "c"] },
          { id: "done", items: ["x", "y"] },
        ]}
        foldable
        initialFolded={["done"]}
        onMove={onMove}
      />,
    );
    link("c").focus();
    fireEvent.keyDown(link("c"), { key: "ArrowRight", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith({
      ids: ["c"],
      to: { column: "done", index: 0 },
    });
    expect(said()).toBe("Card c moved to Done, 1 of 3");
    const strip = foldButton("Unfold Done");
    expect(document.activeElement).toBe(strip);
    expect(strip.getAttribute("aria-keyshortcuts")).toBe(
      "Alt+ArrowLeft Alt+ArrowRight",
    );
    // From the strip's button, Alt and an arrow move the same card on, named as it was.
    fireEvent.keyDown(strip, { key: "ArrowLeft", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith({
      ids: ["c"],
      to: { column: "doing", index: 0 },
    });
    expect(said()).toBe("Card c moved to Doing, 1 of 2");
    expect(document.activeElement).toBe(link("c"));
    expect(strip.getAttribute("aria-keyshortcuts")).toBeNull();
  });

  it("moves the card on from strip to strip, and stops once the focus leaves the button", () => {
    const onMove = vi.fn();
    render(
      <Example foldable initialFolded={["doing", "done"]} onMove={onMove} />,
    );
    link("a").focus();
    fireEvent.keyDown(link("a"), { key: "ArrowRight", altKey: true });
    const doing = foldButton("Unfold Doing");
    expect(document.activeElement).toBe(doing);
    fireEvent.keyDown(doing, { key: "ArrowRight", altKey: true });
    expect(onMove).toHaveBeenLastCalledWith({
      ids: ["a"],
      to: { column: "done", index: 0 },
    });
    expect(said()).toBe("Card a moved to Done, 1 of 1");
    const done = foldButton("Unfold Done");
    expect(document.activeElement).toBe(done);
    expect(doing.getAttribute("aria-keyshortcuts")).toBeNull();

    act(() => link("b").focus());
    act(() => done.focus());
    expect(done.getAttribute("aria-keyshortcuts")).toBeNull();
    onMove.mockClear();
    fireEvent.keyDown(done, { key: "ArrowLeft", altKey: true });
    expect(onMove).not.toHaveBeenCalled();
  });

  it("moves it on to the side the arrow points to where the board is read from the right (UI-702)", () => {
    render(<Example foldable initialFolded={["doing", "done"]} />);
    screen.getByRole("group", { name: "Board" }).style.direction = "rtl";
    link("a").focus();
    fireEvent.keyDown(link("a"), { key: "ArrowLeft", altKey: true });
    const doing = foldButton("Unfold Doing");
    expect(document.activeElement).toBe(doing);
    fireEvent.keyDown(doing, { key: "ArrowLeft", altKey: true });
    expect(said()).toBe("Card a moved to Done, 1 of 1");
    fireEvent.keyDown(foldButton("Unfold Done"), {
      key: "ArrowRight",
      altKey: true,
    });
    expect(document.activeElement).toBe(doing);
    fireEvent.keyDown(doing, { key: "ArrowRight", altKey: true });
    expect(order("todo")).toContain("a");
    expect(document.activeElement).toBe(link("a"));
  });

  it("stops moving the card on after a press anywhere", () => {
    const onMove = vi.fn();
    render(<Example foldable initialFolded={["done"]} onMove={onMove} />);
    link("d").focus();
    fireEvent.keyDown(link("d"), { key: "ArrowRight", altKey: true });
    const done = foldButton("Unfold Done");
    expect(document.activeElement).toBe(done);
    fireEvent.pointerDown(done);
    onMove.mockClear();
    fireEvent.keyDown(done, { key: "ArrowLeft", altKey: true });
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe("Board folded columns and the ticks (UI-486)", () => {
  it("runs a Shift-click's range past a folded column's cards", () => {
    const heard = vi.fn();
    render(
      <Example
        start={[
          { id: "todo", items: ["a", "b"] },
          { id: "doing", items: ["c"] },
          { id: "done", items: ["d"] },
        ]}
        initialFolded={["doing"]}
        onSelectedChange={heard}
      />,
    );
    fireEvent.click(box("a"));
    fireEvent.click(box("d"), { shiftKey: true });
    expect(heard).toHaveBeenLastCalledWith(["a", "b", "d"]);
  });

  it("takes a column's cards out of the ticks as its button folds it", () => {
    const heard = vi.fn();
    const folds = vi.fn();
    render(
      <Example
        foldable
        initialSelected={["a", "d"]}
        onSelectedChange={heard}
        onFoldedChange={folds}
      />,
    );
    fireEvent.click(foldButton("Fold To do"));
    expect(heard).toHaveBeenCalledExactlyOnceWith(["d"]);
    expect(folds).toHaveBeenCalledExactlyOnceWith(["todo"]);
    fireEvent.click(foldButton("Fold Done"));
    expect(heard).toHaveBeenCalledOnce();
  });

  it("leaves a folded column's ticked cards behind when a ticked card moves", () => {
    const onMove = vi.fn();
    render(
      <Example
        initialSelected={["a", "d"]}
        initialFolded={["todo"]}
        onMove={onMove}
      />,
    );
    link("d").focus();
    fireEvent.keyDown(link("d"), { key: "ArrowRight", altKey: true });
    expect(onMove).toHaveBeenCalledWith({
      ids: ["d"],
      to: { column: "done", index: 0 },
    });
  });
});

describe("Board folded columns under a drag (UI-486)", () => {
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
  const rest = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  // To do 0–200, Doing 212–412, Done folded 424–464.
  it("drops a card on a strip at its top, wherever the pointer is, and fades the copy into it", async () => {
    const onMove = vi.fn();
    render(
      <Example
        start={[
          { id: "todo", items: ["a", "b", "c"] },
          { id: "doing", items: ["d"] },
          { id: "done", items: ["x", "y"] },
        ]}
        initialFolded={["done"]}
        onMove={onMove}
      />,
    );
    grab("a", 100, 70);
    await pointer("pointermove", 444, 400);
    expect(screen.getByTestId("done").hasAttribute("data-target")).toBe(true);
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    await pointer("pointerup", 444, 400);
    expect(onMove).toHaveBeenCalledExactlyOnceWith({
      ids: ["a"],
      to: { column: "done", index: 0 },
    });
    rest(20);
    expect(ghost?.hasAttribute("data-vanishing")).toBe(true);
    expect(ghost?.style.transform).toBe("translate(424px, 0px)");
  });

  it("drops the ticked cards on a strip in the board's order", async () => {
    const onMove = vi.fn();
    render(
      <Example
        initialSelected={["c", "a"]}
        initialFolded={["done"]}
        onMove={onMove}
      />,
    );
    grab("c", 100, 170);
    await pointer("pointermove", 444, 100);
    await pointer("pointerup", 444, 100);
    expect(onMove).toHaveBeenCalledExactlyOnceWith({
      ids: ["a", "c"],
      to: { column: "done", index: 0 },
    });
  });

  it("drops a card on the strip of a column with landsAt where it says", async () => {
    const onMove = vi.fn();
    render(
      <Example
        start={[
          { id: "todo", items: ["a"] },
          { id: "doing", items: ["d"] },
          { id: "done", items: ["x", "y"] },
        ]}
        landsAt={{ done: 2 }}
        initialFolded={["done"]}
        onMove={onMove}
      />,
    );
    grab("a", 100, 70);
    await pointer("pointermove", 444, 70);
    await pointer("pointerup", 444, 70);
    expect(onMove).toHaveBeenCalledExactlyOnceWith({
      ids: ["a"],
      to: { column: "done", index: 2 },
    });
  });

  /** Sets the board's box, and how far it scrolls sideways. */
  const boardBox = (right: number, scrollWidth: number) => {
    const root = screen.getByRole("group", { name: "Board" });
    root.getBoundingClientRect = () =>
      ({
        left: 0,
        right,
        top: 0,
        bottom: 612,
        width: right,
        height: 612,
        x: 0,
        y: 0,
      }) as DOMRect;
    Object.defineProperty(root, "clientWidth", { value: right });
    Object.defineProperty(root, "scrollWidth", { value: scrollWidth });
    return root;
  };

  it("drops on a strip at the board's far end, which has nowhere further to scroll", async () => {
    const onMove = vi.fn();
    render(<Example initialFolded={["done"]} onMove={onMove} />);
    const root = boardBox(476, 476);
    const scrollBy = vi.fn();
    root.scrollBy = scrollBy;
    grab("a", 100, 70);
    // Within the board's end, where a drag resting scrolls it on.
    await pointer("pointermove", 456, 300);
    rest(1500);
    await pointer("pointerup", 456, 300);
    expect(scrollBy).not.toHaveBeenCalled();
    expect(onMove).toHaveBeenCalledExactlyOnceWith({
      ids: ["a"],
      to: { column: "done", index: 0 },
    });
  });

  it("scrolls the board sideways by the column it brings in, not the first", async () => {
    render(<Example initialFolded={["todo"]} />);
    // To do folded 0–40, Doing 52–252, Done 264–464, past the board's end at 300.
    const root = boardBox(300, 600);
    const scrollBy = vi.fn();
    root.scrollBy = scrollBy;
    grab("d", 100, 70);
    await pointer("pointermove", 290, 300);
    rest(400);
    expect(scrollBy).toHaveBeenCalledWith(
      expect.objectContaining({ left: 200 }),
    );
    await pointer("pointerup", 290, 300);
  });
});

describe("Board drag near its end (UI-691)", () => {
  /** How long a drag rests near the end before the board scrolls, and between two scrolls. */
  const DWELL_MS = 250;
  const REST_MS = 1000;
  /** How long the mocked scroll takes, a column over. */
  const GLIDE_MS = 320;
  // Six columns of three cards, 200 wide and 12 apart. The board shows 700: three whole, and
  // 64 of the fourth, from 636. The band where a drag scrolls it is the last 40, from 660.
  const VIEW = 700;
  const SIX = Array.from({ length: 6 }, (_, c) => ({
    id: `c${c}`,
    items: [0, 1, 2].map((i) => `c${c}-${i}`),
  }));
  const whole = (columns: number) => columns * 212 - 12;

  let restore: () => void;
  let onMove: ReturnType<typeof vi.fn<(move: BoardMove) => void>>;
  beforeEach(() => {
    restore = lay();
    onMove = vi.fn();
    vi.useFakeTimers();
  });
  afterEach(() => {
    act(() => {
      vi.runOnlyPendingTimers();
    });
    vi.useRealTimers();
    restore();
  });

  /** A board that scrolls as a browser's does, over some frames. Read from the right with `rtl`. */
  function draw(
    columns = SIX,
    {
      at = 0,
      view = VIEW,
      rtl = false,
      ...props
    }: { at?: number; view?: number; rtl?: boolean } & Omit<
      Parameters<typeof Example>[0],
      "start" | "onMove"
    > = {},
  ) {
    render(<Example start={columns} onMove={onMove} {...props} />);
    const root = screen.getByRole("group", { name: "Board" });
    const most = whole(columns.length) - view;
    if (rtl) {
      root.style.direction = "rtl";
      // The first column stands at the board's right end, the last scrolled out to the left.
      const plain = HTMLElement.prototype.getBoundingClientRect;
      for (const column of root.querySelectorAll<HTMLElement>(
        "[data-slot=board-column]",
      ))
        column.getBoundingClientRect = function (this: HTMLElement) {
          const from = plain.call(this).left + root.scrollLeft;
          const left = view - from - 200 - root.scrollLeft;
          return { left, right: left + 200, width: 200 } as DOMRect;
        };
    }
    const [from, to] = rtl ? [-most, 0] : [0, most];
    root.getBoundingClientRect = () =>
      ({ left: 0, right: view, top: 0, bottom: 612, width: view }) as DOMRect;
    Object.defineProperty(root, "clientWidth", { value: view });
    Object.defineProperty(root, "scrollWidth", { value: view + most });
    root.style.columnGap = "12px";
    root.scrollLeft = at;
    const scrollBy = vi.fn(({ left = 0 }: ScrollToOptions) => {
      const start = root.scrollLeft;
      const end = Math.min(to, Math.max(from, start + left));
      for (let ms = 16; ms <= GLIDE_MS; ms += 16)
        setTimeout(() => {
          root.scrollLeft = start + ((end - start) * ms) / GLIDE_MS;
          root.dispatchEvent(new Event("scroll"));
        }, ms);
    });
    root.scrollBy = scrollBy as typeof root.scrollBy;
    return { root, scrollBy };
  }

  /** The column the place is drawn open in. */
  const open = () =>
    document
      .querySelector("[data-slot=board-placeholder]")
      ?.closest<HTMLElement>("[data-slot=board-column]")?.dataset.testid;
  /** Each column the place is drawn in as the pointer rests for `ms`, in turn. */
  function rest(ms: number) {
    const drawn = [open()];
    for (let gone = 0; gone < ms; gone += 16) {
      act(() => {
        vi.advanceTimersByTime(Math.min(16, ms - gone));
      });
      if (open() !== drawn.at(-1)) drawn.push(open());
    }
    return drawn;
  }
  /** Lets go at `x`, and says where the card landed. */
  async function drop(x: number, y = 300) {
    await pointer("pointerup", x, y);
    return onMove.mock.lastCall?.[0].to.column;
  }

  it.each([
    ["in the band", 690, 0],
    ["in the band, a moment later", 690, 100],
    ["in the band, just before the board scrolls", 690, DWELL_MS - 20],
    ["past the board's end", 760, 0],
    ["short of the band", 650, 0],
  ])(
    "lands in the column peeking in under the pointer, let go %s",
    async (_, x, ms) => {
      const { scrollBy } = draw();
      grab("c1-0", 300, 70);
      await pointer("pointermove", x, 300);
      expect(rest(ms)).toEqual(["c3"]);
      expect(await drop(x)).toBe("c3");
      expect(scrollBy).not.toHaveBeenCalled();
    },
  );

  it("lands in the one peeking in at the left as well", async () => {
    // The last three whole, and the end of the third: 0 to 52.
    draw(SIX, { at: whole(6) - VIEW });
    grab("c4-0", 400, 70);
    await pointer("pointermove", 10, 300);
    expect(rest(100)).toEqual(["c2"]);
    expect(await drop(10)).toBe("c2");
  });

  it("keeps the place in that column while the scroll brings it in", async () => {
    const { root, scrollBy } = draw();
    grab("c1-0", 300, 70);
    await pointer("pointermove", 690, 300);
    expect(rest(DWELL_MS + GLIDE_MS + 100)).toEqual(["c3"]);
    expect(scrollBy).toHaveBeenCalledOnce();
    expect(root.scrollLeft).toBe(212);
    expect(await drop(690)).toBe("c3");
  });

  it("lands in the column the scroll brought in, not the next one peeking in after it", async () => {
    draw();
    grab("c1-0", 300, 70);
    await pointer("pointermove", 690, 300);
    rest(DWELL_MS + GLIDE_MS + 100);
    // The fifth now lies under the pointer, which trembles there.
    await pointer("pointermove", 688, 301);
    expect(open()).toBe("c3");
    expect(rest(REST_MS)).toEqual(["c3", "c4"]);
    expect(await drop(688)).toBe("c4");
  });

  it("goes by the pointer again once it has left the end and come back", async () => {
    draw();
    grab("c1-0", 300, 70);
    await pointer("pointermove", 690, 300);
    rest(DWELL_MS + GLIDE_MS + 100);
    await pointer("pointermove", 500, 300);
    expect(open()).toBe("c3");
    await pointer("pointermove", 690, 300);
    expect(open()).toBe("c4");
    expect(await drop(690)).toBe("c4");
  });

  it("leaves a card lifted from the column peeking in where it is", async () => {
    draw();
    grab("c3-0", 680, 70);
    await pointer("pointermove", 690, 60);
    expect(rest(DWELL_MS + GLIDE_MS + 100)).toEqual(["c3"]);
  });

  it("scrolls nothing at the board's end, and lands in its last column", async () => {
    const { scrollBy } = draw(SIX, { at: whole(6) - VIEW });
    grab("c4-0", 400, 70);
    await pointer("pointermove", 690, 300);
    expect(rest(DWELL_MS + REST_MS)).toEqual(["c5"]);
    expect(await drop(690)).toBe("c5");
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("lands in the second of two columns, the board as wide as one", async () => {
    draw(SIX.slice(0, 2), { view: 270 });
    grab("c0-0", 100, 70);
    await pointer("pointermove", 260, 300);
    expect(rest(DWELL_MS + GLIDE_MS + REST_MS)).toEqual(["c1"]);
    expect(await drop(260)).toBe("c1");
  });

  describe("let go while the board scrolls (UI-697)", () => {
    const copy = () =>
      document.querySelector<HTMLElement>("[data-slot=board-ghost]");
    const numbers = (value = "") =>
      (value.match(/-?[\d.]+/g) ?? []).map(Number);
    /** Where the copy glides to: its `transform`, and how far its `translate` takes it along. */
    const bound = () => {
      const [x = 0, y = 0] = numbers(copy()?.style.transform);
      const [dx = 0, dy = 0] = numbers(copy()?.style.translate);
      return { left: x + dx, top: y + dy };
    };
    const place = () => {
      const slot = document.querySelector("[data-slot=board-placeholder]");
      const { left, top } = (slot as HTMLElement).getBoundingClientRect();
      return { left, top };
    };
    /** Lets `id` go at 690, a part of the way through the scroll, its glide under way. */
    async function release(id: string, y: number, to = 300) {
      grab(id, 300, y);
      await pointer("pointermove", 690, to);
      rest(DWELL_MS + 96);
      copy()?.style.setProperty("transition-property", "transform");
      copy()?.style.setProperty("transition-duration", "150ms");
      expect(await drop(690, to)).toBe("c3");
    }
    /** What `read` says in each frame until the copy goes. */
    function frames<T>(read: () => T) {
      const said: T[] = [];
      for (let i = 0; i < 20; i++) {
        act(() => {
          vi.advanceTimersByTime(16);
        });
        if (!copy()) break;
        said.push(read());
      }
      return said;
    }

    it("takes the copy along to where its place is by then", async () => {
      const { root } = draw();
      await release("c1-0", 70);
      const before = root.scrollLeft;
      expect(before).toBeGreaterThan(0);
      expect(before).toBeLessThan(150);
      const said = frames(() => ({ copy: bound(), place: place() }));
      expect(copy()).toBeNull();
      expect(root.scrollLeft).toBeGreaterThan(before + 40);
      for (const each of said) expect(each.copy).toEqual(each.place);
      expect(new Set(said.map((each) => each.place.left)).size).toBeGreaterThan(
        5,
      );
    });

    it("takes a stack's copy to its card's place, the move shown on the way", async () => {
      draw(SIX, { initialSelected: ["c1-0", "c1-1"], late: 64, gap: 8 });
      await release("c1-1", 118);
      const said = frames(() => ({
        copy: bound(),
        place: place(),
        shown: order("c3").includes("c1-0"),
      }));
      const [first, last] = [said[0], said.at(-1)];
      expect(first?.shown).toBe(false);
      // The second of two: its share of the place still whole.
      expect(first?.copy.top).toBe((first?.place.top ?? 0) + 48);
      expect(last?.shown).toBe(true);
      expect(last?.copy).toEqual(last?.place);
      for (const { copy, place } of said) expect(copy.left).toBe(place.left);
    });

    it("lets the box go from the copy as the scroll takes it from under the pointer", async () => {
      draw();
      // Let go between the column's first two cards, where the place opens under the pointer.
      await release("c1-0", 70, 110);
      const hovered = frames(() =>
        copy()?.firstElementChild?.hasAttribute("data-hovered"),
      );
      expect(hovered[0]).toBe(true);
      expect(hovered.at(-1)).toBe(false);
      expect(screen.getByTestId("c1-0").hasAttribute("data-hovered")).toBe(
        false,
      );
    });
  });

  it("does the same read from the right, and scrolls on to the left there", async () => {
    const { root } = draw(SIX, { rtl: true });
    grab("c1-0", 400, 70);
    // The fourth shows from 0 to 64.
    await pointer("pointermove", 10, 300);
    expect(rest(100)).toEqual(["c3"]);
    expect(rest(DWELL_MS + GLIDE_MS)).toEqual(["c3"]);
    expect(root.scrollLeft).toBe(-212);
    expect(await drop(10)).toBe("c3");
  });
});

describe("Board column colours (UI-485)", () => {
  const column = (
    props: { color?: string; exact?: boolean },
    tint?: BoardTint,
  ) => {
    render(
      <Board
        aria-label="Board"
        columns={[{ id: "done", items: [] }]}
        onMove={() => {}}
        tint={tint}
      >
        <BoardColumn id="done" data-testid="done" {...props}>
          <BoardColumnHeader data-testid="done-header">Done</BoardColumnHeader>
        </BoardColumn>
      </Board>,
    );
    const el = screen.getByTestId("done");
    // The board says where a colour goes, once for all its columns; a column writes none.
    expect(
      readPart(screen.getByRole("group", { name: "Board" }), "board")?.tint,
    ).toBe(tint ?? "column");
    expect(el.hasAttribute("data-tint")).toBe(false);
    // The colour is mixed into the floor, the lane's whole or its head's, fading out down it.
    const floor = "var(--orz-groove-tint)";
    const lane = partCascaded(el, "background-color") === floor;
    const head = (partCascaded(el, "background-image") ?? "").includes(floor);
    const look = {
      color: el.getAttribute("data-color"),
      // Which of the two the colour is mixed into.
      tint: lane ? (head ? "both" : "column") : head ? "header" : null,
      ink: el.style.getPropertyValue("--orz-board-column-color"),
      ring: el.style.getPropertyValue("--orz-board-column-ring"),
    };
    cleanup();
    return look;
  };

  it("draws a name from the theme, exact or not, the whole lane by default", () => {
    const named = {
      color: "",
      tint: "column",
      ink: "var(--orz-tag-green)",
      ring: "var(--orz-tag-green)",
    };
    expect(column({ color: "green" })).toEqual(named);
    expect(column({ color: "green", exact: true })).toEqual(named);
    expect(column({ color: "green" }, "header")).toEqual({
      ...named,
      tint: "header",
    });
  });

  it("draws a value from the theme's tag colours, or as it is with exact, its ring the theme's", () => {
    const theme = tagInk("#22c55e");
    expect(column({ color: "#22c55e" })).toEqual({
      color: "",
      tint: "column",
      ink: theme,
      ring: theme,
    });
    expect(column({ color: "#22c55e", exact: true })).toEqual({
      color: "",
      tint: "column",
      ink: "#22c55e",
      ring: theme,
    });
  });

  it("sets nothing without a colour, or for a value that does not parse", () => {
    const none = { color: null, tint: null, ink: "", ring: "" };
    expect(column({})).toEqual(none);
    expect(column({ color: "nope", exact: true })).toEqual(none);
    expect(column({ color: "nope" }, "header")).toEqual(none);
  });

  // What an app stands in a lane, or half on it, is found by an edge held to the plain groove's.
  it("hands a darker edge down in a coloured lane on light, and the ink in a strip under a drag", () => {
    const edge = (color?: string, over = false) => {
      render(
        <Board
          columns={[{ id: "done", items: [] }]}
          onMove={() => {}}
          folded={over ? ["done"] : []}
        >
          <BoardColumn id="done" data-testid="done" color={color} />
        </Board>,
      );
      const lane = screen.getByTestId("done");
      if (over) lane.setAttribute("data-target", "");
      const read = [false, true].map((dark) => {
        const own = partCascaded(lane, "--orz-control-edge", { dark });
        if (own !== "var(--orz-board-lane-edge)") return own;
        const worked = partCascaded(
          screen.getByRole("group"),
          "--orz-board-lane-edge",
          { dark },
        );
        // The share of the theme's edge's lightness it is drawn at.
        if (worked === "var(--orz-control-edge)") return 1;
        return Number(
          /^oklch\(from var\(--orz-control-edge\) calc\(l \* ([\d.]+)\) c h\)$/.exec(
            worked ?? "",
          )?.[1],
        );
      });
      cleanup();
      return read;
    };
    for (const color of ["green", "#22c55e"])
      expect(edge(color)).toEqual([LANE_EDGE.light, LANE_EDGE.dark]);
    expect(edge("green", true)).toEqual([
      "var(--orz-foreground)",
      "var(--orz-foreground)",
    ]);
    // A plain lane's is the theme's, folded and under a drag too.
    expect(edge()).toEqual([undefined, undefined]);
    expect(edge(undefined, true)).toEqual([undefined, undefined]);
  });

  it("keeps a card's edge as its lane drew it on the copy a drag holds", async () => {
    const lift = async (color?: string) => {
      const { unmount } = render(
        <Board columns={[{ id: "done", items: ["a"] }]} onMove={() => {}}>
          <BoardColumn id="done" color={color}>
            <BoardCards>
              <BoardCard id="a" data-testid="card">
                A
              </BoardCard>
            </BoardCards>
          </BoardColumn>
        </Board>,
      );
      fireEvent.pointerDown(screen.getByTestId("card"), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "mouse",
        clientX: 10,
        clientY: 10,
      });
      await pointer("pointermove", 40, 40);
      const copy = document.querySelector(
        "[data-slot=board-ghost] [data-slot=board-card]",
      );
      if (!copy) throw new Error("no copy");
      const read = partCascaded(copy, "--orz-control-edge");
      unmount();
      return read;
    };
    expect(await lift("green")).toBe("var(--orz-board-lane-edge)");
    expect(await lift()).toBeUndefined();
  });

  // The cards of every lane start on one line, whatever its colour; a strip is as short as it can be.
  it("keeps a coloured header as tall as any, and a folded one as short", () => {
    const heights = (color?: string, folded = false) => {
      render(
        <Board
          columns={[{ id: "done", items: [] }]}
          onMove={() => {}}
          folded={folded ? ["done"] : []}
        >
          <BoardColumn id="done" color={color}>
            <BoardColumnHeader data-testid="done-header">
              Done
            </BoardColumnHeader>
          </BoardColumn>
        </Board>,
      );
      const header = screen.getByTestId("done-header");
      const read = [false, true].map(
        (touch) => partLength(header, "min-height", { touch }) ?? 0,
      );
      cleanup();
      return read;
    };
    const lane = [
      px("var(--orz-spacing-control-lg)"),
      px("var(--orz-spacing-touch)"),
    ];
    for (const color of [undefined, "green"]) {
      expect(heights(color)).toEqual(lane);
      expect(heights(color, true)).toEqual([0, 0]);
    }
  });

  // Never by its colour alone where a lane is not tinted: the stake before the title says it too.
  it("says a lane's colour on a stake before its title", () => {
    const stake = (color?: string) => {
      render(
        <Board columns={[{ id: "done", items: [] }]} onMove={() => {}}>
          <BoardColumn id="done" color={color}>
            <BoardColumnHeader>
              <BoardColumnTitle data-testid="title">Done</BoardColumnTitle>
            </BoardColumnHeader>
          </BoardColumn>
        </Board>,
      );
      const read = partCascaded(
        screen.getByTestId("title"),
        "background-color",
        { pseudo: "::before" },
      );
      cleanup();
      return read;
    };
    expect(stake("green")).toBe("var(--orz-board-column-color, transparent)");
    expect(stake()).toBeUndefined();
  });

  it("mixes the lane at the shares @orz/themes holds", () => {
    const read = (file: string) =>
      readFileSync(join(import.meta.dirname, "../src/css", file), "utf8");
    // A lane takes `groove-tint` at the shares written there, but under a drag that would drop in it.
    const share = (scheme: "light" | "dark") => {
      const [light = "", dark = ""] =
        read("shared/groove.css").split("@variant dark");
      const match = /var\(--orz-groove-share, (\d+)%\)/.exec(
        scheme === "light" ? light : dark,
      );
      return match ? Number(match[1]) / 100 : undefined;
    };
    expect({ light: share("light"), dark: share("dark") }).toEqual(LANE_TINT);
    const target = /--orz-groove-share: (\d+)%/g;
    const targets = [...read("board.css").matchAll(target)].map(
      ([, percent]) => Number(percent) / 100,
    );
    expect(targets).toEqual([LANE_TARGET.light]);
    expect(LANE_TARGET.dark).toBe(LANE_TARGET.light);
  });
});
