import { describe, expect, it } from "vitest";
import {
  boardOrder,
  columnAt,
  columnSeenAt,
  dropIndex,
  isMove,
  landingOf,
  lastHalfIn,
  moveCards,
  placeOf,
  sameBoard,
  shareIn,
  stepCards,
} from "../src/lib/board-places.ts";

const BOARD = [
  { id: "todo", items: ["a", "b", "c"] },
  { id: "doing", items: ["d"] },
  { id: "done", items: [] },
];

describe("moveCards", () => {
  it("moves a card to another column at an index counting the cards that stay", () => {
    expect(moveCards(BOARD, ["b"], { column: "doing", index: 1 })).toEqual([
      { id: "todo", items: ["a", "c"] },
      { id: "doing", items: ["d", "b"] },
      { id: "done", items: [] },
    ]);
  });

  it("moves several in the board's order, whatever order they come in", () => {
    expect(moveCards(BOARD, ["d", "a"], { column: "done", index: 0 })).toEqual([
      { id: "todo", items: ["b", "c"] },
      { id: "doing", items: [] },
      { id: "done", items: ["a", "d"] },
    ]);
  });

  it("moves within a column, and leaves the columns it does not touch as they were", () => {
    const next = moveCards(BOARD, ["a"], { column: "todo", index: 2 });
    expect(next[0]?.items).toEqual(["b", "c", "a"]);
    expect(next[1]).toBe(BOARD[1]);
    expect(next[2]).toBe(BOARD[2]);
  });

  it("clamps an index past the end, and ignores an unknown column", () => {
    expect(
      moveCards(BOARD, ["a"], { column: "done", index: 9 })[2]?.items,
    ).toEqual(["a"]);
    expect(
      sameBoard(moveCards(BOARD, ["a"], { column: "nope", index: 0 }), BOARD),
    ).toBe(true);
  });
});

describe("moveCards in columns with their own order", () => {
  it("keeps a column's landsAt and count on the column it returns", () => {
    const sorted = [
      { id: "todo", items: ["a", "b"] },
      { id: "done", items: ["c"], landsAt: 0, count: 40 },
    ];
    expect(moveCards(sorted, ["a"], { column: "done", index: 0 })[1]).toEqual({
      id: "done",
      items: ["a", "c"],
      landsAt: 0,
      count: 40,
    });
  });
});

describe("landingOf", () => {
  const done = (landsAt?: number | ((ids: readonly string[]) => number)) => ({
    id: "done",
    items: ["x", "y", "z"],
    landsAt,
  });

  it("takes a number, or what a function of the cards moved returns", () => {
    expect(landingOf(done(1), ["a"])).toBe(1);
    const at = (ids: readonly string[]) => ids.length;
    const heard: (readonly string[])[] = [];
    expect(
      landingOf(
        done((ids) => {
          heard.push(ids);
          return at(ids);
        }),
        ["a", "b"],
      ),
    ).toBe(2);
    expect(heard).toEqual([["a", "b"]]);
  });

  it("holds the index to the cards that stay", () => {
    expect(landingOf(done(9), ["a"])).toBe(3);
    expect(landingOf(done(9), ["x"])).toBe(2);
    expect(landingOf(done(-2), ["a"])).toBe(0);
  });

  it("is undefined for a column ordered by hand", () => {
    expect(landingOf(done(), ["a"])).toBeUndefined();
  });
});

describe("isMove", () => {
  const SORTED = [
    { id: "todo", items: ["a", "b", "c"] },
    { id: "done", items: ["x", "y", "z"], landsAt: 0 },
  ];

  it("counts only a card coming in from outside a column with landsAt", () => {
    expect(isMove(SORTED, ["z"], { column: "done", index: 0 })).toBe(false);
    expect(isMove(SORTED, ["x", "z"], { column: "done", index: 0 })).toBe(
      false,
    );
    expect(isMove(SORTED, ["a", "x"], { column: "done", index: 0 })).toBe(true);
    expect(isMove(SORTED, ["a"], { column: "done", index: 0 })).toBe(true);
  });

  it("counts any change of place in a column ordered by hand", () => {
    expect(isMove(SORTED, ["a"], { column: "todo", index: 0 })).toBe(false);
    expect(isMove(SORTED, ["a"], { column: "todo", index: 2 })).toBe(true);
    expect(isMove(SORTED, ["x"], { column: "todo", index: 0 })).toBe(true);
    expect(isMove(SORTED, ["a"], { column: "nope", index: 0 })).toBe(false);
  });
});

