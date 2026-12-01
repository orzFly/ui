import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
  BoardColumnEmpty,
  BoardColumnHeader,
  type BoardColumnPlaces,
  BoardColumnTitle,
  type BoardMove,
  moveCards,
} from "../src/components/board.tsx";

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
  initialSelected = [],
  disabled,
  canMove,
  inside,
  beside,
}: {
  onMove?: (move: BoardMove) => void;
  initialSelected?: string[];
  disabled?: boolean;
  canMove?: (id: string) => boolean;
  /** More for a card to hold, after its box; `move` changes the board as an app's own control would. */
  inside?: (id: string, move: (move: BoardMove) => void) => ReactNode;
  /** What stands beside the board, out of it. */
  beside?: (move: (move: BoardMove) => void) => ReactNode;
}) {
  const [columns, setColumns] = useState(START);
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const move = (move: BoardMove) =>
    setColumns((now) => moveCards(now, move.ids, move.to));
  const board = (
    <Board
      aria-label="Board"
      columns={columns}
      selected={selected}
      onSelectedChange={setSelected}
      disabled={disabled}
      canMove={canMove}
      onMove={(each) => {
        onMove?.(each);
        move(each);
      }}
    >
      {columns.map((column) => (
        <BoardColumn key={column.id} id={column.id} data-testid={column.id}>
          <BoardColumnHeader>
            <BoardColumnTitle>{NAMES[column.id]}</BoardColumnTitle>
          </BoardColumnHeader>
          <BoardCards>
            {column.items.length === 0 && (
              <BoardColumnEmpty>Nothing</BoardColumnEmpty>
            )}
            {column.items.map((id) => (
              <BoardCard key={id} id={id} data-testid={id}>
                <BoardCardLink href={`#${id}`}>Card {id}</BoardCardLink>
                <BoardCardSelect id={id} />
                {inside?.(id, move)}
              </BoardCard>
            ))}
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

describe("Board drag", () => {
  // Columns 200 wide and 12 apart; cards 40 tall and 8 apart, from 50 down.
  function lay() {
    const proto = HTMLElement.prototype;
    const real = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function (this: HTMLElement) {
      const slot = this.dataset.slot;
      const columnEl = this.closest<HTMLElement>("[data-slot=board-column]");
      const columns = [
        ...document.querySelectorAll("[data-slot=board-column]"),
      ];
      const ci = columnEl ? columns.indexOf(columnEl) : 0;
      const left = ci * 212;
      if (slot === "board-column")
        return {
          left,
          right: left + 200,
          top: 0,
          bottom: 600,
          width: 200,
          height: 600,
          x: left,
          y: 0,
        } as DOMRect;
      if (slot === "board-card") {
        const shown = [
          ...(columnEl?.querySelectorAll<HTMLElement>(
            "[data-slot=board-card]:not([data-dragging]), [data-slot=board-placeholder]",
          ) ?? []),
        ].sort(
          (a, b) => Number(a.style.order || 0) - Number(b.style.order || 0),
        );
        const i = shown.indexOf(this);
        const top = 50 + Math.max(0, i) * 48;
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
