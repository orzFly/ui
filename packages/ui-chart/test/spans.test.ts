import { describe, expect, it } from "vitest";
import type { RowGeometry } from "../src/lib/geometry.tsx";
import {
  across,
  overlap,
  rowNearTime,
  rowSpans,
  rowsIn,
  type Span,
  spanOf,
  stretchOn,
} from "../src/lib/spans.ts";

/** A plot of 100px from 10, `xs` its rows' places. */
const plotOf = (xs: number[], half = 0): RowGeometry => ({
  plot: { x: 10, y: 0, width: 100, height: 50 },
  xs,
  lefts: xs.map((x) => x - half),
  rights: xs.map((x) => x + half),
  y: (value) => value,
});

/** Four buckets drawn 25px wide: an hour, two hours, a gap of an hour, then two of an hour. */
const HOURS: Span[] = [
  [0, 60],
  [60, 180],
  [240, 300],
  [300, 360],
];
const FOUR = plotOf([22.5, 47.5, 72.5, 97.5], 12.5);
const onFour = (span: Span) => stretchOn(span, HOURS, FOUR, true);

describe("spanOf", () => {
  it("takes a date, a number or an ISO string", () => {
    expect(
      spanOf({
        start: new Date("2026-12-01T00:00:00Z"),
        end: "2026-12-02T00:00:00Z",
      }),
    ).toEqual([Date.UTC(2026, 11, 1), Date.UTC(2026, 11, 2)]);
  });

  it("is none for a stretch with no length, or of no time", () => {
    expect(spanOf(null)).toBeNull();
    expect(spanOf({ start: 5, end: 5 })).toBeNull();
    expect(spanOf({ start: "soon", end: 5 })).toBeNull();
  });
});

describe("overlap and across", () => {
  it("share nothing where they only touch, and run over the gap between", () => {
    expect(overlap([0, 10], [10, 20])).toBeNull();
    expect(overlap([0, 10], [5, 20])).toEqual([5, 10]);
    expect(across([30, 40], [0, 10])).toEqual([0, 40]);
    expect(across([5, 5], [5, 5])).toBeNull();
  });
});

describe("rowSpans", () => {
  it("gives a bucket its own", () => {
    expect(rowSpans([0, 60], [60, 180], true)).toEqual([
      [0, 60],
      [60, 180],
    ]);
  });

  it("gives a sample the instants it is the nearest to, the last's as long after as before", () => {
    const none = [undefined, undefined, undefined];
    expect(rowSpans([0, 10, 40], none, false)).toEqual([
      [0, 5],
      [5, 25],
      [25, 55],
    ]);
  });

  it("gives a lone sample no length", () => {
    expect(rowSpans([7], [undefined], false)).toEqual([[7, 7]]);
  });
});

describe("rowNearTime and rowsIn", () => {
  it("find the bucket an instant lies in, the next where it lies between two, and the ends past them", () => {
    expect(
      [-5, 0, 59, 60, 200, 299, 900].map((t) => rowNearTime(t, HOURS)),
    ).toEqual([0, 0, 0, 1, 2, 2, 3]);
  });

  it("find the first and the last bucket a stretch has any of", () => {
    expect(rowsIn([30, 250], HOURS)).toEqual([0, 2]);
    expect(rowsIn([180, 240], HOURS)).toBeNull();
    expect(rowsIn([360, 400], HOURS)).toBeNull();
  });
});

describe("stretchOn", () => {
  it("runs from a bucket's edge to another's, however long each is", () => {
    expect(onFour([60, 300])).toEqual({
      left: 35,
      right: 85,
      begins: true,
      ends: true,
    });
  });

  it("stands by its share of a bucket where it takes a part of one", () => {
    // Half of the two hours, and a third of nothing past them: the gap has no width.
    expect(onFour([120, 200])).toMatchObject({ left: 48, right: 60 });
  });

  it("says which end lies out of the chart's own time", () => {
    expect(onFour([-60, 60])).toEqual({
      left: 10,
      right: 35,
      begins: false,
      ends: true,
    });
    expect(onFour([300, 900])).toMatchObject({
      right: 110,
      begins: true,
      ends: false,
    });
    expect(onFour([360, 900])).toBeNull();
  });

  it("is never narrower than its lines and a ground between them, nor past the plot", () => {
    expect(onFour([60, 61])).toMatchObject({ left: 35, right: 38 });
    expect(onFour([359, 360])).toMatchObject({ left: 107, right: 110 });
  });

  it("stands between samples by their instants, the last's cut off at the plot's edge", () => {
    const spans = rowSpans([0, 20, 100], [], false);
    const at = plotOf([10, 30, 110]);
    const on = (span: Span) => stretchOn(span, spans, at, false);
    expect(on([10, 60])).toMatchObject({ left: 20, right: 70 });
    expect(on(spans[2] as Span)).toEqual({
      left: 70,
      right: 110,
      begins: true,
      ends: true,
    });
    expect(on([80, 100])).toMatchObject({ left: 90, right: 110 });
  });

  it("draws nothing on a lone sample, or none", () => {
    expect(stretchOn([0, 10], [[7, 7]], plotOf([60]), false)).toBeNull();
    expect(stretchOn([0, 10], [], plotOf([]), true)).toBeNull();
  });
});
