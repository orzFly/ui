import { describe, expect, it } from "vitest";
import { resolveRows } from "../src/lib/rows.ts";

const day = (date: string, rest: object) => ({
  start: `${date}T00:00:00Z`,
  end: new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString(),
  ...rest,
});

describe("resolveRows", () => {
  it("takes rows with an end as buckets, and rows without as samples", () => {
    const buckets = resolveRows(
      [day("2026-12-01", { n: 1 })],
      [{ key: "n" }],
      false,
    );
    expect(buckets.bucketed).toBe(true);
    expect(buckets.starts).toEqual([Date.parse("2026-12-01T00:00:00Z")]);
    expect(buckets.ends).toEqual([Date.parse("2026-12-02T00:00:00Z")]);
    const samples = resolveRows(
      [{ start: new Date("2026-12-01T13:50:00Z"), n: 1 }],
      [{ key: "n" }],
      false,
    );
    expect(samples.bucketed).toBe(false);
    expect(samples.ends).toEqual([undefined]);
  });

  it("reads null, a missing field and NaN as not known", () => {
    const rows = resolveRows(
      [
        day("2026-11-29", { n: 3 }),
        day("2026-11-30", { n: null }),
        day("2026-12-01", { n: Number.NaN, partial: true }),
        day("2026-12-02", {}),
      ],
      [{ key: "n" }],
      false,
    );
    expect(rows.series[0]?.values).toEqual([3, null, null, null]);
    expect(rows.series[0]?.spans).toEqual([[0, 3], null, null, null]);
    expect(rows.partial).toEqual([false, false, true, false]);
    expect(rows.empty).toBe(false);
  });

  it("stacks bars and areas in the series' order, a value not known as 0, and never lines", () => {
    const rows = resolveRows(
      [
        day("2026-11-30", { a: 2, b: 3, c: 4 }),
        day("2026-12-01", { a: null, b: 5, c: 1 }),
      ],
      [
        { key: "a", mark: "area" },
        { key: "b", mark: "area" },
        { key: "c", mark: "line" },
      ],
      true,
    );
    expect(rows.series.map((each) => each.spans)).toEqual([
      [[0, 2], null],
      [
        [2, 5],
        [0, 5],
      ],
      [
        [0, 4],
        [0, 1],
      ],
    ]);
    // Still not known, for the readout and the table.
    expect(rows.series[0]?.values).toEqual([2, null]);
    expect(rows.max).toBe(5);
  });

  it("stacks bars apart from areas", () => {
    const rows = resolveRows(
      [day("2026-12-01", { a: 2, b: 3, c: 4 })],
      [{ key: "a", mark: "bar" }, { key: "b", mark: "area" }, { key: "c" }],
      true,
    );
    expect(rows.series.map((each) => each.spans[0])).toEqual([
      [0, 2],
      [0, 3],
      [2, 6],
    ]);
  });

  it("takes in a negative value and tells whole values from fractions", () => {
    const whole = resolveRows(
      [day("2026-12-01", { n: -4 })],
      [{ key: "n" }],
      false,
    );
    expect([whole.min, whole.max, whole.integer]).toEqual([-4, 0, true]);
    const fractional = resolveRows(
      [day("2026-12-01", { n: 2.5 })],
      [{ key: "n" }],
      false,
    );
    expect(fractional.integer).toBe(false);
  });

  it("spans a line's own values, and a bar's and an area's from 0, a value not known out of it", () => {
    const span = (mark: "bar" | "line" | "area") => {
      const { min, max } = resolveRows(
        [
          day("2026-11-29", { n: 781 }),
          day("2026-11-30", { n: null }),
          day("2026-12-01", { n: 1225 }),
        ],
        [{ key: "n", mark }],
        false,
      );
      return [min, max];
    };
    expect(span("line")).toEqual([781, 1225]);
    expect(span("bar")).toEqual([0, 1225]);
    expect(span("area")).toEqual([0, 1225]);
  });

  describe("a band", () => {
    const series = [
      { key: "left", mark: "band" as const, between: ["done", "all"] as const },
    ];

    it("runs between its two fields, broken where either is not known", () => {
      const rows = resolveRows(
        [
          day("2026-11-28", { all: 9, done: 4, left: 5 }),
          day("2026-11-29", { all: null, done: 4, left: 5 }),
          day("2026-11-30", { all: 9, left: 5 }),
          day("2026-12-01", { all: 3, done: 8, left: null }),
        ],
        series,
        true,
      );
      // The higher second or first, as they are given: two lines may cross.
      expect(rows.series[0]?.spans).toEqual([[4, 9], null, null, [8, 3]]);
      expect(rows.series[0]?.values).toEqual([5, 5, 5, null]);
    });

    it("spans its edges, whole or not, and never its own value", () => {
      const rows = resolveRows(
        [day("2026-12-01", { all: 1250.5, done: 1225, left: 25.5 })],
        series,
        false,
      );
      expect([rows.min, rows.max, rows.integer]).toEqual([1225, 1250.5, false]);
    });

    it("leaves a stack as it is", () => {
      const rows = resolveRows(
        [day("2026-12-01", { all: 9, done: 4, left: 5, a: 2, b: 3 })],
        [{ key: "a", mark: "area" }, ...series, { key: "b", mark: "area" }],
        true,
      );
      expect(rows.series.map((each) => each.spans[0])).toEqual([
        [0, 2],
        [4, 9],
        [2, 5],
      ]);
    });

    it("is empty where nothing can be drawn, its own value known or not", () => {
      expect(
        resolveRows([day("2026-12-01", { left: 5 })], series, false).empty,
      ).toBe(true);
    });
  });

  it("is empty with no rows, or with no value known", () => {
    expect(resolveRows([], [{ key: "n" }], false).empty).toBe(true);
    expect(
      resolveRows(
        [day("2026-11-30", { n: null }), day("2026-12-01", {})],
        [{ key: "n" }],
        true,
      ).empty,
    ).toBe(true);
  });
});
