"use client";

import "#base/timestamp.css";
import "#look/timestamp.css";
import { clsx } from "clsx";
import * as React from "react";
import { partClass, slotOf } from "../names/index.ts";

/**
 * How a `Timestamp` writes its instant. `datetime`: the date and the time to the minute.
 * `date`: the date alone. Both leave the year out within the reader's current year.
 * `time`: the time alone, for where the day is written beside it.
 * `relative`: how long ago or how far ahead ("4m ago", "in 2h"), and the date past a week.
 */
export type TimestampFormat = "datetime" | "date" | "time" | "relative";

/**
 * How a `TimestampRange` writes its span. `datetime`: from one date and time to another.
 * `date`: the days it covers. What both ends share is written once ("Nov 27, 6:00 – 7:00 PM",
 * "Nov 24 – 30"), and the year is left out when both ends are in the reader's current year.
 */
export type TimestampRangeFormat = "datetime" | "date";

/** An instant: a `Date`, milliseconds since the epoch, or an ISO 8601 string with its offset. */
export type TimestampValue = Date | number | string;

export interface TimestampOptions {
  /** A BCP 47 tag. Default: the reader's. */
  locale?: string;
  /** An IANA zone. Default: the reader's. */
  timeZone?: string;
  /** What "now" is, for the year left out and for a relative time. Default: the clock's. */
  now?: TimestampValue;
  /**
   * Written in digits alone, as a `Timestamp` is before hydration: `2026-11-27 18:00`, the
   * date `2026-11-27`, the same in every engine and locale, UTC named where no zone is given.
   * A relative time is its date and time. `useTimestampOptions()` asks for it until hydrated.
   */
  digits?: boolean;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Past this age, either way, a relative time is written as its date. */
const RELATIVE_DAYS = 7;
/** The longest a relative time waits to look again; `setTimeout` cannot count further. */
const LONGEST_WAIT = DAY;

const UNITS = [
  { unit: "day", ms: DAY },
  { unit: "hour", ms: HOUR },
  { unit: "minute", ms: MINUTE },
] as const;

// One formatter per locale, zone and shape: building one costs far more than a call, and a
// timeline draws hundreds of timestamps.
const formatters = new Map<string, Intl.DateTimeFormat>();
const relatives = new Map<string, Intl.RelativeTimeFormat>();

function dateFormat(
  locale: string | undefined,
  timeZone: string | undefined,
  shape: Shape,
): Intl.DateTimeFormat {
  const key = `${locale ?? ""}|${timeZone ?? ""}|${shape}`;
  let format = formatters.get(key);
  if (format === undefined) {
    const options: Intl.DateTimeFormatOptions = SHAPES[shape];
    format = new Intl.DateTimeFormat(locale, {
      ...options,
      ...(options.hour !== undefined && { hour: hourWidth(locale) }),
      timeZone,
    });
    formatters.set(key, format);
  }
  return format;
}

/**
 * The hour as the locale writes a short time: "6:05 AM" in en-US, "06:05" in en-GB. Asked for
 * a numeric hour, Intl writes "6:05" in en-GB, where its ranges and the title write "06:05".
 */
function hourWidth(locale: string | undefined): "numeric" | "2-digit" {
  const hour = dateFormat(locale, "UTC", "short")
    .formatToParts(Date.UTC(2000, 0, 1, 6, 5))
    .find((part) => part.type === "hour");
  return hour?.value.length === 2 ? "2-digit" : "numeric";
}

function relativeFormat(
  locale: string | undefined,
  numeric: "always" | "auto",
): Intl.RelativeTimeFormat {
  const key = `${locale ?? ""}|${numeric}`;
  let format = relatives.get(key);
  if (format === undefined) {
    format = new Intl.RelativeTimeFormat(locale, { style: "narrow", numeric });
    relatives.set(key, format);
  }
  return format;
}

const SHAPES = {
  datetime: {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  },
  datetimeYear: {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  },
  date: { month: "short", day: "numeric" },
  dateYear: { year: "numeric", month: "short", day: "numeric" },
  time: { hour: "numeric", minute: "2-digit" },
  full: { dateStyle: "medium", timeStyle: "long" },
  short: { timeStyle: "short" },
  // Digits whatever the locale, to compare two years.
  year: { year: "numeric" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

type Shape = keyof typeof SHAPES;

// ICU spaces a range's dash with thin spaces and a day period with a narrow no-break space. Every
// browser writes a plain space for both, while Node does so in `format` alone: a range an app
// wrote on the server with `formatTimestampRange` hydrated to other text. A locale's own no-break
// space stays, as every engine writes it alike.
const ICU_SPACES = /[\u2009\u202f]/g;

function spaced(text: string): string {
  return text.replace(ICU_SPACES, " ");
}

function format(
  shape: Shape,
  time: number,
  locale: string | undefined,
  timeZone: string | undefined,
): string {
  return spaced(
    dateFormat(shape === "year" ? "en" : locale, timeZone, shape).format(time),
  );
}

function formatRange(
  shape: Shape,
  start: number,
  end: number,
  { locale, timeZone }: TimestampOptions,
): string {
  return spaced(dateFormat(locale, timeZone, shape).formatRange(start, end));
}

function sameYear(
  times: number[],
  { locale, timeZone, now }: TimestampOptions,
): boolean {
  if (now === undefined) return false;
  const year = format("year", toTime(now), locale, timeZone);
  return times.every((time) => format("year", time, locale, timeZone) === year);
}

function toTime(value: TimestampValue): number {
  return value instanceof Date
    ? value.getTime()
    : typeof value === "number"
      ? value
      : Date.parse(value);
}

function absolute(
  kind: "datetime" | "date",
  time: number,
  options: TimestampOptions,
): string {
  return format(
    sameYear([time], options) ? kind : `${kind}Year`,
    time,
    options.locale,
    options.timeZone,
  );
}

/** The text a `Timestamp` shows, for a place that takes a string. */
export function formatTimestamp(
  value: TimestampValue,
  kind: TimestampFormat = "datetime",
  options: TimestampOptions = {},
): string {
  const time = toTime(value);
  if (Number.isNaN(time)) return String(value);
  if (options.digits) {
    return plainText(kind === "relative" ? "datetime" : kind, time, options);
  }
  if (kind === "time") {
    return format("time", time, options.locale, options.timeZone);
  }
  const now = toTime(options.now ?? Date.now());
  if (kind !== "relative") {
    return absolute(kind, time, { ...options, now });
  }
  const age = now - time;
  const span = Math.abs(age);
  if (span >= RELATIVE_DAYS * DAY) {
    return absolute("date", time, { ...options, now });
  }
  if (span < MINUTE)
    return relativeFormat(options.locale, "auto").format(0, "second");
  // Never "yesterday": a day here is 24 hours, which a calendar's yesterday need not be.
  const { unit, ms } = UNITS.find((each) => span >= each.ms) ?? UNITS[2];
  const count = Math.trunc(span / ms);
  return relativeFormat(options.locale, "always").format(
    age >= 0 ? -count : count,
    unit,
  );
}

/**
 * The instant a range's text ends on. `end` lies outside the span, so a span of days ends on
 * the day of the instant before it: midnight closes the day before.
 */
function lastOf(kind: TimestampRangeFormat, start: number, end: number) {
  if (kind !== "date") return end;
  return end - 1 < start ? start : end - 1;
}

function rangeShape(
  kind: TimestampRangeFormat,
  start: number,
  last: number,
  options: TimestampOptions,
): Shape {
  return sameYear([start, last], options) ? kind : `${kind}Year`;
}

/** The text a `TimestampRange` shows, for a place that takes a string. */
export function formatTimestampRange(
  start: TimestampValue,
  end: TimestampValue,
  kind: TimestampRangeFormat = "datetime",
  options: TimestampOptions = {},
): string {
  const from = toTime(start);
  const last = lastOf(kind, from, toTime(end));
  if (Number.isNaN(from) || Number.isNaN(last)) {
    return [Number.isNaN(from) ? start : from, Number.isNaN(last) ? end : last]
      .map((value) => formatTimestamp(value, kind, options))
      .join(" – ");
  }
  if (options.digits) {
    return plainRuns(kind, from, last, options)
      .map((run) => run.text)
      .join("");
  }
  const now = toTime(options.now ?? Date.now());
  const shape = rangeShape(kind, from, last, { ...options, now });
  return formatRange(shape, from, last, options);
}

/** The instant in full, to the second and with its zone, as a timestamp's `title`. */
function fullTimestamp(time: number, options: TimestampOptions): string {
  return format("full", time, options.locale, options.timeZone);
}

// Before hydration a timestamp is written in digits alone, as `2026-11-27 18:00 UTC`: the
// server's locale data and the browser's write many locales differently, English too in browsers
// no one measured, and text that differs fails hydration. Only the zone's offset comes from Intl,
// out of its time zone data rather than its locale data.

/** An instant's wall clock in a zone, in digits: `2026-11-27`, `18:00`, `18:00:00`, `UTC+9`. */
type Plain = { date: string; minute: string; second: string; zone: string };

const zoneClocks = new Map<string, Intl.DateTimeFormat>();

/** How far the zone's wall clock runs ahead of UTC at the instant, in milliseconds. */
function zoneOffset(time: number, timeZone: string): number {
  if (timeZone === "UTC") return 0;
  let clock = zoneClocks.get(timeZone);
  if (clock === undefined) {
    // Only its digits are read, never its pattern, so any locale does.
    clock = new Intl.DateTimeFormat("en-US", {
      timeZone,
      numberingSystem: "latn",
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    zoneClocks.set(timeZone, clock);
  }
  const parts = clock.formatToParts(time);
  const field = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const wall = new Date(0);
  wall.setUTCFullYear(field("year"), field("month") - 1, field("day"));
  wall.setUTCHours(field("hour"), field("minute"), field("second"));
  return wall.getTime() - Math.floor(time / SECOND) * SECOND;
}

function plain(time: number, timeZone: string): Plain {
  const offset = zoneOffset(time, timeZone);
  const iso = new Date(time + offset).toISOString();
  const at = iso.indexOf("T");
  const minutes = Math.round(Math.abs(offset) / MINUTE);
  const sign = offset < 0 ? "-" : "+";
  const hours = Math.trunc(minutes / 60);
  const rest = minutes % 60;
  const past = rest === 0 ? "" : `:${String(rest).padStart(2, "0")}`;
  return {
    date: iso.slice(0, at),
    minute: iso.slice(at + 1, at + 6),
    second: iso.slice(at + 1, at + 9),
    zone: minutes === 0 ? "UTC" : `UTC${sign}${hours}${past}`,
  };
}

/** UTC is named where the app named no zone, as the reader may well be in another. */
function plainZone(context: TimestampOptions): string {
  return context.timeZone === undefined ? " UTC" : "";
}

function plainText(
  kind: TimestampFormat,
  time: number,
  context: TimestampOptions,
): string {
  const { date, minute } = plain(time, context.timeZone ?? "UTC");
  if (kind === "date") return date;
  if (kind === "time") return `${minute}${plainZone(context)}`;
  return `${date} ${minute}${plainZone(context)}`;
}

function plainFull(time: number, context: TimestampOptions): string {
  const { date, second, zone } = plain(time, context.timeZone ?? "UTC");
  return `${date} ${second} ${zone}`;
}

/** As `rangeRuns` splits Intl's: a date both ends share is written once, as is the zone. */
function plainRuns(
  kind: TimestampRangeFormat,
  from: number,
  last: number,
  context: TimestampOptions,
): RangeRun[] {
  const start = plain(from, context.timeZone ?? "UTC");
  const end = plain(last, context.timeZone ?? "UTC");
  const dash: RangeRun = { source: "shared", text: " – " };
  if (kind === "date") {
    if (start.date === end.date) {
      return [{ source: "startRange", text: start.date }];
    }
    return [
      { source: "startRange", text: start.date },
      dash,
      { source: "endRange", text: end.date },
    ];
  }
  const zone = plainZone(context);
  if (start.date === end.date && start.minute === end.minute) {
    return [
      { source: "startRange", text: `${start.date} ${start.minute}${zone}` },
    ];
  }
  const runs: RangeRun[] =
    start.date === end.date
      ? [
          { source: "shared", text: `${start.date} ` },
          { source: "startRange", text: start.minute },
          dash,
          { source: "endRange", text: end.minute },
        ]
      : [
          { source: "startRange", text: `${start.date} ${start.minute}` },
          dash,
          { source: "endRange", text: `${end.date} ${end.minute}` },
        ];
  return zone === "" ? runs : [...runs, { source: "shared", text: zone }];
}

function plainRangeTitle(
  from: number,
  to: number,
  context: TimestampOptions,
): string {
  const start = plainFull(from, context);
  const end = plainFull(to, context);
  return start === end ? start : `${start} – ${end}`;
}

/** How long until a relative time's text changes, or null once it is a date for good. */
function untilChange(time: number, now: number): number | null {
  const age = now - time;
  const span = Math.abs(age);
  const cutoff = RELATIVE_DAYS * DAY;
  if (age >= 0) {
    if (span >= cutoff) return null;
    const { ms } = UNITS.find((each) => span >= each.ms) ?? UNITS[2];
    const next = span < MINUTE ? MINUTE : (Math.trunc(span / ms) + 1) * ms;
    return Math.min(next - span, LONGEST_WAIT);
  }
  // Ahead of now, the text changes as the span shrinks past a whole unit.
  if (span >= cutoff) return Math.min(span - cutoff + 1, LONGEST_WAIT);
  const { ms } = UNITS.find((each) => span >= each.ms) ?? UNITS[2];
  const whole = Math.trunc(span / ms) * ms;
  return Math.min(span - whole + 1, LONGEST_WAIT);
}

const TimestampContext = React.createContext<TimestampOptions>({});

/**
 * Sets the locale, the zone or "now" for the timestamps and ranges inside: an app's own
 * setting for either of the first two, and a fixed "now" for a test or a screenshot, which stops
 * relative times from ticking.
 */
function TimestampProvider({
  locale,
  timeZone,
  now,
  children,
}: Omit<TimestampOptions, "digits"> & { children: React.ReactNode }) {
  const value = React.useMemo(
    () => ({ locale, timeZone, now }),
    [locale, timeZone, now],
  );
  return <TimestampContext value={value}>{children}</TimestampContext>;
}

const subscribeNothing = () => () => {};

/** False on the server and through hydration, which cannot know the reader's clock. */
function useHydrated(): boolean {
  return React.useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

/** The options a `Timestamp` writes with in one render, every one of them settled. */
export interface ResolvedTimestampOptions {
  /** A BCP 47 tag. */
  locale: string;
  /** An IANA zone. */
  timeZone: string;
  /** Milliseconds since the epoch. */
  now: number;
  /** Before hydration: dates and times in digits alone, as a `Timestamp` writes them then. */
  digits: boolean;
}

/**
 * The options a `Timestamp` rendered here writes with, for a place that takes a string:
 * `formatTimestamp`, `formatTimestampRange`, or an `Intl` format of its own. Passed to them, the
 * text is written as the `Timestamp` beside it, on the server and once hydrated alike.
 *
 * On the server and through hydration: `digits`, so a date or a time is written in digits alone
 * as a `Timestamp` is there (`2026-11-27`), the `TimestampProvider`'s zone else `UTC`, `en` for
 * what is not a date (a number, a month's name), whose words a server and a browser may write
 * apart in another language, and a now of 0, which no clock changes. Once hydrated: the
 * provider's, else the reader's locale and zone, and the clock's now.
 */
function useTimestampOptions(): ResolvedTimestampOptions {
  const context = React.useContext(TimestampContext);
  const hydrated = useHydrated();
  if (!hydrated) {
    return {
      locale: "en",
      timeZone: context.timeZone ?? "UTC",
      now: 0,
      digits: true,
    };
  }
  let { locale, timeZone } = context;
  if (locale === undefined || timeZone === undefined) {
    const reader = new Intl.DateTimeFormat().resolvedOptions();
    locale ??= reader.locale;
    timeZone ??= reader.timeZone;
  }
  return {
    locale,
    timeZone,
    now: context.now === undefined ? Date.now() : toTime(context.now),
    digits: false,
  };
}

// One listener for every live timestamp: a timer stopped while the machine slept fires late, so
// coming back to the page looks again.
const onShow = new Set<() => void>();
function listenForShow(callback: () => void): () => void {
  if (onShow.size === 0) {
    document.addEventListener("visibilitychange", showAll);
  }
  onShow.add(callback);
  return () => {
    onShow.delete(callback);
    if (onShow.size === 0) {
      document.removeEventListener("visibilitychange", showAll);
    }
  };
}
function showAll() {
  if (document.visibilityState !== "visible") return;
  for (const callback of onShow) callback();
}

/**
 * One instant in a `<time>`, in the reader's locale and zone: the date and the time, the date,
 * the time, or how long ago. Its `title` is the instant in full, to the second and with its
 * zone. A relative time keeps itself current while it is on screen.
 *
 * On the server and through hydration it writes the instant in digits, with its year:
 * `2026-11-27 18:00 UTC`, in UTC unless a `TimestampProvider` names the zone, and its title to
 * the second. Once hydrated it writes it in the reader's locale and zone.
 */
function Timestamp({
  value,
  format: kind = "datetime",
  className,
  ...props
}: Omit<React.ComponentProps<"time">, "dateTime" | "children"> & {
  value: TimestampValue;
  /** Default `datetime`. */
  format?: TimestampFormat;
}) {
  const context = React.useContext(TimestampContext);
  const hydrated = useHydrated();
  const [, tick] = React.useReducer((count: number) => count + 1, 0);
  const time = toTime(value);
  const live =
    hydrated &&
    kind === "relative" &&
    context.now === undefined &&
    !Number.isNaN(time);
  React.useEffect(() => {
    if (!live) return;
    const wait = untilChange(time, Date.now());
    if (wait === null) return;
    const timer = setTimeout(tick, wait);
    return () => clearTimeout(timer);
  });
  React.useEffect(() => (live ? listenForShow(tick) : undefined), [live]);
  if (Number.isNaN(time)) {
    return (
      <time
        dir="auto"
        data-slot={slotOf("timestamp")}
        {...props}
        className={clsx(partClass("timestamp"), className)}
      >
        {String(value)}
      </time>
    );
  }
  let text: string;
  let title: string;
  if (hydrated) {
    const options = { ...context, now: context.now ?? Date.now() };
    text = formatTimestamp(time, kind, options);
    title = fullTimestamp(time, options);
  } else {
    text = plainText(kind, time, context);
    title = plainFull(time, context);
  }
  return (
    <time
      dir="auto"
      data-slot={slotOf("timestamp")}
      {...props}
      className={clsx(partClass("timestamp"), className)}
      dateTime={new Date(time).toISOString()}
      title={title}
      // Should the browser's zone data put a named zone's clock elsewhere than the server's,
      // as after the zone changes its rules, the server's text stays until the reader's
      // replaces it, rather than failing hydration.
      suppressHydrationWarning
    >
      {text}
    </time>
  );
}

type RangeRun = {
  source: Intl.DateTimeRangeFormatPart["source"];
  text: string;
};

/**
 * Splits a range's parts into runs from its start, its end, and both: what both ends write,
 * such as a shared date, is written once, outside either end's `<time>`.
 */
function rangeRuns(parts: Intl.DateTimeRangeFormatPart[]): RangeRun[] {
  const runs: RangeRun[] = [];
  for (const part of parts) {
    const run = runs.at(-1);
    const text = spaced(part.value);
    if (run?.source === part.source) run.text += text;
    else runs.push({ source: part.source, text });
  }
  // Both ends wrote the same, as one day does: one `<time>`, at the start.
  if (runs.every((run) => run.source === "shared")) {
    return [
      { source: "startRange", text: runs.map((run) => run.text).join("") },
    ];
  }
  return runs;
}

/**
 * A span from one instant to another in the reader's locale and zone, what both ends share
 * written once: "Nov 27, 6:00 – 7:00 PM", or the days it covers, "Nov 24 – 30". Each end's own
 * part is a `<time>` with its instant, as a `datetime` cannot hold a span, and the `title` is
 * both instants in full.
 *
 * On the server and through hydration it writes both ends in digits, as `Timestamp` does:
 * `2026-11-27 18:00 – 19:00 UTC`, `2026-11-24 – 2026-11-30`.
 */
function TimestampRange({
  start,
  end,
  format: kind = "datetime",
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  start: TimestampValue;
  /**
   * The instant the span ends, itself outside it: an hour from 6:00 ends at 7:00, and a week
   * of days from Monday ends at the next Monday's midnight, which `date` writes as Sunday.
   */
  end: TimestampValue;
  /** Default `datetime`. */
  format?: TimestampRangeFormat;
}) {
  const context = React.useContext(TimestampContext);
  const hydrated = useHydrated();
  const from = toTime(start);
  const to = toTime(end);
  const last = lastOf(kind, from, to);
  const classes = clsx(partClass("timestamp-range"), className);
  if (Number.isNaN(from) || Number.isNaN(last)) {
    return (
      <span
        dir="auto"
        data-slot={slotOf("timestamp-range")}
        {...props}
        className={classes}
      >
        <Timestamp value={Number.isNaN(from) ? start : from} format={kind} />
        {" – "}
        <Timestamp value={Number.isNaN(last) ? end : last} format={kind} />
      </span>
    );
  }
  let runs: RangeRun[];
  let title: string;
  if (hydrated) {
    const options = { ...context, now: context.now ?? Date.now() };
    runs = rangeRuns(
      dateFormat(
        options.locale,
        options.timeZone,
        rangeShape(kind, from, last, options),
      ).formatRangeToParts(from, last),
    );
    title = formatRange("full", from, to, options);
  } else {
    runs = plainRuns(kind, from, last, context);
    title = plainRangeTitle(from, to, context);
  }
  // As in `Timestamp`, but it holds the text alone: zone data that moved an end onto another
  // day, and so cut other runs, still fails hydration.
  return (
    <span
      dir="auto"
      data-slot={slotOf("timestamp-range")}
      {...props}
      className={classes}
      title={title}
      suppressHydrationWarning
    >
      {runs.map((run, index) =>
        run.source === "shared" ? (
          run.text
        ) : (
          <time
            // biome-ignore lint/suspicious/noArrayIndexKey: the runs are rebuilt whole on each render
            key={index}
            dateTime={new Date(
              run.source === "startRange" ? from : last,
            ).toISOString()}
            suppressHydrationWarning
          >
            {run.text}
          </time>
        ),
      )}
    </span>
  );
}

export { Timestamp, TimestampProvider, TimestampRange, useTimestampOptions };
