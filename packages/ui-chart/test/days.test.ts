import { describe, expect, it } from "vitest";
import { daySpans } from "../src/lib/days.ts";

const HOUR = 3_600_000;
const iso = (dates: string[], zone: string) =>
  daySpans(dates, zone).map(([start, end]) => [
    new Date(start).toISOString().slice(0, 16),
    (end - start) / HOUR,
  ]);

describe("daySpans", () => {
  it("runs from midnight to midnight, UTC or a zone's own", () => {
    expect(iso(["2026-12-01", "2026-12-02"], "UTC")).toEqual([
      ["2026-12-01T00:00", 24],
      ["2026-12-02T00:00", 24],
    ]);
    expect(iso(["2026-12-01"], "Asia/Kolkata")).toEqual([
      ["2026-11-30T18:30", 24],
    ]);
  });

  it("is an hour short, or long, on the days the clocks change", () => {
    expect(
      iso(["2026-03-07", "2026-03-08", "2026-03-09"], "America/New_York"),
    ).toEqual([
      ["2026-03-07T05:00", 24],
      ["2026-03-08T05:00", 23],
      ["2026-03-09T04:00", 24],
    ]);
    expect(
      iso(["2026-10-31", "2026-11-01", "2026-11-02"], "America/New_York"),
    ).toEqual([
      ["2026-10-31T04:00", 24],
      ["2026-11-01T04:00", 25],
      ["2026-11-02T05:00", 24],
    ]);
  });

  it("begins at the first instant there is where the clocks jump over midnight", () => {
    // Beirut's go from midnight to one o'clock.
    expect(
      iso(["2026-03-28", "2026-03-29", "2026-03-30"], "Asia/Beirut"),
    ).toEqual([
      ["2026-03-27T22:00", 24],
      ["2026-03-28T22:00", 23],
      ["2026-03-29T21:00", 24],
    ]);
  });

  it("begins at the first of two midnights, and after the hour that is put back before one", () => {
    // Havana's go from one o'clock back to midnight, Beirut's from midnight back to eleven.
    expect(iso(["2026-11-01", "2026-11-02"], "America/Havana")).toEqual([
      ["2026-11-01T04:00", 25],
      ["2026-11-02T05:00", 24],
    ]);
    expect(iso(["2026-10-24", "2026-10-25"], "Asia/Beirut")).toEqual([
      ["2026-10-23T21:00", 25],
      ["2026-10-24T22:00", 24],
    ]);
  });

  it("gives a date a zone went without no length", () => {
    expect(
      iso(["2011-12-29", "2011-12-30", "2011-12-31"], "Pacific/Apia"),
    ).toEqual([
      ["2011-12-29T10:00", 24],
      ["2011-12-30T10:00", 0],
      ["2011-12-30T10:00", 24],
    ]);
  });

  it("gives what is no date no time", () => {
    expect(daySpans(["soon"], "Asia/Tokyo")).toEqual([
      [Number.NaN, Number.NaN],
    ]);
  });

  it("agrees with the clock on every day of a year, wherever it is", () => {
    const dates = Array.from({ length: 366 }, (_, i) =>
      new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
    );
    for (const zone of [
      "America/New_York",
      "Asia/Beirut",
      "Australia/Lord_Howe",
      "America/Santiago",
      "Pacific/Kiritimati",
    ]) {
      const date = new Intl.DateTimeFormat("en-CA", {
        timeZone: zone,
        dateStyle: "short",
      });
      const spans = daySpans(dates, zone);
      const wrong = dates.filter(
        (each, i) =>
          date.format(spans[i]?.[0]) !== each ||
          date.format((spans[i]?.[0] as number) - 1) === each ||
          date.format((spans[i]?.[1] as number) - 1) !== each,
      );
      expect(wrong, zone).toEqual([]);
    }
  });
});
