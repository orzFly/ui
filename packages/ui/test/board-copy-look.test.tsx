import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
} from "../src/components/board.tsx";
import { type PartLooks, partCascaded } from "./part-css.ts";

// The copy a drag holds is a card with the card's own classes: held, it floats; let go, it eases
// back to the card's look as it glides into place, and the card that replaces it must look the
// same (UI-492); so must its box to tick, which shows on the copy as it will on that card
// (UI-493). A rule written for one of these that loses the cascade draws nothing and says
// nothing, as the settle's `scale-100` once did. happy-dom computes no styles, so the cascade is
// read from the board's look as the build compiles it (part-css.ts): the rule of the latest
// layer, then the heaviest, then the last of those, that holds.

let classes = "";
let boardClasses = "";
let boxClasses = "";
let ghostClasses = "";

beforeAll(() => {
  render(
    <Board
      columns={[{ id: "todo", items: ["a"] }]}
      onMove={() => {}}
      onSelectedChange={() => {}}
      aria-label="Board"
    >
      <BoardColumn id="todo">
        <BoardCards>
          <BoardCard id="a" data-testid="a">
            <BoardCardLink href="#a">A</BoardCardLink>
            <BoardCardSelect id="a" />
          </BoardCard>
        </BoardCards>
      </BoardColumn>
    </Board>,
  );
  const a = screen.getByTestId("a");
  classes = a.className;
  boardClasses = screen.getByRole("group", { name: "Board" }).className;
  boxClasses =
    a.querySelector("[data-slot=board-card-select]")?.className ?? "";
  // The copy's holder is drawn only under a drag.
  const at = { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse" };
  fireEvent.pointerDown(a, { ...at, clientX: 10, clientY: 10 });
  act(() => {
    window.dispatchEvent(
      new PointerEvent("pointermove", { ...at, clientX: 40, clientY: 40 }),
    );
  });
  ghostClasses =
    document.querySelector("[data-slot=board-ghost]")?.className ?? "";
  cleanup();
  document.body.replaceChildren();
});

afterEach(() => {
  document.body.replaceChildren();
});

/** A card with the board's classes and these attributes, as the copy or as itself. */
function card(...attributes: string[]) {
  const el = document.createElement("li");
  el.className = classes;
  // A tick as React writes it.
  for (const name of attributes)
    el.setAttribute(name, name === "data-selected" ? "true" : "");
  document.body.append(el);
  return el;
}

/** What draws a card's tilt, its depth and its rings. */
function look(el: Element, looks?: PartLooks) {
  return {
    tilt: partCascaded(el, "rotate", looks),
    // A ticked card's rim is a shadow of its own, whole; the rest name a layer's.
    shadow: partCascaded(el, "box-shadow", looks),
    layer: partCascaded(el, "--tw-shadow", looks),
    ring: partCascaded(el, "outline-color", looks),
  };
}

/** The fill of a card that is ticked. */
const CHOSEN = "var(--orz-color-chosen)";

/** A transition's list, as it reads whatever its spacing. */
const listed = (value: string | undefined) => value?.split(/\s*,\s*/);

// The copy carries what the card had: its tick and whether its details are open.
const KINDS = [
  { kind: "a card", marks: [] },
  { kind: "a ticked card", marks: ["data-selected"] },
  { kind: "the card whose details are open", marks: ["data-current"] },
];

describe("a Board card's copy (UI-492)", () => {
  it("is drawn from the board's look, the card's classes its part's", () => {
    expect(classes.split(/\s+/)).toEqual(["orz-board-card"]);
    expect(ghostClasses.split(/\s+/)).toEqual(["orz-board-ghost"]);
  });

  it.each(KINDS)(
    "floats while held, tilted, with the overlay's shadow: $kind",
    ({ marks }) => {
      const held = look(card("data-lifted", "data-held", ...marks));
      expect(held).toEqual({
        ...look(card(...marks)),
        tilt: "2.4deg",
        shadow: expect.stringContaining("var(--tw-shadow)"),
        layer: "var(--orz-shadow-overlay)",
      });
    },
  );

  it.each(KINDS)(
    "straightens and eases back to the card's own depth once let go: $kind",
    ({ marks }) => {
      const settling = card("data-lifted", ...marks);
      expect(look(settling)).toEqual(look(card(...marks)));
      expect(listed(partCascaded(settling, "transition-property"))).toEqual([
        "rotate",
        "box-shadow",
        "background-color",
      ]);
    },
  );

  it("is not tilted under reduced motion, nor eased", () => {
    const reduce = { reduce: true };
    expect(look(card("data-lifted", "data-held"), reduce).tilt).toBe("0deg");
    expect(
      partCascaded(card("data-lifted"), "transition-property", reduce),
    ).toBe("none");
  });
});

/** A box to tick in a card with these marks, in `parent`. */
function boxIn(parent: Element, marks: readonly string[]) {
  const el = document.createElement("li");
  el.className = classes;
  // A tick as React writes it, which the copy clones: the box reads `[data-selected="true"]`, as
  // the app's build of shadcn's `data-selected:` does.
  for (const name of marks)
    el.setAttribute(name, name === "data-selected" ? "true" : "");
  const box = document.createElement("span");
  box.className = boxClasses;
  el.append(box);
  parent.append(el);
  return box;
}

/** The box of a drag's copy with these marks, its holder with `holder`'s. */
function copyBox(marks: readonly string[], holder: readonly string[] = []) {
  const ul = document.createElement("ul");
  ul.className = ghostClasses;
  for (const name of holder) ul.setAttribute(name, "");
  document.body.append(ul);
  return boxIn(ul, ["data-lifted", ...marks]);
}

/** The box of a card on the board with these marks, the board with `board`'s. */
function boardBox(marks: readonly string[], board: readonly string[] = []) {
  const div = document.createElement("div");
  div.className = boardClasses;
  for (const name of board) div.setAttribute(name, "");
  document.body.append(div);
  return boxIn(div, marks);
}

/** The opacity the cascade gives `box`: a box no rule fades is drawn whole. */
const shown = (box: Element, looks?: PartLooks) =>
  partCascaded(box, "opacity", looks) ?? "1";

// The copy stands out of the board, under no hover: the board marks it with what its box shows
// by, and as the copy glides into place, with what the card it lands as will show it by.
describe("a Board card's box on its copy, let go (UI-493)", () => {
  it("shows while the pointer holds the copy, as on hover", () => {
    expect(shown(copyBox(["data-held", "data-hovered"]))).toBe("1");
  });

  it("goes in the glide, in the glide's own time, where the card it lands as shows none", () => {
    const box = copyBox([], ["data-settling"]);
    const holder = box.closest("ul") as Element;
    expect(shown(box)).toBe("0");
    expect(partCascaded(box, "transition-property")).toBe("opacity");
    for (const property of [
      "transition-duration",
      "transition-timing-function",
    ]) {
      const glide = partCascaded(holder, property);
      expect(glide, property).toBeDefined();
      expect(partCascaded(box, property), property).toBe(glide);
    }
  });

  it.each([
    { kind: "the pointer rests where it lands", marks: ["data-hovered"] },
    { kind: "the board has ticks", holder: ["data-selecting"] },
    { kind: "the card is ticked", marks: ["data-selected"] },
  ])(
    "stays through the glide where the card it lands as shows it: $kind",
    ({ marks = [], holder = [] }) => {
      expect(shown(copyBox(marks, ["data-settling", ...holder]))).toBe("1");
    },
  );

  it("stays through the glide on a touch screen, which shows every box", () => {
    expect(shown(copyBox([], ["data-settling"]), { touch: true })).toBe("1");
  });
});

describe("a Board card's box, landed under the pointer (UI-493)", () => {
  it("shows on a card the board marks hovered, as on the browser's own hover", () => {
    expect(shown(boardBox([]))).toBe("0");
    expect(shown(boardBox(["data-hovered"]))).toBe("1");
    expect(shown(boardBox([], ["data-selecting"]))).toBe("1");
  });
});

// The board takes a tick the app took off on the drop off the copy as it glides (UI-500): its
// rim is a shadow, its fill a colour, and both ease off in the glide's time.
describe("a Board card's copy, its tick taken off as it glides (UI-500)", () => {
  it("eases its ticked fill and rim to the card's own, in the time the copy glides", () => {
    const ticked = card("data-lifted", "data-selected");
    const plain = card("data-lifted");
    expect(look(ticked).shadow).not.toBe(look(plain).shadow);
    // Its fill is the one a picked row takes.
    expect(partCascaded(ticked, "background-color")).toBe(CHOSEN);
    expect(partCascaded(plain, "background-color")).not.toBe(CHOSEN);
    for (const el of [ticked, plain])
      expect(listed(partCascaded(el, "transition-property"))).toEqual(
        expect.arrayContaining(["box-shadow", "background-color"]),
      );
    const holder = document.createElement("ul");
    holder.className = ghostClasses;
    holder.setAttribute("data-settling", "");
    document.body.append(holder);
    for (const property of [
      "transition-duration",
      "transition-timing-function",
    ]) {
      const glide = partCascaded(holder, property);
      expect(glide, property).toBeDefined();
      expect(partCascaded(plain, property), property).toBe(glide);
    }
  });

  it("is there at once under reduced motion, as the copy is", () => {
    expect(
      partCascaded(card("data-lifted"), "transition-property", {
        reduce: true,
      }),
    ).toBe("none");
  });
});

/** A board whose app ticks a, from out of it, as it would on the drop. */
function Ticking() {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <>
      <button type="button" onClick={() => setSelected(["a"])}>
        tick
      </button>
      <Board
        columns={[{ id: "todo", items: ["a"] }]}
        selected={selected}
        onMove={() => {}}
        onSelectedChange={setSelected}
        aria-label="Board"
      >
        <BoardColumn id="todo">
          <BoardCards>
            <BoardCard id="a" data-testid="a">
              <BoardCardLink href="#a">A</BoardCardLink>
              <BoardCardSelect id="a" />
            </BoardCard>
          </BoardCards>
        </BoardColumn>
      </Board>
    </>
  );
}

