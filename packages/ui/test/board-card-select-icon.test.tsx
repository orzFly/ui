import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
} from "../src/components/board.tsx";
import { cascaded, compiledRules, type Looks, type Rule } from "./cascade.ts";

// A card's box given an icon is a cell of the card's content that draws the icon until the box
// shows, where and when a box without one shows, but on a touch screen, where the icon shows
// until a card is ticked (UI-495). happy-dom computes no styles: what each part draws is read
// from its classes, compiled as an app compiles them.

function Example({ icon = true }: { icon?: boolean }) {
  return (
    <Board
      columns={[{ id: "todo", items: ["a", "b"] }]}
      onMove={() => {}}
      onSelectedChange={() => {}}
      aria-label="Board"
    >
      <BoardColumn id="todo">
        <BoardCards>
          {["a", "b"].map((id) => (
            <BoardCard key={id} id={id} data-testid={id}>
              <BoardCardLink href={`#${id}`}>Card {id}</BoardCardLink>
              <div>
                <BoardCardSelect
                  id={id}
                  icon={icon ? <svg data-testid={`icon-${id}`} /> : undefined}
                />
                <span>Tags of {id}</span>
              </div>
            </BoardCard>
          ))}
        </BoardCards>
      </BoardColumn>
    </Board>
  );
}

const mouse = {
  pointerId: 1,
  isPrimary: true,
  button: 0,
  pointerType: "mouse",
};
const finger = { ...mouse, pointerType: "touch" };

/** The board, card a, and its slot's parts, as drawn. */
function parts() {
  render(<Example />);
  const card = screen.getByTestId("a");
  const slot = card.querySelector("[data-slot=board-card-select]") as Element;
  return {
    board: screen.getByRole("group", { name: "Board" }),
    card,
    slot,
    icon: slot.querySelector("[data-slot=board-card-select-icon]") as Element,
    box: slot.querySelector("[data-slot=board-card-select-box]") as Element,
    check: screen.getByRole("checkbox", { name: "Select Card a" }),
  };
}

/** Lifts card a under `init`'s pointer, and returns its copy's parts. */
function lift(init: typeof mouse) {
  const a = screen.getByTestId("a");
  fireEvent.pointerDown(a, { ...init, clientX: 10, clientY: 10 });
  act(() => {
    vi.advanceTimersByTime(400);
    window.dispatchEvent(
      new PointerEvent("pointermove", { ...init, clientX: 12, clientY: 40 }),
    );
  });
  const ghost = document.querySelector("[data-slot=board-ghost]") as Element;
  const copy = ghost.firstElementChild as Element;
  return {
    ghost,
    copy,
    icon: copy.querySelector("[data-slot=board-card-select-icon]") as Element,
    box: copy.querySelector("[data-slot=board-card-select-box]") as Element,
  };
}

let rules: Rule[] = [];
beforeAll(async () => {
  vi.useFakeTimers();
  const { board, card, slot, icon, box } = parts();
  const { ghost } = lift(mouse);
  const classes = [board, card, slot, icon, box, ghost].map(
    (el) => el.className,
  );
  act(() => {
    vi.runOnlyPendingTimers();
  });
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
  rules = await compiledRules(classes.join(" "));
});

afterEach(() => {
  if (vi.isFakeTimers())
    act(() => {
      vi.runOnlyPendingTimers();
    });
  vi.useRealTimers();
  cleanup();
  document.body.replaceChildren();
});

// Each state is read on parts drawn afresh: happy-dom keeps what a selector matched, and a mark
// set on an ancestor after a read does not change it.

/** The opacity the cascade gives `el`: a part no rule fades is drawn whole. */
const opacity = (el: Element, looks?: Looks) =>
  cascaded(rules, el, "opacity", looks) ?? "100%";

/** Which of the two the slot draws, the icon or the box, each whole and the other gone. */
function drawn(at: { icon: Element; box: Element }, looks?: Looks) {
  const icon = opacity(at.icon, looks);
  const box = opacity(at.box, looks);
  if (icon === "100%" && box === "0%") return "icon";
  if (icon === "0%" && box === "100%") return "box";
  return `icon ${icon}, box ${box}`;
}

