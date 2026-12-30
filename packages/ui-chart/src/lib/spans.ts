import type { TimestampValue } from "@orz/ui/components/timestamp";
import type { RowGeometry } from "./geometry.tsx";
import { toTime } from "./rows.ts";

/** A stretch of time, `end` outside it. */
export interface TimeSpan<T = TimestampValue> {
  start: T;
  end: T;
}

/**
 * What is read: a chart's bucket or sample, with the instant `at` its middle or its own, or a
 * calendar's day, which has no `at`.
 */
export interface ActiveSpan<T = TimestampValue> extends TimeSpan<T> {
  at?: T;
}

/** A stretch in milliseconds, as the charts reckon with it. */
export type Span = readonly [start: number, end: number];

/** A stretch as the charts reckon with it; `null` for none, and for one with no length or no time. */
export function spanOf(span: TimeSpan | null | undefined): Span | null {
  if (!span) return null;
  const start = toTime(span.start);
  const end = toTime(span.end);
  return start < end ? [start, end] : null;
}

/** What is read, in milliseconds; `null` for nothing, and for no time. */
export function activeOf(
  active: ActiveSpan | null | undefined,
): ActiveSpan<number> | null {
  if (!active) return null;
  const start = toTime(active.start);
  const end = toTime(active.end);
  if (!(start <= end)) return null;
  return active.at === undefined
    ? { start, end }
    : { start, end, at: toTime(active.at) };
}

export const sameActive = (
  a: ActiveSpan<number> | null,
  b: ActiveSpan<number> | null,
) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.start === b.start &&
    a.end === b.end &&
    a.at === b.at);

export const sameSpan = (a: Span | null, b: Span | null) =>
  a === b || (a !== null && b !== null && a[0] === b[0] && a[1] === b[1]);

/** What two stretches share, `null` where they only touch or lie apart. */
export function overlap(a: Span, b: Span): Span | null {
  const start = Math.max(a[0], b[0]);
  const end = Math.min(a[1], b[1]);
  return start < end ? [start, end] : null;
}

/** From the first of two stretches to the last, whichever that is; `null` where neither has a length. */
export function across(a: Span, b: Span): Span | null {
  const start = Math.min(a[0], b[0]);
  const end = Math.max(a[1], b[1]);
  return start < end ? [start, end] : null;
}

/** From the first row's start to the last row's end; `null` where no row has a length. */
export function wholeOf(spans: readonly Span[]): Span | null {
  const first = spans[0];
  const last = spans[spans.length - 1];
  return first && last ? across(first, last) : null;
}

/**
 * Each row's own stretch: a bucket's, or the instants a pointer reads a sample at, from midway to
 * the one before to midway to the one after. The first sample's begins with it, and the last's goes
 * on for half the gap before it. A lone sample's has no length.
 */
export function rowSpans(
  starts: readonly number[],
  ends: readonly (number | undefined)[],
  bucketed: boolean,
): Span[] {
  const between = (i: number) =>
    Math.round(((starts[i] as number) + (starts[i + 1] as number)) / 2);
  const last = starts.length - 1;
  return starts.map((start, i) => {
    if (bucketed) return [start, Math.max(start, ends[i] ?? start)];
    if (last === 0) return [start, start];
    return [
      i === 0 ? start : between(i - 1),
      i === last ? start + (start - between(i - 1)) : between(i),
    ];
  });
}

/** The row an instant is nearest: the one it lies in, or the next where it lies between two. */
export function rowNearTime(time: number, spans: readonly Span[]): number {
  let low = 0;
  let high = spans.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((spans[middle] as Span)[1] > time) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** The row an instant lies in, `null` where it lies in none. */
export function rowHolding(
  time: number,
  spans: readonly Span[],
): number | null {
  const row = rowNearTime(time, spans);
  const span = spans[row];
  return span && span[0] <= time && time < span[1] ? row : null;
}

/** The first and the last row a stretch has any of, `null` where it lies outside them all. */
export function rowsIn(
  span: Span,
  spans: readonly Span[],
): [first: number, last: number] | null {
  const first = spans.findIndex((each) => overlap(each, span) !== null);
  if (first < 0) return null;
  return [first, spans.findLastIndex((each) => overlap(each, span) !== null)];
}

/** Where a stretch is drawn across a plot, in whole px. */
export interface Stretch {
  left: number;
  right: number;
  /** Whether it begins, and ends, in the chart's own time, and not before or after. */
  begins: boolean;
  ends: boolean;
}

/** The least a stretch is drawn across: its two lines, and its ground between them. */
const STRETCH_MIN = 3;

/**
 * Where a stretch stands on the plot, `null` where none of it is in the chart's time. An instant
 * stands by its share of its bucket: buckets are drawn as wide as one another, however long each is.
 */
export function stretchOn(
  span: Span,
  spans: readonly Span[],
  geometry: RowGeometry,
  bucketed: boolean,
): Stretch | null {
  const whole = wholeOf(spans);
  const shown = whole && overlap(span, whole);
  if (!shown) return null;
  const { plot, xs, lefts, rights } = geometry;
  const edge = plot.x + plot.width;
  const at = (time: number) => {
    const i = rowNearTime(time, spans);
    const [start, end] = spans[i] as Span;
    const share = (time - start) / (end - start || 1);
    const x = xs[i] as number;
    const low = bucketed ? (lefts[i] as number) : ((xs[i - 1] ?? x) + x) / 2;
    const next = xs[i + 1];
    // The last sample's stretch goes on past it, and so past the plot, as far as it began before.
    const high = bucketed
      ? (rights[i] as number)
      : next === undefined
        ? 2 * x - low
        : (x + next) / 2;
    return Math.min(edge, low + Math.min(1, Math.max(0, share)) * (high - low));
  };
  const left = Math.round(at(shown[0]));
  const right = Math.round(at(shown[1]));
  const begin = Math.min(left, Math.round(edge) - STRETCH_MIN);
  return {
    left: begin,
    right: Math.max(right, begin + STRETCH_MIN),
    begins: shown[0] === span[0],
    ends: shown[1] === span[1],
  };
}