// The board gives the copy a tick the app adds as it glides, which happy-dom draws no differently
// whatever the attribute's value: the look it draws is read from the board's look, where an
// empty `data-selected` draws an unticked card (UI-509).
describe("a Board card's copy, ticked as it glides (UI-509)", () => {
  it("looks as the ticked card it lands as, its fill, rim and box", async () => {
    render(<Ticking />);
    const at = {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: "mouse",
    };
    fireEvent.pointerDown(screen.getByTestId("a"), {
      ...at,
      clientX: 10,
      clientY: 10,
    });
    act(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", { ...at, clientX: 40, clientY: 40 }),
      );
    });
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    const copy = ghost?.querySelector<HTMLElement>("[data-slot=board-card]");
    if (!ghost || !copy) throw new Error("no copy");
    // It glides, as its look has it in a browser.
    ghost.style.setProperty("transition-property", "transform");
    ghost.style.setProperty("transition-duration", "150ms");
    await act(async () => {
      window.dispatchEvent(
        new PointerEvent("pointerup", { ...at, clientX: 40, clientY: 40 }),
      );
      await new Promise((done) => requestAnimationFrame(done));
    });
    expect(ghost.hasAttribute("data-settling")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "tick" }));
    expect(ghost.isConnected).toBe(true);
    expect(look(copy)).toEqual(look(card("data-lifted", "data-selected")));
    expect(look(copy).shadow).not.toBe(look(card("data-lifted")).shadow);
    expect(partCascaded(copy, "background-color")).toBe(CHOSEN);
    const box = copy.querySelector("[data-slot=board-card-select]");
    if (!box) throw new Error("no box");
    expect(shown(box)).toBe("1");
    expect(
      box.querySelector("[role=checkbox]")?.getAttribute("data-state"),
    ).toBe("checked");
    // The board ends a glide it hears no end of by a timer, which would outlast this file and
    // fire with the DOM gone.
    act(() => {
      ghost.dispatchEvent(new Event("transitionend"));
    });
    expect(ghost.isConnected).toBe(false);
  });
});

