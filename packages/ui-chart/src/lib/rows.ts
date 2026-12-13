import type { TimestampValue } from "@orz/ui/components/timestamp";

/** An instant as milliseconds: a `Date`, a number, or an ISO string. */
export function toTime(value: TimestampValue): number {
  return value instanceof Date
    ? value.getTime()
    : typeof value === "number"
      ? value
      : Date.parse(value);
}

/** A row's value for a field: a finite number, or `null` for one not known. */
export function fieldValue(row: object, key: string): number | null {
  const value = (row as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** What the rows give a series to draw. */
export interface SeriesRows {
  /** Each row's value, `null` where it is not known. */
  values: (number | null)[];
  /**
   * Where each row's mark runs from and to: from 0 to the value, or within a stack from the
   * total below it. `null` where the value is not known.
   */
  spans: ([number, number] | null)[];
}

export interface ResolvedRows {
  /** Rows of buckets (with an `end`) rather than samples, by the first row. */
  bucketed: boolean;
  starts: number[];
  /** Each bucket's end, `undefined` for a sample. */
  ends: (number | undefined)[];
  partial: boolean[];
  series: SeriesRows[];
  /** The lowest and highest value drawn, a stack's totals included; 0 with nothing drawn. */
  min: number;
  max: number;
  /** Every value is whole. */
  integer: boolean;
  /** No rows, or no value known. */
  empty: boolean;
}

/**
 * The rows as the series draw them. With `stack`, the bars stack in the series' order, the
 * first at the bottom, and so do the areas; a value not known stacks as 0, yet stays not
 * known. Lines never stack.
 */
export function resolveRows<
  Row extends {
    start: TimestampValue;
    end?: TimestampValue;
    partial?: boolean;
  },
>(
  data: readonly Row[],
  series: readonly { key: string; mark?: "bar" | "line" | "area" }[],
  stack: boolean,
): ResolvedRows {
  const bucketed = data[0]?.end !== undefined;
  const totals = new Map<string, number[]>();
  let min = 0;
  let max = 0;
  let integer = true;
  let known = false;
  const resolved = series.map(({ key, mark = "bar" }): SeriesRows => {
    const values = data.map((row) => fieldValue(row, key));
    // The running total under this series, per row, shared by the marks of its kind.
    let below: number[] | undefined;
    if (stack && mark !== "line") {
      below = totals.get(mark);
      if (below === undefined) {
        below = data.map(() => 0);
        totals.set(mark, below);
      }
    }
    const spans = values.map((value, i): [number, number] | null => {
      const from = below?.[i] ?? 0;
      const to = from + (value ?? 0);
      if (below) below[i] = to;
      if (value === null) return null;
      known = true;
      if (!Number.isInteger(value)) integer = false;
      min = Math.min(min, from, to);
      max = Math.max(max, from, to);
      return [from, to];
    });
    return { values, spans };
  });
  return {
    bucketed,
    starts: data.map((row) => toTime(row.start)),
    ends: data.map((row) =>
      bucketed && row.end !== undefined ? toTime(row.end) : undefined,
    ),
    partial: data.map((row) => row.partial === true),
    series: resolved,
    min,
    max,
    integer,
    empty: !known,
  };
}
