import { describe, expect, it } from "vitest";
import {
  levelBounds,
  levelOf,
  levelRanges,
  shadeOf,
} from "../src/lib/levels.ts";

describe("levelBounds", () => {
  it("bounds each level at a quartile of the days with any, a shared bound once", () => {
    const counts = [1, 1, 1, 1, 2, 3, 10, 40];
    const bounds = levelBounds(counts);
    expect(bounds).toEqual([1, 3, 40]);
    expect(counts.map((count) => levelOf(count, bounds))).toEqual([
      1, 1, 1, 1, 2, 2, 3, 3,
    ]);
    expect(levelRanges(bounds)).toEqual([
      { level: 0, from: 0, to: 0 },
      { level: 1, from: 1, to: 1 },
      { level: 2, from: 2, to: 3 },
      { level: 3, from: 4, to: 40 },
    ]);
  });

  it("leaves out the days with none and the days not known", () => {
    expect(levelBounds([0, 0, null, 4, 0, 8, null, 2, 6])).toEqual([
      2, 4, 6, 8,
    ]);
  });

  it("has no level but the empty one where every day is 0", () => {
    const bounds = levelBounds([0, 0, 0]);
    expect(bounds).toEqual([]);
    expect(levelRanges(bounds)).toEqual([{ level: 0, from: 0, to: 0 }]);
    expect(levelOf(0, bounds)).toBe(0);
  });
});

describe("levelOf", () => {
  it("puts a day not known below the empty level", () => {
    expect(levelOf(null, [1, 2])).toBe(-1);
    expect(levelOf(0, [1, 2])).toBe(0);
  });
});

describe("shadeOf", () => {
  it("spreads the levels over the four shades, the top one the full colour", () => {
    expect([1, 2, 3, 4].map((level) => shadeOf(level, 4))).toEqual([
      30, 55, 80, 100,
    ]);
    expect([1, 2, 3].map((level) => shadeOf(level, 3))).toEqual([30, 80, 100]);
    expect(shadeOf(1, 1)).toBe(100);
  });

  it("reaches the full colour from a few days of little", () => {
    const counts = [0, 1, 2];
    const bounds = levelBounds(counts);
    expect(shadeOf(levelOf(2, bounds), bounds.length)).toBe(100);
  });

  it("has no shade for the empty level", () => {
    expect(shadeOf(0, 4)).toBe(0);
  });
});