// A stack's cards besides the grabbed one are drawn where they land as the copy glides into the
// grabbed card's place, and fade in there in the glide's own time (UI-496).
describe("a Board stack's other cards, let down (UI-496)", () => {
  it("fade in where they land, in the time the copy glides", () => {
    const landing = card("data-landing");
    const starting = { starting: true };
    expect(partCascaded(landing, "opacity", starting)).toBe("0");
    expect(partCascaded(card(), "opacity", starting)).toBeUndefined();
    // Not once it is drawn: the fade runs from there to the card's own.
    expect(partCascaded(landing, "opacity")).toBeUndefined();
    // A card's own list, which keeps the fade going once the drag lets the card go: an app that
    // shows the move late starts it late (UI-498).
    const own = partCascaded(card(), "transition-property");
    expect(listed(own)).toContain("opacity");
    expect(partCascaded(landing, "transition-property")).toBe(own);
    const holder = document.createElement("ul");
    holder.className = ghostClasses;
    holder.setAttribute("data-settling", "");
    document.body.append(holder);
    for (const property of [
      "transition-duration",
      "transition-timing-function",
    ]) {
      const glide = partCascaded(holder, property);
      expect(glide, property).toBeDefined();
      expect(partCascaded(landing, property), property).toBe(glide);
    }
  });

  it("are there at once under reduced motion, as the copy is", () => {
    expect(
      partCascaded(card("data-landing"), "transition-property", {
        reduce: true,
      }),
    ).toBe("none");
  });
});
