import type { Span } from "./spans.ts";
import { DAY, HOUR, wallClock } from "./time-ticks.ts";

/** How far ahead of UTC a clock in `timeZone` reads at `time`, in milliseconds. */
function offsetAt(time: number, timeZone: string): number {
  const { year, month, day, hour, minute, second } = wallClock(time, timeZone);
  return (
    Date.UTC(year, month - 1, day, hour, minute, second) -
    Math.floor(time / 1000) * 1000
  );
}

/**
 * The first instant of a date in a zone, the date given as its midnight UTC. Where the clocks jump
 * over midnight it is the instant they do, and where they are put back to it, the first of the two.
 * A date they jump over whole begins as the next does.
 */
function firstInstant(date: number, timeZone: string): number {
  // The furthest zones are 12 hours behind UTC and 14 ahead: a change of the clocks near the
  // date's midnight lies between these two looks at them.
  const midnights = [date - 15 * HOUR, date + 13 * HOUR].map(
    (time) => date - offsetAt(time, timeZone),
  );
  const reached = (time: number) => time + offsetAt(time, timeZone) >= date;
  let before = Math.min(...midnights);
  let at = Math.max(...midnights);
  if (reached(before)) return before;
  while (at - before > 1) {
    const middle = Math.floor((before + at) / 2);
    if (reached(middle)) at = middle;
    else before = middle;
  }
  return at;
}

/**
 * Each of a run of dates (`YYYY-MM-DD`) from its first instant in a zone to the next one's. A date
 * the zone's clocks jumped over has no length.
 */
export function daySpans(dates: readonly string[], timeZone: string): Span[] {
  const known = new Map<number, number>();
  let offset: number | undefined;
  const begins = (date: number) => {
    // No date: it has no time to stand for, and Intl throws at one.
    if (Number.isNaN(date)) return date;
    let time = known.get(date);
    if (time === undefined) {
      // A day's clock is as the day before's, but for two days a year: the one look says so.
      const likely = offset === undefined ? undefined : date - offset;
      time =
        likely !== undefined && offsetAt(likely, timeZone) === offset
          ? likely
          : firstInstant(date, timeZone);
      offset = offsetAt(time, timeZone);
      known.set(date, time);
    }
    return time;
  };
  return dates.map((each) => {
    const date = Date.parse(`${each}T00:00:00Z`);
    return [begins(date), begins(date + DAY)];
  });
}
