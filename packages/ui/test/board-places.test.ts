import { describe, expect, it } from "vitest";
import {
  boardOrder,
  columnAt,
  dropIndex,
  moveCards,
  placeOf,
  sameBoard,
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

describe("placeOf", () => {
  it("counts only the cards that stay", () => {
    expect(placeOf(BOARD, "c", ["a"])).toEqual({ column: "todo", index: 1 });
    expect(placeOf(BOARD, "c", [])).toEqual({ column: "todo", index: 2 });
    expect(placeOf(BOARD, "x", [])).toBeUndefined();
  });
});

describe("stepCards", () => {
  it("goes a column over at the card's own index, clamped to the column's length", () => {
    expect(stepCards(BOARD, "c", ["c"], "right")).toEqual({
      column: "doing",
      index: 1,
    });
    expect(stepCards(BOARD, "a", ["a"], "right")).toEqual({
      column: "doing",
      index: 0,
    });
    expect(stepCards(BOARD, "d", ["d"], "left")).toEqual({
      column: "todo",
      index: 0,
    });
  });

  it("stops at the board's ends and at the column's", () => {
    expect(stepCards(BOARD, "a", ["a"], "left")).toBeUndefined();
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