describe("placeOf", () => {
  it("counts only the cards that stay", () => {
    expect(placeOf(BOARD, "c", ["a"])).toEqual({ column: "todo", index: 1 });
    expect(placeOf(BOARD, "c", [])).toEqual({ column: "todo", index: 2 });
    expect(placeOf(BOARD, "x", [])).toBeUndefined();
  });
});

describe("stepCards", () => {
  it("goes a column over at the card's own index, clamped to the column's length", () => {
    expect(stepCards(BOARD, "c", ["c"], "next")).toEqual({
      column: "doing",
      index: 1,
    });
    expect(stepCards(BOARD, "a", ["a"], "next")).toEqual({
      column: "doing",
      index: 0,
    });
    expect(stepCards(BOARD, "d", ["d"], "previous")).toEqual({
      column: "todo",
      index: 0,
    });
  });

  it("stops at the board's ends and at the column's", () => {
    expect(stepCards(BOARD, "a", ["a"], "previous")).toBeUndefined();
    expect(stepCards(BOARD, "a", ["a"], "up")).toBeUndefined();
    expect(stepCards(BOARD, "c", ["c"], "down")).toBeUndefined();
    expect(stepCards(BOARD, "b", ["b"], "down")).toEqual({
      column: "todo",
      index: 2,
    });
  });

  it("first gathers a selection spread over the column at the card's place", () => {
    expect(stepCards(BOARD, "a", ["a", "c"], "down")).toEqual({
      column: "todo",
      index: 0,
    });
    const gathered = moveCards(BOARD, ["a", "c"], { column: "todo", index: 0 });
    expect(stepCards(gathered, "a", ["a", "c"], "down")).toEqual({
      column: "todo",
      index: 1,
    });
  });
});

describe("stepCards in columns with their own order", () => {
  const SORTED = [
    { id: "todo", items: ["a", "b", "c"] },
    { id: "doing", items: ["d", "e"], landsAt: 0 },
    {
      id: "done",
      items: ["x", "y"],
      landsAt: (ids: readonly string[]) => ids.length,
    },
  ];

  it("goes a column over to where the column says cards land", () => {
    expect(stepCards(SORTED, "c", ["c"], "next")).toEqual({
      column: "doing",
      index: 0,
    });
    expect(stepCards(SORTED, "e", ["e"], "next")).toEqual({
      column: "done",
      index: 1,
    });
    expect(stepCards(SORTED, "d", ["d"], "previous")).toEqual({
      column: "todo",
      index: 0,
    });
  });

  it("goes neither up nor down in a column with landsAt, gathered or not", () => {
    expect(stepCards(SORTED, "d", ["d"], "down")).toBeUndefined();
    expect(stepCards(SORTED, "e", ["e"], "up")).toBeUndefined();
    const spread = [{ id: "doing", items: ["d", "e", "f"], landsAt: 0 }];
    expect(stepCards(spread, "d", ["d", "f"], "up")).toBeUndefined();
    expect(stepCards(spread, "d", ["d", "f"], "down")).toBeUndefined();
  });
});

