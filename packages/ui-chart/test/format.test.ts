import { describe, expect, it } from "vitest";
import {
  defaultValueWriter,
  rowTime,
  tickTime,
  timeKind,
  VALUE_LABELS,
  valueText,
} from "../src/lib/format.ts";
import { DAY, HOUR, MINUTE } from "../src/lib/time-ticks.ts";

const at = (iso: string) => Date.parse(iso);
const OPTIONS = {
  locale: "en-US",
  timeZone: "UTC",
  now: at("2026-12-01T13:50:00Z"),
  digits: false,
};

describe("defaultValueWriter", () => {
  const write = defaultValueWriter("en");

  it("writes a value as the language writes a number", () => {
    expect(write(12_345)).toBe("12,345");
    expect(write(2.5)).toBe("2.5");
    expect(defaultValueWriter("de")(12_345)).toBe("12.345");
  });

  it("writes an axis's value compact past ten thousand", () => {
    expect(write(12_000, true)).toBe("12K");
    expect(write(12_500, true)).toBe("12.5K");
    expect(write(9_000, true)).toBe("9,000");
  });

  it("writes every digit of an exact axis's value, where two may stand close", () => {
    expect(write(12_250, "exact")).toBe("12.25K");
    expect(write(1_249_000, "exact")).toBe("1.249M");
    expect(write(1_250, "exact")).toBe("1,250");
    expect(write(0.0005, "exact")).toBe("0.0005");
  });
});

describe("timeKind", () => {
  const days = [at("2026-11-30T00:00:00Z"), at("2026-12-01T00:00:00Z")];

  it("takes buckets of a day or longer as days, shorter ones as times", () => {
    expect(timeKind(days, at("2026-12-01T00:00:00Z"))).toBe("date");
    // The day the clocks go forward is 23 hours long.
    expect(timeKind([0], 23 * HOUR)).toBe("date");
    expect(timeKind([0], HOUR)).toBe("time");
  });

  it("takes samples over more than two days as days", () => {
    expect(timeKind([0, 2 * DAY], undefined)).toBe("time");
    expect(timeKind([0, 2 * DAY + MINUTE], undefined)).toBe("date");
  });
});

describe("rowTime", () => {
  it("writes a bucket of a day as its date, and a shorter one as its times", () => {
    expect(
      rowTime(
        at("2026-11-24T00:00:00Z"),
        at("2026-11-25T00:00:00Z"),
        "date",
        OPTIONS,
      ),
    ).toBe("Nov 24");
    expect(
      rowTime(
        at("2026-11-24T00:00:00Z"),
        at("2026-12-01T00:00:00Z"),
        "date",
        OPTIONS,
      ),
    ).toBe("Nov 24 – 30");
    expect(
      rowTime(
        at("2026-11-27T18:00:00Z"),
        at("2026-11-27T19:00:00Z"),
        "time",
        OPTIONS,
      ),
    ).toBe("Nov 27, 6:00 – 7:00 PM");
  });

  it("writes a sample as its date and time", () => {
    expect(
      rowTime(at("2026-11-27T18:40:00Z"), undefined, "time", OPTIONS),
    ).toBe("Nov 27, 6:40 PM");
  });

  it("writes digits before hydration, as a Timestamp does", () => {
    const server = { ...OPTIONS, now: 0, digits: true };
    expect(
      rowTime(
        at("2026-11-24T00:00:00Z"),
        at("2026-11-25T00:00:00Z"),
        "date",
        server,
      ),
    ).toBe("2026-11-24");
    expect(
      rowTime(
        at("2026-11-27T18:00:00Z"),
        at("2026-11-27T19:00:00Z"),
        "time",
        server,
      ),
    ).toBe("2026-11-27 18:00 – 19:00");
    expect(rowTime(at("2026-11-27T18:40:00Z"), undefined, "time", server)).toBe(
      "2026-11-27 18:40",
    );
  });
});

describe("tickTime", () => {
  it("writes a date on an axis of days, a time on an axis of times, and the date at a midnight", () => {
    const noon = at("2026-11-30T12:00:00Z");
    const midnight = at("2026-12-01T00:00:00Z");
    expect(tickTime(noon, "date", false, OPTIONS)).toBe("Nov 30");
    expect(tickTime(noon, "time", false, OPTIONS)).toBe("12:00 PM");
    expect(tickTime(midnight, "time", true, OPTIONS)).toBe("Dec 1");
  });
});

describe("valueText", () => {
  const write = defaultValueWriter("en");

  it("writes a value, one still counting, and one not known", () => {
    expect(valueText(1200, false, write, VALUE_LABELS)).toBe("1,200");
    expect(valueText(7, true, write, VALUE_LABELS)).toBe("7 so far");
    expect(valueText(null, true, write, VALUE_LABELS)).toBe("No data");
  });

  it("takes the app's words", () => {
    const labels = {
      partial: (value: string) => `bisher ${value}`,
      missing: "Keine Daten",
    };
    expect(valueText(7, true, write, labels)).toBe("bisher 7");
    expect(valueText(null, false, write, labels)).toBe("Keine Daten");
  });
});
