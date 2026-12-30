import {
  formatTimestamp,
  formatTimestampRange,
  type ResolvedTimestampOptions,
} from "@orz/ui/components/timestamp";
import { DAY, HOUR } from "./time-ticks.ts";

/**
 * Writes a value; on an axis, `axis` asks for the compact form past ten thousand (12K), and
 * `exact` for every digit of it (12.25K): off 0, two gridlines may stand closer than a rounded
 * label tells apart.
 */
export type ValueWriter = (value: number, axis?: boolean | "exact") => string;

const numbers = new Map<string, Intl.NumberFormat>();
function numberFormat(locale: string, compact: boolean, exact: boolean) {
  const key = `${locale}|${compact}|${exact}`;
  let format = numbers.get(key);
  if (format === undefined) {
    format = new Intl.NumberFormat(locale, {
      ...(compact && { notation: "compact", maximumFractionDigits: 1 }),
      // A gridline is a multiple of its step, rounded to as many.
      ...(exact && {
        maximumFractionDigits: undefined,
        maximumSignificantDigits: 12,
      }),
    });
    numbers.set(key, format);
  }
  return format;
}

/** A value as the reader's language writes a number, compact on an axis past ten thousand. */
export function defaultValueWriter(locale: string): ValueWriter {
  return (value, axis = false) =>
    numberFormat(
      locale,
      axis !== false && Math.abs(value) >= 10_000,
      axis === "exact",
    ).format(value);
}

/**
 * Whether a chart's times are days, written as dates, or times of day: buckets of a day or
 * longer and samples over more than two days are days. A day is 23 hours where the clocks go
 * forward.
 */
export function timeKind(
  starts: readonly number[],
  end: number | undefined,
): "date" | "time" {
  const first = starts[0];
  const last = starts[starts.length - 1];
  if (first === undefined || last === undefined) return "date";
  if (end !== undefined) return end - first >= DAY - HOUR ? "date" : "time";
  return last - first > 2 * DAY ? "date" : "time";
}

/** A row's time in full: a bucket's span, the days it covers or its times; a sample's instant. */
export function rowTime(
  start: number,
  end: number | undefined,
  kind: "date" | "time",
  options: ResolvedTimestampOptions,
): string {
  if (end === undefined) return formatTimestamp(start, "datetime", options);
  return formatTimestampRange(
    start,
    end,
    kind === "date" ? "date" : "datetime",
    options,
  );
}

/** A tick's label: a date on an axis of days, else a time, or the date at a midnight. */
export function tickTime(
  time: number,
  kind: "date" | "time",
  dayStart: boolean,
  options: ResolvedTimestampOptions,
): string {
  return formatTimestamp(
    time,
    kind === "date" || dayStart ? "date" : "time",
    options,
  );
}

export interface ValueLabels {
  /** A bucket still counting. */
  partial: (value: string) => string;
  /** A value not known. */
  missing: string;
}

export const VALUE_LABELS: ValueLabels = {
  partial: (value) => `${value} so far`,
  missing: "No data",
};

/** What a screen reader hears of a stretch of time selected. */
export interface SelectionLabels {
  selected: (span: string) => string;
  cleared: string;
}

export const SELECTION_LABELS: SelectionLabels = {
  selected: (span) => `Selected ${span}`,
  cleared: "Selection cleared",
};

/** A value as the readout, the table and the live region write it. */
export function valueText(
  value: number | null,
  partial: boolean,
  write: (value: number) => string,
  labels: ValueLabels,
): string {
  if (value === null) return labels.missing;
  const text = write(value);
  return partial ? labels.partial(text) : text;
}
