import { describe, expect, it } from "vitest";
import { weekStartOf } from "../src/lib/calendar.ts";
import {
  bucketTicks,
  DAY,
  HOUR,
  MINUTE,
  onBoundary,
  sampleTicks,
  type TickZone,
  wallClock,
} from "../src/lib/time-ticks.ts";

const UTC: TickZone = { timeZone: "UTC", weekStart: 1 };
const at = (iso: string) => Date.parse(iso);
const iso = (time: number) => new Date(time).toISOString();
const run = (from: string, count: number, length: number) =>
  Array.from({ length: count }, (_, i) => at(from) + i * length);
/** Each tick as its instant, and its edge where it has one. */
const shape = (ticks: ReturnType<typeof bucketTicks>) =>
  ticks.map((tick) =>
    tick.edge === "middle" ? iso(tick.time) : `${tick.edge} ${iso(tick.time)}`,
  );

describe("wallClock", () => {
  it("reads an instant as a clock in the zone does", () => {
    expect(wallClock(at("2026-12-01T18:30:00Z"), "Asia/Kolkata")).toEqual({
      year: 2026,
      month: 12,
      day: 2,
      hour: 0,
      minute: 0,
      second: 0,
      weekday: 3,
    });
  });
});

describe("onBoundary", () => {
  const clock = (time: string, zone = "UTC") => wallClock(at(time), zone);

  it("finds a level's boundaries on the clock of the zone", () => {
    const minute = { unit: "minute", every: 15 } as const;
    expect(onBoundary(clock("2026-12-01T10:45:00Z"), minute, 1)).toBe(true);
    expect(onBoundary(clock("2026-12-01T10:50:00Z"), minute, 1)).toBe(false);
    const hours = { unit: "hour", every: 6 } as const;
    expect(onBoundary(clock("2026-12-01T18:00:00Z"), hours, 1)).toBe(true);
    // 18:30 in Kolkata.
    expect(
      onBoundary(clock("2026-12-01T13:00:00Z", "Asia/Kolkata"), hours, 1),
    ).toBe(false);
    const days = { unit: "day", every: 3 } as const;
    expect(onBoundary(clock("2026-11-28T00:00:00Z"), days, 1)).toBe(true);
    expect(onBoundary(clock("2026-11-29T00:00:00Z"), days, 1)).toBe(false);
    const quarters = { unit: "month", every: 3 } as const;
    expect(onBoundary(clock("2026-10-01T00:00:00Z"), quarters, 1)).toBe(true);
    expect(onBoundary(clock("2026-11-01T00:00:00Z"), quarters, 1)).toBe(false);
  });

  it("starts a week on the day it is given", () => {
    const week = { unit: "week", every: 1 } as const;
    const sunday = clock("2026-11-29T00:00:00Z");
    expect(onBoundary(sunday, week, 0)).toBe(true);
    expect(onBoundary(sunday, week, 1)).toBe(false);
  });
});

describe("bucketTicks", () => {
  it("takes both ends, and the boundaries of the finest level with at most five", () => {
    // 14 days to Dec 1: every third day of the month is the finest level with five or fewer.
    const ticks = bucketTicks(run("2026-11-18T00:00:00Z", 14, DAY), UTC);
    expect(shape(ticks)).toEqual([
      "start 2026-11-18T00:00:00.000Z",
      "2026-11-19T00:00:00.000Z",
      "2026-11-22T00:00:00.000Z",
      "2026-11-25T00:00:00.000Z",
      "2026-11-28T00:00:00.000Z",
      "end 2026-12-01T00:00:00.000Z",
    ]);
    expect(ticks.map((tick) => tick.at)).toEqual([
      0,
      1.5 / 14,
      4.5 / 14,
      7.5 / 14,
      10.5 / 14,
      1,
    ]);
  });

  it("counts the hours in twelves over two days, and marks the midnight", () => {
    const ticks = bucketTicks(run("2026-11-29T14:00:00Z", 48, HOUR), UTC);
    expect(shape(ticks)).toEqual([
      "start 2026-11-29T14:00:00.000Z",
      "2026-11-30T00:00:00.000Z",
      "2026-11-30T12:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
      "2026-12-01T12:00:00.000Z",
      "end 2026-12-01T13:00:00.000Z",
    ]);
    expect(
      ticks.filter((tick) => tick.dayStart).map((tick) => iso(tick.time)),
    ).toEqual(["2026-11-30T00:00:00.000Z", "2026-12-01T00:00:00.000Z"]);
  });

  it("starts the weeks on the reader's first day", () => {
    const days = run("2026-11-02T00:00:00Z", 30, DAY);
    const sundays = bucketTicks(days, {
      timeZone: "UTC",
      weekStart: weekStartOf("en-US"),
    });
    const mondays = bucketTicks(days, {
      timeZone: "UTC",
      weekStart: weekStartOf("en-GB"),
    });
    const middle = (ticks: ReturnType<typeof bucketTicks>) =>
      ticks
        .filter((tick) => tick.edge === "middle")
        .map((tick) => new Date(tick.time).getUTCDay());
    expect(middle(sundays)).toEqual([0, 0, 0, 0]);
    expect(middle(mondays)).toEqual([1, 1, 1, 1]);
  });

  it("finds the hours of a day the clocks go forward, in New York", () => {
    // Midnight to midnight on Mar 8, 2026: 23 hours.
    const zone = { timeZone: "America/New_York", weekStart: 0 } as const;
    const ticks = bucketTicks(run("2026-03-08T05:00:00Z", 23, HOUR), zone);
    expect(shape(ticks)).toEqual([
      "start 2026-03-08T05:00:00.000Z",
      // 6 AM, noon and 6 PM, daylight time.
      "2026-03-08T10:00:00.000Z",
      "2026-03-08T16:00:00.000Z",
      "2026-03-08T22:00:00.000Z",
      "end 2026-03-09T03:00:00.000Z",
    ]);
  });

  it("finds the hours of a day the clocks go back, in New York", () => {
    // Midnight to midnight on Nov 1, 2026: 25 hours.
    const zone = { timeZone: "America/New_York", weekStart: 0 } as const;
    const ticks = bucketTicks(run("2026-11-01T04:00:00Z", 25, HOUR), zone);
    expect(shape(ticks)).toEqual([
      "start 2026-11-01T04:00:00.000Z",
      // 6 AM, noon and 6 PM, standard time.
      "2026-11-01T11:00:00.000Z",
      "2026-11-01T17:00:00.000Z",
      "2026-11-01T23:00:00.000Z",
      "end 2026-11-02T04:00:00.000Z",
    ]);
  });

  it("writes a lone bucket under its middle", () => {
    expect(bucketTicks([at("2026-12-01T00:00:00Z")], UTC)).toEqual([
      {
        value: 0,
        time: at("2026-12-01T00:00:00Z"),
        at: 0.5,
        edge: "middle",
        dayStart: true,
      },
    ]);
  });

  it("has none for no buckets", () => {
    expect(bucketTicks([], UTC)).toEqual([]);
  });
});