describe("BoardCardSelect with an icon (UI-495)", () => {
  it("lays the icon and the box in one cell of the card's content, the icon hidden from a screen reader", () => {
    const { slot, icon, box, check } = parts();
    expect(slot.hasAttribute("data-sweep-start")).toBe(true);
    expect([...slot.children]).toEqual([icon, box]);
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.contains(screen.getByTestId("icon-a"))).toBe(true);
    expect(box.contains(check)).toBe(true);
    // A cell in the flow, as wide as an icon, over the link's hit area.
    const classes = slot.className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining(["relative", "z-1", "inline-grid", "size-4"]),
    );
    expect(classes.some((each) => /^(absolute|fixed)$/.test(each))).toBe(false);
  });

  it("draws the icon at rest", () => {
    expect(drawn(parts())).toBe("icon");
  });

  it.each([
    {
      kind: "the pointer rests on the card",
      mark: (p: ReturnType<typeof parts>) =>
        p.card.setAttribute("data-hover", ""),
    },
    {
      kind: "the board marks the card hovered",
      mark: (p: ReturnType<typeof parts>) =>
        p.card.setAttribute("data-hovered", ""),
    },
    {
      kind: "the box has the keyboard's focus",
      mark: (p: ReturnType<typeof parts>) =>
        p.check.setAttribute("data-focus-visible", ""),
    },
    {
      kind: "the card is ticked",
      mark: (p: ReturnType<typeof parts>) =>
        p.card.setAttribute("data-selected", "true"),
    },
    {
      kind: "any card on the board is ticked",
      mark: (p: ReturnType<typeof parts>) =>
        p.board.setAttribute("data-selecting", ""),
    },
  ])("draws the box where $kind", ({ mark }) => {
    const at = parts();
    mark(at);
    expect(drawn(at)).toBe("box");
    expect(drawn(at, { raymond: true })).toBe("box");
  });

  it("draws the icon on a touch screen until a card is ticked, then the box", () => {
    const touch = { touch: true };
    expect(drawn(parts(), touch)).toBe("icon");
    cleanup();
    const selecting = parts();
    selecting.board.setAttribute("data-selecting", "");
    expect(drawn(selecting, touch)).toBe("box");
    cleanup();
    const ticked = parts();
    ticked.card.setAttribute("data-selected", "true");
    expect(drawn(ticked, touch)).toBe("box");
  });

  it("fades the two across each other as a box without an icon fades, and swaps them at once under raymond", () => {
    const at = parts();
    for (const part of [at.icon, at.box]) {
      expect(cascaded(rules, part, "transition-property")).toBe("opacity");
      expect(cascaded(rules, part, "transition-duration")).toBe(
        cascaded(rules, at.icon, "transition-duration"),
      );
      expect(
        cascaded(rules, part, "transition-property", { raymond: true }),
      ).toBe("none");
    }
  });

  it("fades the box from a span of its own, never the box itself, which a disabled look sets", () => {
    const { box, check } = parts();
    expect(box.className.split(/\s+/)).toContain("opacity-0");
    expect(check.className.split(/\s+/)).not.toContain("opacity-0");
    expect(check.parentElement).toBe(box);
  });
});

describe("BoardCardSelect with an icon, on a drag's copy (UI-495)", () => {
  it("draws the box while a pointer holds the copy, as on hover, and the icon under a finger", () => {
    vi.useFakeTimers();
    render(<Example />);
    expect(drawn(lift(mouse))).toBe("box");
    act(() => {
      window.dispatchEvent(new PointerEvent("pointerup", { ...mouse }));
      vi.runOnlyPendingTimers();
    });
    cleanup();
    document.body.replaceChildren();
    render(<Example />);
    expect(drawn(lift(finger), { touch: true })).toBe("icon");
  });

  it("brings the icon back in the glide, in the glide's own time, where the card it lands as draws it", () => {
    vi.useFakeTimers();
    render(<Example />);
    const at = lift(mouse);
    at.ghost.setAttribute("data-settling", "");
    at.copy.removeAttribute("data-hovered");
    expect(drawn(at)).toBe("icon");
    for (const property of [
      "transition-duration",
      "transition-timing-function",
    ]) {
      const glide = cascaded(rules, at.ghost, property);
      expect(glide, property).toBeDefined();
      for (const part of [at.icon, at.box])
        expect(cascaded(rules, part, property), property).toBe(glide);
    }
  });

  it("keeps the box in the glide where the board has ticks, which the card it lands as draws", () => {
    vi.useFakeTimers();
    render(<Example />);
    const at = lift(mouse);
    at.ghost.setAttribute("data-settling", "");
    at.ghost.setAttribute("data-selecting", "");
    at.copy.removeAttribute("data-hovered");
    expect(drawn(at)).toBe("box");
  });
});

describe("BoardCardSelect without an icon (UI-495)", () => {
  it("is the box alone, faded whole, as before", () => {
    render(<Example icon={false} />);
    const card = screen.getByTestId("a");
    const slot = card.querySelector("[data-slot=board-card-select]") as Element;
    const check = screen.getByRole("checkbox", { name: "Select Card a" });
    expect([...slot.children]).toEqual([check]);
    expect(slot.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["inline-flex", "opacity-0", "touch:opacity-100"]),
    );
    expect(card.querySelector("[data-slot=board-card-select-icon]")).toBeNull();
  });
});