describe("stepCards into a folded column", () => {
  const FOLDED = new Set(["doing", "done"]);

  it("lands at the folded column's top, whatever index the card holds", () => {
    const tall = [
      { id: "todo", items: ["a", "b", "c"] },
      { id: "doing", items: ["d", "e", "f"] },
    ];
    expect(stepCards(tall, "c", ["c"], "next", FOLDED)).toEqual({
      column: "doing",
      index: 0,
    });
    expect(stepCards(BOARD, "d", ["d"], "next", FOLDED)).toEqual({
      column: "done",
      index: 0,
    });
  });

  it("lands at its landsAt when it has one", () => {
    const sorted = [
      { id: "todo", items: ["a", "b", "c"] },
      { id: "doing", items: ["d", "e"], landsAt: () => 2 },
    ];
    expect(stepCards(sorted, "a", ["a"], "next", FOLDED)).toEqual({
      column: "doing",
      index: 2,
    });
  });

  it("lands a selection at its top as it does one card", () => {
    const tall = [
      { id: "todo", items: ["a", "b", "c"] },
      { id: "doing", items: ["d", "e", "f"] },
    ];
    expect(stepCards(tall, "c", ["b", "c"], "next", FOLDED)).toEqual({
      column: "doing",
      index: 0,
    });
  });

  it("leaves a step up or down, and a step into an open column, as they were", () => {
    const open = new Set(["done"]);
    expect(stepCards(BOARD, "b", ["b"], "down", FOLDED)).toEqual({
      column: "todo",
      index: 2,
    });
    expect(stepCards(BOARD, "a", ["a"], "up", FOLDED)).toBeUndefined();
    expect(stepCards(BOARD, "c", ["c"], "next", open)).toEqual({
      column: "doing",
      index: 1,
    });
  });
});

describe("dropIndex and columnAt", () => {
  it("counts the middles above the pointer", () => {
    expect(dropIndex([10, 30, 50], 0)).toBe(0);
    expect(dropIndex([10, 30, 50], 31)).toBe(2);
    expect(dropIndex([], 31)).toBe(0);
  });

  it("finds the column under the pointer, or the nearest beside it", () => {
    const spans = [
      { left: 0, right: 100 },
      { left: 112, right: 212 },
    ];
    expect(columnAt(spans, 50)).toBe(0);
    expect(columnAt(spans, 107)).toBe(1);
    expect(columnAt(spans, 900)).toBe(1);
    expect(columnAt([], 50)).toBe(-1);
  });

  it("lists every card column by column", () => {
    expect(boardOrder(BOARD)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("the columns a board shows", () => {
  // 100 wide and 10 apart, in a view that shows 20 of the first and 30 of the fourth.
  const spans = [0, 110, 220, 330, 440].map((left) => ({
    left,
    right: left + 100,
  }));
  const view = { left: 80, right: 360 };

  it("says how much of a column shows", () => {
    expect(spans.map((span) => shareIn(span, view))).toEqual([
      0.2, 1, 1, 0.3, 0,
    ]);
    expect(shareIn({ left: 100, right: 100 }, view)).toBe(0);
  });

  it("finds the column under the pointer, however little of it shows", () => {
    expect(columnSeenAt(spans, view, 85)).toBe(0);
    expect(columnSeenAt(spans, view, 335)).toBe(3);
  });

  it("takes the last one seen for a pointer past the end, never one out of view", () => {
    expect(columnSeenAt(spans, view, 470)).toBe(3);
    expect(columnSeenAt(spans, view, 20)).toBe(0);
    expect(columnSeenAt(spans, { left: 105, right: 325 }, 470)).toBe(2);
  });

  it("goes by the pointer alone on a board with no box", () => {
    expect(columnSeenAt(spans, { left: 0, right: 0 }, 470)).toBe(4);
  });

  it("finds the farthest column at least half in view, whichever way they run", () => {
    expect(lastHalfIn(spans, view, 1)).toBe(2);
    expect(lastHalfIn(spans, view, -1)).toBe(1);
    const back = [...spans].reverse();
    expect(lastHalfIn(back, view, 1)).toBe(2);
    expect(lastHalfIn(back, view, -1)).toBe(3);
    expect(lastHalfIn(spans, { left: 0, right: 0 }, 1)).toBe(-1);
  });
});