describe("sampleTicks", () => {
  const instants = (ticks: ReturnType<typeof sampleTicks>) =>
    ticks.map((tick) => iso(tick.time));

  it("counts a day of samples in sixes of hours, with no ends", () => {
    const ticks = sampleTicks(
      at("2026-11-30T13:50:00Z"),
      at("2026-12-01T13:50:00Z"),
      UTC,
    );
    expect(instants(ticks)).toEqual([
      "2026-11-30T18:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
      "2026-12-01T06:00:00.000Z",
      "2026-12-01T12:00:00.000Z",
    ]);
    expect(ticks.every((tick) => tick.edge === "middle")).toBe(true);
    expect(ticks[1]?.dayStart).toBe(true);
    expect(ticks[0]?.at).toBeCloseTo((4 * HOUR + 10 * MINUTE) / DAY);
  });

  it("finds the hours on a zone half an hour off, in Kolkata", () => {
    const ticks = sampleTicks(
      at("2026-12-01T00:00:00Z"),
      at("2026-12-02T00:00:00Z"),
      { timeZone: "Asia/Kolkata", weekStart: 0 },
    );
    // 6 AM, noon, 6 PM and midnight there.
    expect(instants(ticks)).toEqual([
      "2026-12-01T00:30:00.000Z",
      "2026-12-01T06:30:00.000Z",
      "2026-12-01T12:30:00.000Z",
      "2026-12-01T18:30:00.000Z",
    ]);
    expect(ticks.map((tick) => tick.dayStart)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it("finds the hours across Lord Howe's half-hour clock change", () => {
    // Oct 4, 2026: 2:00 becomes 2:30, from 10:30 ahead of UTC to 11.
    const ticks = sampleTicks(
      at("2026-10-03T13:00:00Z"),
      at("2026-10-04T13:00:00Z"),
      { timeZone: "Australia/Lord_Howe", weekStart: 1 },
    );
    expect(instants(ticks)).toEqual([
      // Midnight, before the change.
      "2026-10-03T13:30:00.000Z",
      // 6 AM, noon and 6 PM, after it, and the next midnight, 23½ hours on.
      "2026-10-03T19:00:00.000Z",
      "2026-10-04T01:00:00.000Z",
      "2026-10-04T07:00:00.000Z",
      "2026-10-04T13:00:00.000Z",
    ]);
  });

  it("counts the days of a month of samples in weeks", () => {
    const ticks = sampleTicks(
      at("2026-11-01T00:00:00Z"),
      at("2026-11-30T00:00:00Z"),
      UTC,
    );
    expect(instants(ticks)).toEqual([
      "2026-11-02T00:00:00.000Z",
      "2026-11-09T00:00:00.000Z",
      "2026-11-16T00:00:00.000Z",
      "2026-11-23T00:00:00.000Z",
      "2026-11-30T00:00:00.000Z",
    ]);
  });

  it("counts a year of samples in quarters", () => {
    const ticks = sampleTicks(
      at("2025-12-02T00:00:00Z"),
      at("2026-12-01T00:00:00Z"),
      UTC,
    );
    expect(instants(ticks)).toEqual([
      "2026-01-01T00:00:00.000Z",
      "2026-04-01T00:00:00.000Z",
      "2026-07-01T00:00:00.000Z",
      "2026-10-01T00:00:00.000Z",
    ]);
  });

  it("writes a lone sample under itself", () => {
    const time = at("2026-12-01T13:50:00Z");
    expect(sampleTicks(time, time, UTC)).toEqual([
      { value: time, time, at: 0.5, edge: "middle", dayStart: false },
    ]);
  });
});
