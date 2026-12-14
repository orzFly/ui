import { describe, expect, it } from "vitest";
import {
  calendarGrid,
  labelledRows,
  monthLabels,
  weekdayOf,
  weekStartOf,
} from "../src/lib/calendar.ts";
import type { Weekday } from "../src/lib/time-ticks.ts";

/** `count` dates from `from`, `YYYY-MM-DD`. */
const dates = (from: string, count: number) =>
  Array.from({ length: count }, (_, i) =>
    new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000)
      .toISOString()
      .slice(0, 10),
  );

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const satisfies Weekday[];

describe("calendarGrid", () => {
  // Tuesday Dec 1, 2026 to Monday Dec 14.
  const days = dates("2026-12-01", 14);

  it("lays the days in a column a week, under every first day of the week", () => {
    for (const weekStart of WEEKDAYS) {
      const grid = calendarGrid(days, weekStart);
      grid.cells.forEach((cell, i) => {
        expect(cell.row, `${days[i]} from ${weekStart}`).toBe(
          (weekdayOf(days[i] as string) - weekStart + 7) % 7,
        );
      });
      // Each week's days share a column, the next week the next.
      const columns = grid.cells.map((cell) => cell.column);
      expect(columns).toEqual([...columns].sort((a, b) => a - b));
      expect(grid.weeks).toBe((columns.at(-1) as number) + 1);
    }
  });

  it("leaves the first column's days before the first empty, and the last's after", () => {
    // From Monday, Tuesday sits a row down, and the third week holds Monday the 14th alone.
    const monday = calendarGrid(days, 1);
    expect(monday.offset).toBe(1);
    expect(monday.cells[0]).toEqual({ column: 0, row: 1 });
    expect(monday.weeks).toBe(3);
    expect(monday.cells.at(-1)).toEqual({ column: 2, row: 0 });
    // From Tuesday, nothing is left empty at the top.
    const tuesday = calendarGrid(days, 2);
    expect(tuesday.offset).toBe(0);
    expect(tuesday.weeks).toBe(2);
  });

  it("is empty for no days", () => {
    expect(calendarGrid([], 1)).toEqual({ offset: 0, weeks: 0, cells: [] });
  });
});

describe("labelledRows", () => {
  it("names Monday, Wednesday and Friday, wherever the week starts", () => {
    const days = dates("2026-11-30", 7);
    for (const weekStart of WEEKDAYS) {
      const grid = calendarGrid(days, weekStart);
      const named = labelledRows(weekStart).map(({ row }) =>
        weekdayOf(days[grid.cells.findIndex((cell) => cell.row === row)] ?? ""),
      );
      expect(named, `from ${weekStart}`).toEqual([1, 3, 5]);
    }
  });
});

describe("monthLabels", () => {
  it("names each month over its first week, and none too near the right end", () => {
    // A year to Tuesday Dec 1, 2026, weeks from Monday.
    const days = dates("2025-12-02", 365);
    const grid = calendarGrid(days, 1);
    const labels = monthLabels(days, grid);
    expect(labels.map(({ date }) => date.slice(0, 7))).toEqual([
      "2025-12",
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    for (const { column, date } of labels.slice(1)) {
      expect(grid.cells[days.indexOf(date)]?.column).toBe(column);
    }
    // December 2026 starts in the last column.
    expect(grid.cells.at(-1)?.column).toBe(grid.weeks - 1);
  });

  it("leaves out the first month where the next one's name would crowd it", () => {
    const days = dates("2026-10-27", 40);
    const labels = monthLabels(days, calendarGrid(days, 1));
    expect(labels.map(({ date }) => date)).toEqual(["2026-11-01"]);
  });
});

describe("weekStartOf", () => {
  const real = Intl.Locale;
  /** Runs with an `Intl.Locale` that holds only what an engine of the kind gives. */
  function withLocale(fake: unknown, run: () => void) {
    Object.defineProperty(Intl, "Locale", { value: fake, configurable: true });
    try {
      run();
    } finally {
      Object.defineProperty(Intl, "Locale", {
        value: real,
        configurable: true,
      });
    }
  }

  it("starts on Sunday in the US and Monday in Britain", () => {
    expect(weekStartOf("en-US")).toBe(0);
    expect(weekStartOf("en-GB")).toBe(1);
  });

  it("reads getWeekInfo(), or the older weekInfo, Sunday being 7", () => {
    withLocale(
      class {
        getWeekInfo() {
          return { firstDay: 7 };
        }
      },
      () => expect(weekStartOf("en-US")).toBe(0),
    );
    withLocale(
      class {
        weekInfo = { firstDay: 6 };
      },
      () => expect(weekStartOf("ar-EG")).toBe(6),
    );
  });

  it("starts on Monday where the engine cannot say", () => {
    withLocale(class {}, () => expect(weekStartOf("en-US")).toBe(1));
  });
});
