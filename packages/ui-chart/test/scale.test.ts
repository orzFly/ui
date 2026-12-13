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
