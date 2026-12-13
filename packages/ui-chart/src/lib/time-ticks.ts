export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** 0 is Sunday, as `Date.prototype.getDay` counts. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** A run of whole units a tick may fall on the boundaries of. */
export interface TickLevel {
  unit: "minute" | "hour" | "day" | "week" | "month";
  every: number;
}

/** The levels a time axis may be ticked at, finest first. */
export const LEVELS: readonly TickLevel[] = [
  { unit: "minute", every: 5 },
  { unit: "minute", every: 10 },
  { unit: "minute", every: 15 },
  { unit: "minute", every: 30 },
  { unit: "hour", every: 1 },
  { unit: "hour", every: 2 },
  { unit: "hour", every: 3 },
  { unit: "hour", every: 6 },
  { unit: "hour", every: 12 },
  { unit: "day", every: 1 },
  { unit: "day", every: 2 },
  { unit: "day", every: 3 },
  { unit: "week", every: 1 },
  { unit: "month", every: 1 },
  { unit: "month", every: 3 },
];

/** The most boundaries a level may put in a window to be the one ticked at. */
const MOST = 5;

/** An instant as a clock on the wall reads it in a zone. */
export interface WallClock {
  year: number;
  /** 1 to 12. */
  month: number;
  /** 1 to 31. */
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: Weekday;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const clocks = new Map<string, Intl.DateTimeFormat>();

/** How a clock in `timeZone` reads `time`. */
export function wallClock(time: number, timeZone: string): WallClock {
  let format = clocks.get(timeZone);
  if (format === undefined) {
    // English and digits whatever the reader's language: the parts are read, never shown.
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      weekday: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    clocks.set(timeZone, format);
  }
  const clock: Record<string, number> = {};
  for (const part of format.formatToParts(time)) {
    if (part.type === "weekday") clock.weekday = WEEKDAYS.indexOf(part.value);
    else if (part.type !== "literal") clock[part.type] = Number(part.value);
  }
  return clock as unknown as WallClock;
}

/** Whether a clock reads the start of a day. */
export const isMidnight = (clock: WallClock) =>
  clock.hour === 0 && clock.minute === 0 && clock.second === 0;

/** Whether a clock reads a boundary of `level`: a whole 15 minutes, a midnight, a Monday. */
export function onBoundary(
  clock: WallClock,
  level: TickLevel,
  weekStart: Weekday,
): boolean {
  if (clock.second !== 0) return false;
  switch (level.unit) {
    case "minute":
      return clock.minute % level.every === 0;
    case "hour":
      return clock.minute === 0 && clock.hour % level.every === 0;
    case "day":
      return isMidnight(clock) && (clock.day - 1) % level.every === 0;
    case "week":
      return isMidnight(clock) && clock.weekday === weekStart;
    case "month":
      return (
        isMidnight(clock) &&
        clock.day === 1 &&
        (clock.month - 1) % level.every === 0
      );
  }
}

/**
 * The least time from one boundary of `level` to the next, an hour short for a clock change,
 * and a day's levels a day apart at a month's end (the 31st, then the 1st).
 */
function shortestGap(level: TickLevel): number {
  switch (level.unit) {
    case "minute":
      return level.every * MINUTE;
    case "hour":
      return (level.every - 1) * HOUR;
    case "day":
      return DAY - 2 * HOUR;
    case "week":
      return 7 * DAY - 2 * HOUR;
    case "month":
      return level.every * 27 * DAY;
  }
}

/** Where a tick sits on the time axis, and what it labels. */
export interface TimeTick {
  /** The row's index where the rows are buckets; the instant where they are samples. */
  value: number;
  /** The instant it labels. */
  time: number;
  /** Where along the plot, from 0 at its left to 1 at its right. */
  at: number;
  /**
   * How its label sits on `at`: the first bucket's from the plot's left edge, the last's up to
   * its right edge, any other centred.
   */
  edge: "start" | "end" | "middle";
  /** It is a midnight where the zone is: an axis of times writes its date. */
  dayStart: boolean;
}

export interface TickZone {
  timeZone: string;
  weekStart: Weekday;
}

/**
 * The ticks a row of buckets may take: both ends, and the boundaries among the buckets' starts
 * of the finest level that puts at most five there.
 */
export function bucketTicks(
  starts: readonly number[],
  { timeZone, weekStart }: TickZone,
): TimeTick[] {
  const n = starts.length;
  if (n === 0) return [];
  const clocks = starts.map((start) => wallClock(start, timeZone));
  const tick = (i: number): TimeTick => ({
    value: i,
    time: starts[i] as number,
    at: n === 1 ? 0.5 : i === 0 ? 0 : i === n - 1 ? 1 : (i + 0.5) / n,
    edge:
      n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle",
    dayStart: isMidnight(clocks[i] as WallClock),
  });
  if (n === 1) return [tick(0)];
  let found: number[] = [];
  for (const level of LEVELS) {
    found = [];
    for (const [i, clock] of clocks.entries()) {
      if (onBoundary(clock, level, weekStart)) found.push(i);
      if (found.length > MOST) break;
    }
    if (found.length <= MOST) break;
  }
  const kept = new Set([0, ...found, n - 1]);
  return [...kept].sort((a, b) => a - b).map(tick);
}

/** The boundaries of `level` from `first` to `last`; past `most` of them, `null`. */
function boundaries(
  first: number,
  last: number,
  level: TickLevel,
  zone: TickZone,
  most: number,
): number[] | null {
  // Every zone's offset is a whole number of quarter hours, and every minute level is in
  // fives, so a boundary is always on this grid.
  const step = level.unit === "minute" ? 5 * MINUTE : 15 * MINUTE;
  const grid = (time: number) => Math.ceil(time / step) * step;
  const found: number[] = [];
  for (let time = grid(first); time <= last; ) {
    const clock = wallClock(time, zone.timeZone);
    if (!onBoundary(clock, level, zone.weekStart)) {
      time += step;
      continue;
    }
    found.push(time);
    if (found.length > most) return null;
    time = grid(time + Math.max(step, shortestGap(level)));
  }
  return found;
}

/**
 * The ticks a span of samples may take, from the first sample to the last: the boundaries of
 * the finest level that puts at most five there. A lone sample is its own tick.
 */
export function sampleTicks(
  first: number,
  last: number,
  zone: TickZone,
): TimeTick[] {
  const tick = (time: number): TimeTick => ({
    value: time,
    time,
    at: last > first ? (time - first) / (last - first) : 0.5,
    edge: "middle",
    dayStart: isMidnight(wallClock(time, zone.timeZone)),
  });
  if (!(last > first)) return [tick(first)];
  for (const level of LEVELS) {
    const found = boundaries(first, last, level, zone, MOST);
    if (found !== null) return found.map(tick);
  }
  const coarsest = LEVELS[LEVELS.length - 1] as TickLevel;
  return (boundaries(first, last, coarsest, zone, Infinity) ?? []).map(tick);
}
