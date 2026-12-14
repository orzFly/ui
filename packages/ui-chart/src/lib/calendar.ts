import type { Weekday } from "./time-ticks.ts";

type WeekInfo = { firstDay: number };

/**
 * The day a week starts on where `locale` is read: Sunday in en-US, Monday in en-GB. Monday
 * where the engine cannot tell (no `getWeekInfo()`, nor the older `weekInfo`).
 */
export function weekStartOf(locale: string): Weekday {
  try {
    const tag = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => WeekInfo;
      weekInfo?: WeekInfo;
    };
    const info = tag.getWeekInfo?.() ?? tag.weekInfo;
    // 1 is Monday and 7 Sunday.
    if (info !== undefined) return (info.firstDay % 7) as Weekday;
  } catch {
    // A tag Intl cannot read starts on Monday too.
  }
  return 1;
}

/** The day of the week of a date written `YYYY-MM-DD`. */
export const weekdayOf = (date: string) =>
  new Date(`${date}T00:00:00Z`).getUTCDay() as Weekday;

/** The row a day of the week takes, 0 at the top, in weeks that start on `weekStart`. */
export const rowOf = (weekday: Weekday, weekStart: Weekday) =>
  (weekday - weekStart + 7) % 7;

/** Where each of a run of days sits in a grid of a column a week. */
export interface CalendarGrid {
  /** Days before the first in its week: the first column's empty cells at the top. */
  offset: number;
  weeks: number;
  /** Each day's column and row, from 0. */
  cells: { column: number; row: number }[];
}

/** The grid of a run of consecutive days, `YYYY-MM-DD`, earliest first. */
export function calendarGrid(
  dates: readonly string[],
  weekStart: Weekday,
): CalendarGrid {
  const first = dates[0];
  const offset = first === undefined ? 0 : rowOf(weekdayOf(first), weekStart);
  return {
    offset,
    weeks: Math.ceil((dates.length + offset) / 7),
    cells: dates.map((_, i) => ({
      column: Math.floor((i + offset) / 7),
      row: (i + offset) % 7,
    })),
  };
}

/** The rows that name their day of the week: Monday's, Wednesday's and Friday's. */
export const labelledRows = (weekStart: Weekday) =>
  ([1, 3, 5] as const).map((weekday) => ({
    weekday,
    row: rowOf(weekday, weekStart),
  }));

/** A month's name takes the room of this many columns. */
const MONTH_COLUMNS = 3;

/**
 * The months to name above the grid, by the column of their first week: the month of the first
 * day too when it is not a 1st, unless the next month's name would crowd it. A month that starts
 * too near the right end for its name is not named.
 */
export function monthLabels(
  dates: readonly string[],
  grid: CalendarGrid,
): { column: number; date: string }[] {
  const starts = dates
    .map((date, i) => ({ date, column: grid.cells[i]?.column ?? 0 }))
    .filter(({ date }, i) => i === 0 || date.endsWith("-01"));
  return starts.filter(({ column }, k) => {
    if (column > grid.weeks - MONTH_COLUMNS) return false;
    if (k > 0) return true;
    const next = starts[1];
    return (
      dates[0]?.endsWith("-01") === true ||
      next === undefined ||
      next.column - column >= MONTH_COLUMNS
    );
  });
}
