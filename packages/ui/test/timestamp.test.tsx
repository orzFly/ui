import { act, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatTimestamp,
  formatTimestampRange,
  Timestamp,
  TimestampProvider,
  TimestampRange,
} from "../src/components/timestamp.tsx";
import { drawn, partCascaded } from "./part-css.ts";

const NOW = Date.parse("2026-11-27T19:30:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(NOW + ms).toISOString();

const US = { locale: "en-US", timeZone: "UTC" };
const GB = { locale: "en-GB", timeZone: "UTC" };
const CN = { locale: "zh-CN", timeZone: "UTC" };
const DE = { locale: "de-DE", timeZone: "UTC" };

function inUs(children: ReactNode) {
  return (
    <TimestampProvider locale="en-US" timeZone="UTC">
      {children}
    </TimestampProvider>
  );
}

const shown = () => document.querySelector("time");

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("formatTimestamp", () => {
  it("leaves the year out within this year, and writes it otherwise", () => {
    expect(formatTimestamp(at(-2 * HOUR), "datetime", US)).toBe(
      "Nov 27, 5:30 PM",
    );
    expect(formatTimestamp("2025-11-27T19:30:00Z", "datetime", US)).toBe(
      "Nov 27, 2025, 7:30 PM",
    );
    expect(formatTimestamp(at(-2 * HOUR), "date", US)).toBe("Nov 27");
    expect(formatTimestamp("2025-03-01T00:00:00Z", "date", US)).toBe(
      "Mar 1, 2025",
    );
  });

  it("takes the year in the zone it writes in", () => {
    // Already 2027 in Tokyo, still 2026 in UTC.
    const newYear = "2026-12-31T20:00:00Z";
    const options = { locale: "en-US", now: newYear };
    expect(
      formatTimestamp(newYear, "date", { ...options, timeZone: "Asia/Tokyo" }),
    ).toBe("Jan 1");
    expect(
      formatTimestamp("2026-06-01T00:00:00Z", "date", {
        ...options,
        timeZone: "Asia/Tokyo",
      }),
    ).toBe("Jun 1, 2026");
  });

  it("says how long ago, then the date past a week", () => {
    const ago = (ms: number) => formatTimestamp(at(-ms), "relative", US);
    expect(ago(20_000)).toBe("now");
    expect(ago(4 * MINUTE + 59_000)).toBe("4m ago");
    expect(ago(3 * HOUR)).toBe("3h ago");
    expect(ago(DAY + HOUR)).toBe("1d ago");
    expect(ago(6 * DAY)).toBe("6d ago");
    expect(ago(7 * DAY)).toBe("Nov 20");
    expect(formatTimestamp(at(2 * HOUR), "relative", US)).toBe("in 2h");
    expect(formatTimestamp(at(30 * DAY), "relative", US)).toBe("Dec 27");
  });

  it("speaks the reader's language", () => {
    expect(
      formatTimestamp(at(-4 * MINUTE), "relative", {
        locale: "zh-CN",
        timeZone: "UTC",
      }),
    ).toBe("4分钟前");
  });

  it("gives back what it cannot read", () => {
    expect(formatTimestamp("soon", "datetime", US)).toBe("soon");
  });

  it("writes the hour as the locale writes a short time", () => {
    const early = "2026-11-27T06:05:00Z";
    expect(formatTimestamp(early, "datetime", US)).toBe("Nov 27, 6:05 AM");
    expect(formatTimestamp(early, "datetime", GB)).toBe("27 Nov, 06:05");
    expect(formatTimestamp(early, "datetime", CN)).toBe("11月27日 06:05");
    expect(formatTimestamp(early, "datetime", DE)).toBe("27. Nov., 06:05");
    expect(
      formatTimestamp(early, "datetime", { locale: "ja-JP", timeZone: "UTC" }),
    ).toBe("11月27日 6:05");
  });
});

describe("formatTimestamp, the time alone", () => {
  it("writes the time with no date, for where the day is already given", () => {
    // A chart's axis over the last 24 hours.
    expect(formatTimestamp("2026-11-27T18:42:00Z", "time", US)).toBe("6:42 PM");
    expect(formatTimestamp("2026-11-28T00:42:00Z", "time", US)).toBe(
      "12:42 AM",
    );
    expect(formatTimestamp("2026-11-27T18:42:00Z", "time", GB)).toBe("18:42");
    expect(formatTimestamp("2026-11-28T00:42:00Z", "time", GB)).toBe("00:42");
    expect(formatTimestamp("2026-11-28T00:42:00Z", "time", CN)).toBe("00:42");
    expect(formatTimestamp("2026-11-28T00:42:00Z", "time", DE)).toBe("00:42");
  });

  it("writes no year, whatever the year", () => {
    expect(formatTimestamp("2025-11-27T18:42:00Z", "time", US)).toBe("6:42 PM");
  });

  it("takes the time in the zone it writes in", () => {
    expect(
      formatTimestamp("2026-11-27T18:42:00Z", "time", {
        locale: "en-GB",
        timeZone: "Asia/Tokyo",
      }),
    ).toBe("03:42");
  });
});

describe("formatTimestampRange", () => {
  const range = (
    start: string,
    end: string,
    kind?: "datetime" | "date",
    options = US,
  ) => formatTimestampRange(start, end, kind, options);
  const hour = ["2026-11-27T18:00:00Z", "2026-11-27T19:00:00Z"] as const;
  const pastMidnight = [
    "2026-11-14T18:00:00Z",
    "2026-11-15T00:00:00Z",
  ] as const;
  // A week the server sends as [Nov 29 00:00, Dec 6 00:00).
  const intoDecember = [
    "2026-11-29T00:00:00Z",
    "2026-12-06T00:00:00Z",
  ] as const;

  it("writes what both ends share once", () => {
    // An hour's bucket in a chart's readout.
    expect(range(...hour)).toBe("Nov 27, 6:00 – 7:00 PM");
    // Six hours, past midnight.
    expect(range(...pastMidnight)).toBe("Nov 14, 6:00 PM – Nov 15, 12:00 AM");
  });

  it("writes the days a span covers, its end not among them", () => {
    // A week the server sends as [Nov 24 00:00, Dec 1 00:00).
    expect(range("2026-11-24T00:00:00Z", "2026-12-01T00:00:00Z", "date")).toBe(
      "Nov 24 – 30",
    );
    expect(range(...intoDecember, "date")).toBe("Nov 29 – Dec 5");
    // Written as instants, its end is the instant it is.
    expect(range("2026-11-24T00:00:00Z", "2026-12-01T00:00:00Z")).toBe(
      "Nov 24, 12:00 AM – Dec 1, 12:00 AM",
    );
    expect(range("2026-11-24T00:00:00Z", "2026-11-25T00:00:00Z", "date")).toBe(
      "Nov 24",
    );
    expect(range("2026-11-24T00:00:00Z", "2026-11-30T15:00:00Z", "date")).toBe(
      "Nov 24 – 30",
    );
  });

  it("speaks the reader's language", () => {
    expect(range(...hour, "datetime", GB)).toBe("27 Nov, 18:00–19:00");
    expect(range(...pastMidnight, "datetime", GB)).toBe(
      "14 Nov, 18:00 – 15 Nov, 00:00",
    );
    expect(range(...intoDecember, "date", GB)).toBe("29 Nov – 5 Dec");

    expect(range(...hour, "datetime", CN)).toBe("11/27 18:00–19:00");
    expect(range(...pastMidnight, "datetime", CN)).toBe(
      "11/14 18:00 – 11/15 00:00",
    );
    expect(range(...intoDecember, "date", CN)).toBe("11/29 – 12/5");

    expect(range(...hour, "datetime", DE)).toBe("27. Nov., 18:00–19:00 Uhr");
    expect(range(...pastMidnight, "datetime", DE)).toBe(
      "14. Nov., 18:00 – 15. Nov., 00:00",
    );
    expect(range(...intoDecember, "date", DE)).toBe("29. Nov. – 5. Dez.");
  });

  it("leaves the year out when both ends are this year, and writes it otherwise", () => {
    expect(range("2025-11-24T00:00:00Z", "2025-12-01T00:00:00Z", "date")).toBe(
      "Nov 24 – 30, 2025",
    );
    expect(range("2025-12-29T00:00:00Z", "2026-01-05T00:00:00Z", "date")).toBe(
      "Dec 29, 2025 – Jan 4, 2026",
    );
    expect(
      range("2025-12-29T00:00:00Z", "2026-01-05T00:00:00Z", "date", GB),
    ).toBe("29 Dec 2025 – 4 Jan 2026");
    expect(range("2025-12-31T22:00:00Z", "2026-01-01T02:00:00Z")).toBe(
      "Dec 31, 2025, 10:00 PM – Jan 1, 2026, 2:00 AM",
    );
    // Its last day is still this year: the span ends as next year begins.
    expect(range("2026-12-25T00:00:00Z", "2027-01-01T00:00:00Z", "date")).toBe(
      "Dec 25 – 31",
    );
  });

  it("takes the days in the zone it writes in", () => {
    // Midnight to midnight in UTC is nine to nine in Tokyo.
    expect(
      range("2026-11-24T00:00:00Z", "2026-12-01T00:00:00Z", "date", {
        locale: "en-US",
        timeZone: "Asia/Tokyo",
      }),
    ).toBe("Nov 24 – Dec 1");
  });

  it("writes an end it cannot read as it came", () => {
    expect(range("2026-11-27T18:00:00Z", "soon")).toBe(
      "Nov 27, 6:00 PM – soon",
    );
  });
});

describe("Timestamp", () => {
  it("is a <time> with its instant, and the instant in full as its title", () => {
    render(inUs(<Timestamp value={at(-2 * HOUR)} className="text-ui-sm" />));
    const time = shown();
    expect(time?.textContent).toBe("Nov 27, 5:30 PM");
    expect(time?.getAttribute("datetime")).toBe("2026-11-27T17:30:00.000Z");
    expect(time?.getAttribute("title")).toBe("Nov 27, 2026, 5:30:00 PM UTC");
    expect(time?.className).toBe("orz-timestamp text-ui-sm");
  });

  it("writes the time alone, and still titles the instant in full", () => {
    render(inUs(<Timestamp value={at(-2 * HOUR)} format="time" />));
    expect(shown()?.textContent).toBe("5:30 PM");
    expect(shown()?.getAttribute("datetime")).toBe("2026-11-27T17:30:00.000Z");
    expect(shown()?.getAttribute("title")).toBe("Nov 27, 2026, 5:30:00 PM UTC");
  });

  it("titles every format in full", () => {
    render(inUs(<Timestamp value={at(-4 * MINUTE)} format="relative" />));
    expect(shown()?.textContent).toBe("4m ago");
    expect(shown()?.getAttribute("title")).toBe("Nov 27, 2026, 7:26:00 PM UTC");
  });

  it("keeps a relative time current, as the clock goes on", () => {
    render(inUs(<Timestamp value={at(-30_000)} format="relative" />));
    expect(shown()?.textContent).toBe("now");
    act(() => vi.advanceTimersByTime(30_000));
    expect(shown()?.textContent).toBe("1m ago");
    act(() => vi.advanceTimersByTime(58 * MINUTE));
    expect(shown()?.textContent).toBe("59m ago");
    act(() => vi.advanceTimersByTime(MINUTE));
    expect(shown()?.textContent).toBe("1h ago");
    act(() => vi.advanceTimersByTime(7 * DAY));
    expect(shown()?.textContent).toBe("Nov 27");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("counts down to a time ahead", () => {
    render(inUs(<Timestamp value={at(2 * MINUTE)} format="relative" />));
    expect(shown()?.textContent).toBe("in 2m");
    act(() => vi.advanceTimersByTime(MINUTE));
    expect(shown()?.textContent).toBe("in 1m");
    act(() => vi.advanceTimersByTime(MINUTE));
    expect(shown()?.textContent).toBe("now");
  });

  it("looks again when the page is shown, after a sleep its timer slept through", () => {
    render(inUs(<Timestamp value={at(-2 * MINUTE)} format="relative" />));
    vi.setSystemTime(NOW + 3 * HOUR);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(shown()?.textContent).toBe("3h ago");
  });

  it("stops ticking at a fixed now", () => {
    render(
      <TimestampProvider locale="en-US" timeZone="UTC" now={at(10 * MINUTE)}>
        <Timestamp value={at(0)} format="relative" />
      </TimestampProvider>,
    );
    expect(shown()?.textContent).toBe("10m ago");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves no timer behind once unmounted", () => {
    const { unmount } = render(
      inUs(<Timestamp value={at(-MINUTE)} format="relative" />),
    );
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("builds one formatter per locale, zone and shape, however many it draws", () => {
    const made = vi.spyOn(Intl, "DateTimeFormat");
    render(
      <TimestampProvider locale="en-GB" timeZone="Europe/Paris">
        {Array.from({ length: 50 }, (_, i) => at(-i * DAY * 40)).map(
          (value) => (
            <Timestamp key={value} value={value} />
          ),
        )}
      </TimestampProvider>,
    );
    // The two shapes (this year, another year), their title, the year they compare, and the
    // short time that gives the locale's hour.
    expect(made.mock.calls.length).toBeLessThanOrEqual(5);
    made.mockRestore();
  });

  it("writes what it cannot read as it came", () => {
    render(<Timestamp value="soon" />);
    expect(shown()?.textContent).toBe("soon");
    expect(shown()?.hasAttribute("datetime")).toBe(false);
  });
});

describe("TimestampRange", () => {
  const range = () => document.querySelector("[data-slot=timestamp-range]");
  const ends = () => [
    ...document.querySelectorAll("[data-slot=timestamp-range] time"),
  ];

  it("puts each end's own part in a <time> with its instant, and both in full as its title", () => {
    render(
      inUs(
        <TimestampRange
          start="2026-11-27T18:00:00Z"
          end="2026-11-27T19:00:00Z"
          className="text-ui-sm"
        />,
      ),
    );
    expect(range()?.textContent).toBe("Nov 27, 6:00 – 7:00 PM");
    expect(
      ends().map((time) => [time.textContent, time.getAttribute("datetime")]),
    ).toEqual([
      ["6:00", "2026-11-27T18:00:00.000Z"],
      ["7:00", "2026-11-27T19:00:00.000Z"],
    ]);
    expect(range()?.getAttribute("title")).toBe(
      "Nov 27, 2026, 6:00:00 PM UTC – 7:00:00 PM UTC",
    );
    const drawnRange = range();
    if (!drawnRange) throw new Error("no range");
    // Its digits tabular, by its own look; the caller's class after it.
    expect(drawnRange.className).toBe("orz-timestamp-range text-ui-sm");
    expect(
      partCascaded(drawnRange, "font-variant-numeric", { utilities: false }),
    ).toBe(drawn("timestamp-range", "tabular-nums", "font-variant-numeric"));
  });

  it("ends a span of days on its last instant", () => {
    render(
      inUs(
        <TimestampRange
          start="2026-11-24T00:00:00Z"
          end="2026-12-01T00:00:00Z"
          format="date"
        />,
      ),
    );
    expect(range()?.textContent).toBe("Nov 24 – 30");
    expect(ends().map((time) => time.getAttribute("datetime"))).toEqual([
      "2026-11-24T00:00:00.000Z",
      "2026-11-30T23:59:59.999Z",
    ]);
  });

  it("is one <time> where both ends write the same", () => {
    render(
      inUs(
        <TimestampRange
          start="2026-11-24T00:00:00Z"
          end="2026-11-25T00:00:00Z"
          format="date"
        />,
      ),
    );
    expect(range()?.textContent).toBe("Nov 24");
    expect(ends().map((time) => time.getAttribute("datetime"))).toEqual([
      "2026-11-24T00:00:00.000Z",
    ]);
  });

  it("writes an end it cannot read as it came", () => {
    render(inUs(<TimestampRange start="2026-11-27T18:00:00Z" end="soon" />));
    expect(range()?.textContent).toBe("Nov 27, 6:00 PM – soon");
  });
});

// Once hydrated the reader's locale, where the app names none, is the machine's, which these
// tests do not fix: they ask the functions for it.
describe("Timestamp rendered on the server", () => {
  const timeTexts = (html: string) => {
    const root = document.createElement("div");
    root.innerHTML = html;
    return [...root.querySelectorAll("[data-slot]")].map((each) => [
      each.textContent,
      each.getAttribute("title"),
    ]);
  };

  it("writes digits alone, with the year and UTC named, the same in every locale", () => {
    const tree = (locale?: string) => (
      <TimestampProvider locale={locale}>
        <Timestamp value="2026-11-27T06:05:00Z" />
        <Timestamp value="2026-11-27T18:42:07Z" format="time" />
        <Timestamp value="2026-11-27T18:42:00Z" format="date" />
        <Timestamp value={at(-4 * MINUTE)} format="relative" />
      </TimestampProvider>
    );
    const html = renderToString(tree());
    expect(timeTexts(html)).toEqual([
      ["2026-11-27 06:05 UTC", "2026-11-27 06:05:00 UTC"],
      ["18:42 UTC", "2026-11-27 18:42:07 UTC"],
      ["2026-11-27", "2026-11-27 18:42:00 UTC"],
      ["2026-11-27 19:26 UTC", "2026-11-27 19:26:00 UTC"],
    ]);
    for (const locale of ["en-US", "en-GB", "zh-CN", "ja", "ar-EG", "is"]) {
      expect(renderToString(tree(locale))).toBe(html);
    }
  });

  it("writes a range with its year, then the reader's once hydrated, with no mismatch", async () => {
    const tree = (
      <TimestampProvider timeZone="UTC">
        <TimestampRange start="2025-11-24T00:00:00Z" end={at(0)} />
        <TimestampRange start={at(-HOUR)} end={at(0)} />
      </TimestampProvider>
    );
    const root = document.createElement("div");
    root.innerHTML = renderToString(tree);
    document.body.append(root);
    const texts = () =>
      [...root.querySelectorAll("[data-slot=timestamp-range]")].map(
        (range) => range.textContent,
      );
    expect(texts()).toEqual([
      "2025-11-24 00:00 – 2026-11-27 19:30",
      "2026-11-27 18:30 – 19:30",
    ]);
    const recoverable = vi.fn();
    await act(async () => {
      hydrateRoot(root, tree, { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    const reader = { timeZone: "UTC" };
    expect(texts()).toEqual([
      formatTimestampRange("2025-11-24T00:00:00Z", at(0), "datetime", reader),
      formatTimestampRange(at(-HOUR), at(0), "datetime", reader),
    ]);
    root.remove();
  });

  it("writes the year and UTC, then the reader's once hydrated, with no mismatch", async () => {
    const tree = <Timestamp value={at(-4 * MINUTE)} format="relative" />;
    const html = renderToString(tree);
    expect(html).toContain(">2026-11-27 19:26 UTC<");
    const root = document.createElement("div");
    root.innerHTML = html;
    document.body.append(root);
    const recoverable = vi.fn();
    await act(async () => {
      hydrateRoot(root, tree, { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(root.querySelector("time")?.textContent).toBe(
      formatTimestamp(at(-4 * MINUTE), "relative"),
    );
    root.remove();
  });

  it("leaves a zone the app named out of the text, and gives its offset in the title", () => {
    const html = (timeZone: string) =>
      renderToString(
        <TimestampProvider locale="zh-CN" timeZone={timeZone}>
          <Timestamp value="2026-11-27T19:30:00Z" />
          <Timestamp value="2026-11-27T19:30:00Z" format="time" />
        </TimestampProvider>,
      );
    expect(timeTexts(html("Asia/Tokyo"))).toEqual([
      ["2026-11-28 04:30", "2026-11-28 04:30:00 UTC+9"],
      ["04:30", "2026-11-28 04:30:00 UTC+9"],
    ]);
    expect(timeTexts(html("Asia/Kolkata"))[0]).toEqual([
      "2026-11-28 01:00",
      "2026-11-28 01:00:00 UTC+5:30",
    ]);
    expect(timeTexts(html("America/St_Johns"))[0]).toEqual([
      "2026-11-27 16:00",
      "2026-11-27 16:00:00 UTC-3:30",
    ]);
    expect(timeTexts(html("Europe/London"))[0]).toEqual([
      "2026-11-27 19:30",
      "2026-11-27 19:30:00 UTC",
    ]);
  });

  it("writes a range's shared date once, each end's own part in a <time>", () => {
    const tree = (
      <TimestampProvider locale="sv">
        <TimestampRange
          start="2026-11-27T18:00:00Z"
          end="2026-11-27T19:00:00Z"
        />
        <TimestampRange
          start="2026-11-14T18:00:00Z"
          end="2026-11-15T00:00:00Z"
        />
        <TimestampRange
          start="2026-11-24T00:00:00Z"
          end="2026-12-01T00:00:00Z"
          format="date"
        />
        <TimestampRange
          start="2026-11-24T00:00:00Z"
          end="2026-11-25T00:00:00Z"
          format="date"
        />
      </TimestampProvider>
    );
    const root = document.createElement("div");
    root.innerHTML = renderToString(tree);
    const ranges = [...root.querySelectorAll("[data-slot=timestamp-range]")];
    expect(
      ranges.map((range) => [
        range.textContent,
        [...range.querySelectorAll("time")].map((time) => [
          time.textContent,
          time.getAttribute("datetime"),
        ]),
        range.getAttribute("title"),
      ]),
    ).toEqual([
      [
        "2026-11-27 18:00 – 19:00 UTC",
        [
          ["18:00", "2026-11-27T18:00:00.000Z"],
          ["19:00", "2026-11-27T19:00:00.000Z"],
        ],
        "2026-11-27 18:00:00 UTC – 2026-11-27 19:00:00 UTC",
      ],
      [
        "2026-11-14 18:00 – 2026-11-15 00:00 UTC",
        [
          ["2026-11-14 18:00", "2026-11-14T18:00:00.000Z"],
          ["2026-11-15 00:00", "2026-11-15T00:00:00.000Z"],
        ],
        "2026-11-14 18:00:00 UTC – 2026-11-15 00:00:00 UTC",
      ],
      [
        "2026-11-24 – 2026-11-30",
        [
          ["2026-11-24", "2026-11-24T00:00:00.000Z"],
          ["2026-11-30", "2026-11-30T23:59:59.999Z"],
        ],
        "2026-11-24 00:00:00 UTC – 2026-12-01 00:00:00 UTC",
      ],
      [
        "2026-11-24",
        [["2026-11-24", "2026-11-24T00:00:00.000Z"]],
        "2026-11-24 00:00:00 UTC – 2026-11-25 00:00:00 UTC",
      ],
    ]);
  });

  it("names no zone in a range whose zone the app named", () => {
    const root = document.createElement("div");
    root.innerHTML = renderToString(
      <TimestampProvider locale="ja" timeZone="Asia/Tokyo">
        <TimestampRange
          start="2026-11-27T18:00:00Z"
          end="2026-11-27T19:00:00Z"
        />
      </TimestampProvider>,
    );
    const range = root.querySelector("[data-slot=timestamp-range]");
    expect(range?.textContent).toBe("2026-11-28 03:00 – 04:00");
    expect(range?.getAttribute("title")).toBe(
      "2026-11-28 03:00:00 UTC+9 – 2026-11-28 04:00:00 UTC+9",
    );
  });
});

describe("a locale the app names, hydrated in a browser whose locale data is not the server's", () => {
  // As "the spaces ICU writes" below: a module of its own and the real clock.
  let fresh: typeof import("../src/components/timestamp.tsx");

  beforeEach(async () => {
    vi.useRealTimers();
    vi.resetModules();
    fresh = await import("../src/components/timestamp.tsx");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  type Parts = Intl.DateTimeRangeFormatPart[];
  const literal = (part: Parts[number], pattern: RegExp, value: string) =>
    part.type === "literal" && pattern.test(part.value)
      ? { ...part, value }
      : part;
  /** What a browser measured on UI-514 writes in a range where Node 22 writes otherwise. */
  const DRIFT: Record<string, (parts: Parts) => Parts> = {
    // Chromium and Firefox space the dash between two days: "14 – 15 Nov 2026".
    "en-GB": (parts) =>
      parts.some((part) => part.type === "hour")
        ? parts
        : parts.map((part) => literal(part, /^–$/, " – ")),
    // Chromium writes the dash between two instants unspaced: "18:00–15 nov.".
    sv: (parts) => parts.map((part) => literal(part, /^\s–\s$/, "–")),
    // Firefox writes a dated range with 年月日: "2026年11月14日 18:00 – 2026年11月15日 00:00".
    "zh-CN": (parts) =>
      parts.map((part, index) => {
        const before = parts[index - 1]?.type;
        if (part.type === "day" && parts.some((each) => each.type === "year")) {
          return { ...part, value: `${part.value}日` };
        }
        if (before === "year") return literal(part, /^\/$/, "年");
        if (before === "month") return literal(part, /^\/$/, "月");
        return part;
      }),
  };

  /**
   * Has Intl write as those browsers do, and as Chromium writes `is`, whose data it does not
   * carry: in English.
   */
  function browserWrites() {
    const proto = Intl.DateTimeFormat.prototype;
    const RealFormat = Intl.DateTimeFormat;
    const toParts = proto.formatRangeToParts;
    const instantParts = proto.formatToParts;
    const formatGetter = Object.getOwnPropertyDescriptor(proto, "format")?.get;
    if (formatGetter === undefined) throw new Error("no format getter");
    const english = new WeakMap<Intl.DateTimeFormat, Intl.DateTimeFormat>();
    const writer = (format: Intl.DateTimeFormat) => {
      // The hour's cycle is the locale's, which English has its own of.
      const {
        locale,
        calendar,
        numberingSystem,
        hour12,
        hourCycle,
        ...options
      } = format.resolvedOptions();
      if (locale !== "is") return format;
      let twin = english.get(format);
      if (twin === undefined) {
        twin = new RealFormat("en", options as Intl.DateTimeFormatOptions);
        english.set(format, twin);
      }
      return twin;
    };
    vi.spyOn(proto, "formatToParts").mockImplementation(function (
      this: Intl.DateTimeFormat,
      time,
    ) {
      return instantParts.call(writer(this), time);
    });
    const parts = (format: Intl.DateTimeFormat, start: number, end: number) => {
      const written = toParts.call(writer(format), start, end);
      const drift = DRIFT[format.resolvedOptions().locale];
      return drift === undefined ? written : drift(written);
    };
    vi.spyOn(proto, "formatRangeToParts").mockImplementation(function (
      this: Intl.DateTimeFormat,
      start,
      end,
    ) {
      return parts(this, Number(start), Number(end));
    });
    vi.spyOn(proto, "formatRange").mockImplementation(function (
      this: Intl.DateTimeFormat,
      start,
      end,
    ) {
      return parts(this, Number(start), Number(end))
        .map((part) => part.value)
        .join("");
    });
    vi.spyOn(proto as { format: object }, "format", "get").mockImplementation(
      function (this: Intl.DateTimeFormat) {
        return formatGetter.call(writer(this));
      },
    );
  }

  const NOW_ISO = "2026-11-27T19:30:00Z";
  const instant = "2026-11-27T06:05:00Z";
  const ranges = [
    ["2026-11-14T00:00:00Z", "2026-11-16T00:00:00Z", "date"],
    ["2026-11-27T18:00:00Z", "2026-11-27T19:00:00Z", "datetime"],
    ["2026-11-14T18:00:00Z", "2026-11-15T00:00:00Z", "datetime"],
  ] as const;

  for (const locale of ["en-GB", "sv", "zh-CN", "is"]) {
    it(`hydrates ${locale} as the server wrote it, then writes the reader's`, async () => {
      const tree = (
        <fresh.TimestampProvider locale={locale} now={NOW_ISO}>
          <fresh.Timestamp value={instant} />
          <fresh.Timestamp value={instant} format="date" />
          {ranges.map(([start, end, kind]) => (
            <fresh.TimestampRange
              key={start + end}
              start={start}
              end={end}
              format={kind}
            />
          ))}
        </fresh.TimestampProvider>
      );
      const html = renderToString(tree);
      browserWrites();
      // The browser's first frame is the server's text, with nothing for hydration to hold back.
      expect(renderToString(tree)).toBe(html);
      const root = document.createElement("div");
      root.innerHTML = html;
      document.body.append(root);
      const recoverable = vi.fn();
      await act(async () => {
        hydrateRoot(root, tree, { onRecoverableError: recoverable });
      });
      expect(recoverable).not.toHaveBeenCalled();
      const reader = { locale, now: NOW_ISO };
      expect(
        [...root.querySelectorAll("[data-slot]")].map(
          (each) => each.textContent,
        ),
      ).toEqual([
        fresh.formatTimestamp(instant, "datetime", reader),
        fresh.formatTimestamp(instant, "date", reader),
        ...ranges.map(([start, end, kind]) =>
          fresh.formatTimestampRange(start, end, kind, reader),
        ),
      ]);
      root.remove();
    });
  }

  it("writes what those browsers write once hydrated", () => {
    browserWrites();
    const reader = (locale: string) => ({
      locale,
      timeZone: "UTC",
      now: NOW_ISO,
    });
    const [days, hour, pastMidnight] = ranges;
    expect(fresh.formatTimestampRange(...days, reader("en-GB"))).toBe(
      "14 – 15 Nov",
    );
    expect(
      fresh.formatTimestampRange(
        "2025-11-14T18:00:00Z",
        "2025-11-15T00:00:00Z",
        "datetime",
        reader("sv"),
      ),
    ).toBe("14 nov. 2025 18:00–15 nov. 2025 00:00");
    expect(
      fresh.formatTimestampRange(
        "2025-11-27T18:00:00Z",
        "2025-11-27T19:00:00Z",
        "datetime",
        reader("zh-CN"),
      ),
    ).toBe("2025年11月27日 18:00–19:00");
    expect(fresh.formatTimestampRange(...hour, reader("is"))).toBe(
      "Nov 27, 6:00 – 7:00 PM",
    );
    expect(fresh.formatTimestampRange(...pastMidnight, reader("sv"))).toBe(
      "14 nov. 18:00–15 nov. 00:00",
    );
  });
});

describe("useTimestampOptions", () => {
  // A module of its own and a clock whose Intl is real: faked, Intl formats an instant of 0 as
  // the fake clock's now, so the year of a now of 0 would be this year's. A formatter the module
  // cached under the faked Intl keeps doing so.
  let fresh: typeof import("../src/components/timestamp.tsx");

  beforeEach(async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.resetModules();
    fresh = await import("../src/components/timestamp.tsx");
  });

  /** Writes what the hook gives, and a date with it, beside the `Timestamp` of that date. */
  function Options({ value }: { value: string }) {
    const options = fresh.useTimestampOptions();
    return (
      <>
        <output data-testid="options">{JSON.stringify(options)}</output>
        <span data-testid="string">
          {fresh.formatTimestamp(value, "date", options)}
        </span>
        <fresh.Timestamp value={value} format="date" data-testid="timestamp" />
      </>
    );
  }

  const read = (root: ParentNode) => {
    const text = (id: string) =>
      root.querySelector(`[data-testid=${id}]`)?.textContent ?? "";
    return {
      options: JSON.parse(text("options")),
      string: text("string"),
      timestamp: text("timestamp"),
    };
  };

  async function serveThenHydrate(tree: ReactNode) {
    const root = document.createElement("div");
    root.innerHTML = renderToString(tree);
    document.body.append(root);
    const server = read(root);
    const recoverable = vi.fn();
    await act(async () => {
      hydrateRoot(root, tree, { onRecoverableError: recoverable });
    });
    const hydrated = read(root);
    root.remove();
    return { server, hydrated, recoverable };
  }

  it("asks for digits in English and UTC at a now of 0 on the server, then the reader's once hydrated", async () => {
    const { server, hydrated, recoverable } = await serveThenHydrate(
      <Options value={at(-2 * HOUR)} />,
    );
    expect(server.options).toEqual({
      locale: "en",
      timeZone: "UTC",
      now: 0,
      digits: true,
    });
    const reader = new Intl.DateTimeFormat().resolvedOptions();
    expect(hydrated.options).toEqual({
      locale: reader.locale,
      timeZone: reader.timeZone,
      now: NOW,
      digits: false,
    });
    expect(recoverable).not.toHaveBeenCalled();
  });

  it("writes a date as the Timestamp beside it does, in digits on the server", async () => {
    const { server, hydrated, recoverable } = await serveThenHydrate(
      <fresh.TimestampProvider locale="en-US" timeZone="UTC">
        <Options value={at(-2 * HOUR)} />
      </fresh.TimestampProvider>,
    );
    expect(server.string).toBe("2026-11-27");
    expect(server.timestamp).toBe(server.string);
    expect(hydrated.string).toBe("Nov 27");
    expect(hydrated.timestamp).toBe(hydrated.string);
    expect(recoverable).not.toHaveBeenCalled();
  });

  it("takes a provider's zone everywhere, its locale and now once hydrated", async () => {
    const { server, hydrated } = await serveThenHydrate(
      <fresh.TimestampProvider
        locale="de-DE"
        timeZone="Asia/Tokyo"
        now="2026-06-01T00:00:00Z"
      >
        <Options value="2026-11-27T19:30:00Z" />
      </fresh.TimestampProvider>,
    );
    // A language a server and a browser may write apart waits for the browser.
    expect(server.options).toEqual({
      locale: "en",
      timeZone: "Asia/Tokyo",
      now: 0,
      digits: true,
    });
    expect(hydrated.options).toEqual({
      locale: "de-DE",
      timeZone: "Asia/Tokyo",
      now: Date.parse("2026-06-01T00:00:00Z"),
      digits: false,
    });
    // Already the 28th in Tokyo.
    expect(server.string).toBe("2026-11-28");
    expect(hydrated.string).toBe("28. Nov.");
  });
});

describe("formatTimestamp and formatTimestampRange in digits", () => {
  it("write a Timestamp's text before hydration, in any language", () => {
    for (const locale of ["en-US", "sv", "zh-CN", "is"]) {
      expect(
        formatTimestamp(at(-2 * HOUR), "datetime", { locale, digits: true }),
      ).toBe("2026-11-27 17:30 UTC");
    }
    const tokyo = { timeZone: "Asia/Tokyo", digits: true };
    expect(formatTimestamp(at(0), "date", tokyo)).toBe("2026-11-28");
    expect(formatTimestamp(at(0), "time", tokyo)).toBe("04:30");
    expect(formatTimestamp(at(-4 * MINUTE), "relative", tokyo)).toBe(
      "2026-11-28 04:26",
    );
  });

  it("write a range's shared date once", () => {
    const utc = { timeZone: "UTC", digits: true };
    expect(formatTimestampRange(at(-HOUR), at(0), "datetime", utc)).toBe(
      "2026-11-27 18:30 – 19:30",
    );
    expect(
      formatTimestampRange(
        "2026-11-24T00:00:00Z",
        "2026-12-01T00:00:00Z",
        "date",
        utc,
      ),
    ).toBe("2026-11-24 – 2026-11-30");
    expect(
      formatTimestampRange(
        "2026-11-24T00:00:00Z",
        "2026-11-25T00:00:00Z",
        "date",
        utc,
      ),
    ).toBe("2026-11-24");
  });
});

describe("the spaces ICU writes", () => {
  // A module of its own, so no formatter it builds comes from another test, and the real clock:
  // fake timers hand out formatters whose methods are bound as each is built, past a stub's reach.
  let fresh: typeof import("../src/components/timestamp.tsx");

  beforeEach(async () => {
    vi.useRealTimers();
    vi.resetModules();
    fresh = await import("../src/components/timestamp.tsx");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Has every formatter write "Nov 27, 6:00 – 7:00 PM", whatever it is asked: with ICU's thin
   * spaces around the dash and its narrow no-break space before the day period, as Node writes
   * a range, or with the plain spaces every browser writes.
   */
  function intlWrites(spaces: "icu" | "browser") {
    const thin = spaces === "icu" ? "\u2009" : " ";
    const narrow = spaces === "icu" ? "\u202f" : " ";
    const parts: Intl.DateTimeRangeFormatPart[] = [
      { type: "month", value: "Nov", source: "shared" },
      { type: "literal", value: " ", source: "shared" },
      { type: "day", value: "27", source: "shared" },
      { type: "literal", value: ", ", source: "shared" },
      { type: "hour", value: "6", source: "startRange" },
      { type: "literal", value: ":", source: "startRange" },
      { type: "minute", value: "00", source: "startRange" },
      { type: "literal", value: `${thin}–${thin}`, source: "shared" },
      { type: "hour", value: "7", source: "endRange" },
      { type: "literal", value: ":", source: "endRange" },
      { type: "minute", value: "00", source: "endRange" },
      { type: "literal", value: narrow, source: "shared" },
      { type: "dayPeriod", value: "PM", source: "shared" },
    ];
    const proto = Intl.DateTimeFormat.prototype;
    vi.spyOn(proto, "formatRangeToParts").mockReturnValue(parts);
    vi.spyOn(proto, "formatRange").mockReturnValue(
      parts.map((part) => part.value).join(""),
    );
    // `format` is a getter that hands out a bound function, which the lib's types call a method.
    vi.spyOn(proto as { format: object }, "format", "get").mockReturnValue(
      () => `Nov 27, 6:00${narrow}PM`,
    );
  }

  const hour = ["2026-11-27T18:00:00Z", "2026-11-27T19:00:00Z"] as const;

  it("writes a plain space where ICU writes a thin or a narrow no-break one", () => {
    intlWrites("icu");
    expect(fresh.formatTimestampRange(...hour, "datetime", US)).toBe(
      "Nov 27, 6:00 – 7:00 PM",
    );
    expect(fresh.formatTimestamp(hour[0], "datetime", US)).toBe(
      "Nov 27, 6:00 PM",
    );
    render(
      <>
        <fresh.TimestampRange start={hour[0]} end={hour[1]} />
        <fresh.Timestamp value={hour[0]} />
      </>,
    );
    const range = document.querySelector("[data-slot=timestamp-range]");
    expect(range?.textContent).toBe("Nov 27, 6:00 – 7:00 PM");
    expect(range?.getAttribute("title")).toBe("Nov 27, 6:00 – 7:00 PM");
    const time = document.querySelector("[data-slot=timestamp]");
    expect(time?.textContent).toBe("Nov 27, 6:00 PM");
    expect(time?.getAttribute("title")).toBe("Nov 27, 6:00 PM");
  });

  it("keeps a locale's own no-break space, which every engine writes alike", () => {
    // Two days in Slovak as Node writes them; Chromium writes the same but for the dash's spaces.
    vi.spyOn(Intl.DateTimeFormat.prototype, "formatRange").mockReturnValue(
      "14.\u00a011.\u2009–\u200915. 11.",
    );
    expect(
      fresh.formatTimestampRange(
        "2026-11-14T00:00:00Z",
        "2026-11-16T00:00:00Z",
        "date",
        { locale: "sk", timeZone: "UTC" },
      ),
    ).toBe("14.\u00a011. – 15. 11.");
  });

  it("hydrates a range in a browser that spaces it otherwise than Node", async () => {
    const tree = <fresh.TimestampRange start={hour[0]} end={hour[1]} />;
    intlWrites("icu");
    const html = renderToString(tree);
    vi.restoreAllMocks();
    intlWrites("browser");
    const root = document.createElement("div");
    root.innerHTML = html;
    document.body.append(root);
    const recoverable = vi.fn();
    await act(async () => {
      hydrateRoot(root, tree, { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(root.textContent).toBe("Nov 27, 6:00 – 7:00 PM");
    root.remove();
  });
});
