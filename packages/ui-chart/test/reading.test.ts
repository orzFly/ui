import { describe, expect, it } from "vitest";
import { bandAt, keyTarget, nearestAt, onPlot } from "../src/lib/reading.tsx";

describe("keyTarget", () => {
  it("steps a row with ← and →, held at either end", () => {
    expect(keyTarget("ArrowLeft", 5, 14)).toBe(4);
    expect(keyTarget("ArrowRight", 5, 14)).toBe(6);
    expect(keyTarget("ArrowLeft", 0, 14)).toBe(0);
    expect(keyTarget("ArrowRight", 13, 14)).toBe(13);
  });

  it("goes to either end with Home and End", () => {
    expect(keyTarget("Home", 5, 14)).toBe(0);
    expect(keyTarget("End", 5, 14)).toBe(13);
  });

  it("starts from the last row when none is read", () => {
    expect(keyTarget("ArrowLeft", null, 14)).toBe(12);
    expect(keyTarget("ArrowRight", null, 14)).toBe(13);
  });

  it("leaves Escape to useEscape", () => {
    expect(keyTarget("Escape", 3, 10)).toBeUndefined();
  });

  it("leaves ↑ and ↓ to the page on a chart of rows side by side", () => {
    expect(keyTarget("ArrowUp", 5, 14)).toBeUndefined();
    expect(keyTarget("ArrowDown", 5, 14)).toBeUndefined();
    expect(keyTarget("a", 5, 14)).toBeUndefined();
  });

  it("steps a row with ↑ and ↓ too on a chart of rows one under another", () => {
    expect(keyTarget("ArrowUp", 2, 5, "column")).toBe(1);
    expect(keyTarget("ArrowDown", 2, 5, "column")).toBe(3);
    expect(keyTarget("ArrowRight", 2, 5, "column")).toBe(3);
  });

  it("steps a week with ← and →, and a day with ↑ and ↓, on a grid of weeks", () => {
    expect(keyTarget("ArrowRight", 10, 365, "weeks")).toBe(17);
    expect(keyTarget("ArrowLeft", 10, 365, "weeks")).toBe(3);
    expect(keyTarget("ArrowDown", 10, 365, "weeks")).toBe(11);
    expect(keyTarget("ArrowUp", 10, 365, "weeks")).toBe(9);
    expect(keyTarget("ArrowLeft", 3, 365, "weeks")).toBe(0);
    expect(keyTarget("ArrowRight", 360, 365, "weeks")).toBe(364);
  });

  it("moves nothing on a chart with no rows", () => {
    expect(keyTarget("End", null, 0)).toBeUndefined();
  });
});

describe("onPlot", () => {
  const plot = { x: 30, y: 6, width: 370, height: 136 };

  it("is the plot's box, its edges in", () => {
    expect(onPlot(30, 6, plot)).toBe(true);
    expect(onPlot(400, 142, plot)).toBe(true);
    expect(onPlot(29, 50, plot)).toBe(false);
    expect(onPlot(100, 150, plot)).toBe(false);
  });
});

describe("bandAt", () => {
  it("finds the bucket under a point, the buckets side by side and equal", () => {
    // 14 buckets of 25px from 50.
    expect(bandAt(50, 50, 350, 14)).toBe(0);
    expect(bandAt(74.9, 50, 350, 14)).toBe(0);
    expect(bandAt(75, 50, 350, 14)).toBe(1);
    expect(bandAt(400, 50, 350, 14)).toBe(13);
  });
});

describe("nearestAt", () => {
  const xs = [0, 10, 25, 60, 100];

  it("finds the nearest sample, the earlier of two as near", () => {
    expect(nearestAt(-5, xs)).toBe(0);
    expect(nearestAt(4, xs)).toBe(0);
    expect(nearestAt(5, xs)).toBe(0);
    expect(nearestAt(6, xs)).toBe(1);
    expect(nearestAt(42, xs)).toBe(2);
    expect(nearestAt(43, xs)).toBe(3);
    expect(nearestAt(130, xs)).toBe(4);
  });
});
