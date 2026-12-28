import { describe, expect, it } from "vitest";
import {
  EDGE_PX,
  EDGE_SPEED,
  edgeScrollBy,
  roomAcross,
  roomAlong,
  scrollerEdges,
  scrollerOf,
  tallScrollerOf,
} from "../src/lib/edge-scroll.ts";

const TOP = 100;
const BOTTOM = 500;

describe("edgeScrollBy", () => {
  it("is 0 outside both bands", () => {
    expect(edgeScrollBy(TOP + EDGE_PX, TOP, BOTTOM)).toBe(0);
    expect(edgeScrollBy(300, TOP, BOTTOM)).toBe(0);
    expect(edgeScrollBy(BOTTOM - EDGE_PX, TOP, BOTTOM)).toBe(0);
  });

  it("scrolls up near the top, faster the nearer it is", () => {
    expect(edgeScrollBy(TOP, TOP, BOTTOM)).toBe(-EDGE_SPEED);
    expect(edgeScrollBy(TOP + 20, TOP, BOTTOM)).toBe(-9);
    expect(edgeScrollBy(TOP + 39, TOP, BOTTOM)).toBe(-1);
  });

  it("scrolls down near the bottom, faster the nearer it is", () => {
    expect(edgeScrollBy(BOTTOM, TOP, BOTTOM)).toBe(EDGE_SPEED);
    expect(edgeScrollBy(BOTTOM - 20, TOP, BOTTOM)).toBe(9);
    expect(edgeScrollBy(BOTTOM - 39, TOP, BOTTOM)).toBe(1);
  });

  it("takes the top speed past an edge", () => {
    expect(edgeScrollBy(TOP - 30, TOP, BOTTOM)).toBe(-EDGE_SPEED);
    expect(edgeScrollBy(BOTTOM + 30, TOP, BOTTOM)).toBe(EDGE_SPEED);
  });
});

describe("scrollerOf and scrollerEdges", () => {
  it("finds the nearest scrolling ancestor, and none on a page", () => {
    const outer = document.createElement("div");
    outer.style.overflowY = "auto";
    const inner = document.createElement("div");
    const el = document.createElement("div");
    inner.append(el);
    outer.append(inner);
    document.body.append(outer);
    expect(scrollerOf(el)).toBe(outer);
    outer.style.overflowY = "visible";
    expect(scrollerOf(el)).toBeUndefined();
    outer.remove();
  });

  it("reads the window's edges when nothing scrolls", () => {
    const el = document.createElement("div");
    document.body.append(el);
    expect(scrollerEdges(el, undefined)).toEqual({
      top: 0,
      bottom: window.innerHeight,
    });
    el.remove();
  });
});

describe("tallScrollerOf", () => {
  it("passes over a scroller that holds no more than it shows", () => {
    const sized = (scrollHeight: number) => {
      const el = document.createElement("div");
      el.style.overflowY = "auto";
      Object.defineProperty(el, "clientHeight", { value: 100 });
      Object.defineProperty(el, "scrollHeight", { value: scrollHeight });
      return el;
    };
    const outer = sized(400);
    // A table's sideways scroller: its overflow up and down computes to auto.
    const inner = sized(100);
    const el = document.createElement("div");
    inner.append(el);
    outer.append(inner);
    document.body.append(outer);
    expect(scrollerOf(el)).toBe(inner);
    expect(tallScrollerOf(el)).toBe(outer);
    outer.style.overflowY = "visible";
    expect(tallScrollerOf(el)).toBeUndefined();
    outer.remove();
  });
});

describe("roomAlong", () => {
  it("has none past either end, nor for a pointer near neither", () => {
    const el = document.createElement("div");
    Object.defineProperty(el, "clientHeight", { value: 300 });
    Object.defineProperty(el, "scrollHeight", { value: 700 });
    const room = (at: number) => {
      el.scrollTop = at;
      return [-1, 0, 1].map((by) => roomAlong(el, el, by));
    };
    expect(room(0)).toEqual([false, false, true]);
    expect(room(200)).toEqual([true, false, true]);
    expect(room(400)).toEqual([true, false, false]);
  });
});

describe("roomAcross", () => {
  /** A scroller 300 wide over 700, `at` as its `scrollLeft` reads. */
  const scroller = (at: number, direction = "ltr") => {
    const el = document.createElement("div");
    el.style.direction = direction;
    document.body.append(el);
    Object.defineProperty(el, "clientWidth", { value: 300 });
    Object.defineProperty(el, "scrollWidth", { value: 700 });
    Object.defineProperty(el, "scrollLeft", { value: at });
    const room = { left: roomAcross(el, -1), right: roomAcross(el, 1) };
    el.remove();
    return room;
  };

  it("has none past either end", () => {
    expect(scroller(0)).toEqual({ left: false, right: true });
    expect(scroller(200)).toEqual({ left: true, right: true });
    expect(scroller(400)).toEqual({ left: true, right: false });
  });

  it("starts at the right end where the page is read from there (UI-691)", () => {
    expect(scroller(0, "rtl")).toEqual({ left: true, right: false });
    expect(scroller(-200, "rtl")).toEqual({ left: true, right: true });
    expect(scroller(-400, "rtl")).toEqual({ left: false, right: true });
  });
});
