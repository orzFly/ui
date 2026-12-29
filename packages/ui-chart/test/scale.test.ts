import { describe, expect, it } from "vitest";
import { niceScale } from "../src/lib/scale.ts";

const whole = { integer: true };
const fractional = { integer: false };

describe("niceScale", () => {
  it("steps whole counts in 1, 2 and 5 × 10ⁿ, three intervals or two to four", () => {
    expect(niceScale(0, 13, whole)).toEqual({
      ticks: [0, 5, 10, 15],
      low: 0,
      high: 15,
    });
    expect(niceScale(0, 7, whole).ticks).toEqual([0, 2, 4, 6, 8]);
    expect(niceScale(0, 6, whole).ticks).toEqual([0, 2, 4, 6]);
    expect(niceScale(0, 10, whole).ticks).toEqual([0, 5, 10]);
    expect(niceScale(0, 48, whole).ticks).toEqual([0, 20, 40, 60]);
  });

  it("never steps whole counts by less than one", () => {
    expect(niceScale(0, 1, whole).ticks).toEqual([0, 1]);
    expect(niceScale(0, 2, whole).ticks).toEqual([0, 1, 2]);
    expect(niceScale(0, 3, whole).ticks).toEqual([0, 1, 2, 3]);
  });

  it("steps fractional values by 2.5 × 10ⁿ too", () => {
    expect(niceScale(0, 7.3, fractional).ticks).toEqual([0, 2.5, 5, 7.5]);
    expect(niceScale(0, 0.62, fractional).ticks).toEqual([0, 0.25, 0.5, 0.75]);
    expect(niceScale(0, 49.3, fractional).ticks).toEqual([0, 25, 50]);
  });

  it("writes no binary fractions", () => {
    expect(niceScale(0, 0.29, fractional).ticks).toEqual([0, 0.1, 0.2, 0.3]);
  });

  it("steps past ten thousand as below", () => {
    expect(niceScale(0, 12_345, whole)).toEqual({
      ticks: [0, 5000, 10_000, 15_000],
      low: 0,
      high: 15_000,
    });
  });

  it("ends at a top it is given, its gridlines the steps up to it", () => {
    expect(niceScale(0, 62.5, { ...fractional, top: 100 })).toEqual({
      ticks: [0, 50, 100],
      low: 0,
      high: 100,
    });
    expect(niceScale(0, 3, { ...whole, top: 7 })).toEqual({
      ticks: [0, 2, 4, 6],
      low: 0,
      high: 7,
    });
  });

  it("takes in a negative value, 0 among its gridlines", () => {
    expect(niceScale(-3, 8, whole)).toEqual({
      ticks: [-5, 0, 5, 10],
      low: -5,
      high: 10,
    });
    expect(niceScale(-12, -2, whole)).toEqual({
      ticks: [-15, -10, -5, 0],
      low: -15,
      high: 0,
    });
  });

  it("draws 0 to 1 where every value is 0", () => {
    expect(niceScale(0, 0, whole)).toEqual({ ticks: [0, 1], low: 0, high: 1 });
  });

  it("starts at 0 for a single value", () => {
    expect(niceScale(5, 5, whole)).toEqual({
      ticks: [0, 2, 4, 6],
      low: 0,
      high: 6,
    });
  });
});

describe("niceScale from the data", () => {
  const auto = { ...whole, bottom: "auto" as const };
  const ticks = (min: number, max: number, options = {}) =>
    niceScale(min, max, { ...auto, ...options }).ticks;

  it("starts at the gridline under the lowest value, stepping by 250 too", () => {
    expect(niceScale(781, 1250, auto)).toEqual({
      ticks: [750, 1000, 1250],
      low: 750,
      high: 1250,
    });
    expect(ticks(1225, 1250)).toEqual([1220, 1230, 1240, 1250]);
    expect(ticks(12_200, 12_700)).toEqual([12_000, 12_250, 12_500, 12_750]);
  });

  it("never lays the lowest value on the foot, which is 0's place", () => {
    expect(ticks(750, 1250)).toEqual([500, 750, 1000, 1250]);
    expect(niceScale(-5, 8, auto).low).toBe(-10);
  });

  it("starts at 0 where the gridline under the lowest value is 0 or the first over it", () => {
    for (const [min, max] of [
      [0, 1235],
      [300, 1250],
    ] as const)
      expect(niceScale(min, max, auto)).toEqual(niceScale(min, max, whole));
  });

  it("starts at 0 where the counts are so few that each has a gridline of its own", () => {
    for (const [min, max] of [
      [1, 2],
      [3, 4],
      [4, 4],
    ] as const)
      expect(niceScale(min, max, auto)).toEqual(niceScale(min, max, whole));
  });

  it("lays values all alike along the middle, two gridlines either side", () => {
    expect(ticks(1250, 1250)).toEqual([1248, 1249, 1250, 1251, 1252]);
    expect(
      niceScale(62.5, 62.5, { ...fractional, bottom: "auto" }).ticks,
    ).toEqual([62.4, 62.45, 62.5, 62.55, 62.6]);
    // Off a step, between the middle two.
    expect(ticks(12_345, 12_345)).toEqual([12_330, 12_340, 12_350, 12_360]);
  });

  it("does not blow up a change too small to count", () => {
    expect(ticks(1_250_000, 1_250_001)).toEqual([
      1_249_000, 1_250_000, 1_251_000, 1_252_000,
    ]);
    // A sum's binary dust.
    expect(
      niceScale(0.3, 0.1 + 0.2, { ...fractional, bottom: "auto" }).ticks,
    ).toEqual([0.2996, 0.2998, 0.3, 0.3002, 0.3004]);
  });

  it("goes up to a top it is given", () => {
    expect(
      niceScale(82, 91.5, { ...fractional, top: 100, bottom: "auto" }),
    ).toEqual({ ticks: [80, 90, 100], low: 80, high: 100 });
    // Far under it, the axis is as good as from 0.
    expect(
      niceScale(22, 68.2, { ...fractional, top: 100, bottom: "auto" }).low,
    ).toBe(0);
    // Every value over it: nothing to start by.
    expect(ticks(780, 1250, { top: 500 })[0]).toBe(0);
  });
});

describe("niceScale from a bottom it is given", () => {
  it("starts there, its gridlines the steps over it", () => {
    expect(niceScale(781, 1250, { ...whole, bottom: 750 })).toEqual({
      ticks: [750, 1000, 1250],
      low: 750,
      high: 1250,
    });
    expect(niceScale(781, 1250, { ...whole, bottom: 700 })).toEqual({
      ticks: [750, 1000, 1250],
      low: 700,
      high: 1250,
    });
    expect(niceScale(62, 68, { ...whole, bottom: 50, top: 100 }).ticks).toEqual(
      [60, 80, 100],
    );
  });

  it("draws 0 as by default, and cuts off what is negative", () => {
    expect(niceScale(0, 13, { ...whole, bottom: 0 })).toEqual(
      niceScale(0, 13, whole),
    );
    expect(niceScale(-3, 8, { ...whole, bottom: 0 }).low).toBe(0);
  });

  it("still has an axis where every value, or the top, is under it", () => {
    for (const top of [undefined, 90])
      expect(niceScale(62, 68, { ...whole, bottom: 100, top })).toEqual({
        ticks: [100, 101],
        low: 100,
        high: 101,
      });
  });
});
