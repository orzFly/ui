import "#base/chart.css";
import "#look/chart.css";
import "#base/calendar-heatmap.css";
import "#look/calendar-heatmap.css";
import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import {
  formatTimestamp,
  formatTimestampRange,
  type TimestampValue,
  useTimestampOptions,
} from "@orz/ui/components/timestamp";
import { isShortcut } from "@orz/ui/lib/keyboard";
import { windowOf } from "@orz/ui/lib/other-window";
import { mergeRefs } from "@orz/ui/lib/utils";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import * as React from "react";
import {
  calendarGrid,
  labelledRows,
  monthLabels,
  weekStartOf,
} from "./lib/calendar.ts";
import { seriesColor } from "./lib/color.ts";
import { edgeOf, outline, pathOf } from "./lib/contour.ts";
import { daySpans } from "./lib/days.ts";
import {
  defaultValueWriter,
  SELECTION_LABELS,
  VALUE_LABELS,
  valueText,
} from "./lib/format.ts";
import { levelBounds, levelOf, levelRanges, shadeOf } from "./lib/levels.ts";
import {
  type SpanProps,
  selectionText,
  useLinkedReading,
  useSelection,
} from "./lib/link.ts";
import { keyTarget, useEscape, useReading } from "./lib/reading.tsx";
import {
  READOUT_EDGE,
  ReadoutBox,
  ReadoutSpan,
  roomAbove,
} from "./lib/readout.tsx";
import { HOLD_SLOP_PX, type Point, useSelecting } from "./lib/selecting.ts";
import {
  overlap,
  rowHolding,
  rowsIn,
  type Span,
  spanOf,
  wholeOf,
} from "./lib/spans.ts";
import { DataTable, LiveRegion } from "./lib/table.tsx";
import { useSteadyOptions } from "./lib/time-options.ts";
import { DAY, HOUR, type Weekday } from "./lib/time-ticks.ts";
import type { Named, RootProps, SeriesColor } from "./lib/types.ts";
import { partClass } from "./names.ts";

export type { ChartLink, SpanSelection } from "./lib/link.ts";
export type { ActiveSpan, TimeSpan } from "./lib/spans.ts";
export type { ChartColor, SeriesColor } from "./lib/types.ts";

export interface CalendarDay {
  /** The local date, `YYYY-MM-DD`, as the server counted it in its zone; never moved here. */
  date: string;
  count: number | null;
  /** The day is still counting: today. */
  partial?: boolean;
  /**
   * The day's first instant and the next day's, for what is selected on the heatmap and drawn on it,
   * both or neither. By default its midnights where the reader is; given where the server counted
   * its days in another zone. The date written stays `date`.
   */
  start?: TimestampValue;
  end?: TimestampValue;
}

export interface CalendarHeatmapLabels {
  /** A day still counting. Default `` (value) => `${value} so far` ``. */
  partial: (value: string) => string;
  /** A count not known. Default `No data`. */
  missing: string;
  /** The table's header over the dates. Default `Date`. */
  date: string;
  /** Said to a screen reader as days are selected. Default `` (span) => `Selected ${span}` ``. */
  selected: (span: string) => string;
  /** The same as they are cleared. Default `Selection cleared`. */
  cleared: string;
}

/**
 * With `onSelectedChange` a reader selects days on the heatmap, by a drag, a click, a tap or the keys,
 * and the focus lands on a slider in place of an image. A finger drawn across still scrolls the weeks.
 */
export type CalendarHeatmapProps = RootProps &
  Named &
  SpanProps & {
    /** Consecutive days, earliest first: a year, as a rule. */
    data: readonly CalendarDay[];
    /** The table's header over the counts, such as "Sign-ins". */
    label: string;
    /** Default `1`. */
    color?: SeriesColor;
    formatValue?: (value: number) => string;
    /**
     * The day a week starts on, 0 for Sunday; by default the language's (`Intl.Locale`'s
     * `getWeekInfo()` or `weekInfo`), else Monday.
     */
    weekStart?: Weekday;
    /** The day read on this heatmap is to change; with `active` given, the heatmap only asks. */
    onActiveChange?: (active: number | null) => void;
    /** The data is on its way: days are drawn faded and `aria-busy`, no days as a placeholder. */
    loading?: boolean;
    /** Centred, in a year's height, where there are no days. */
    empty?: React.ReactNode;
    labels?: Partial<CalendarHeatmapLabels>;
  };

/** A cell's side runs from this to that as the heatmap's width allows, then it scrolls. */
export const CELL_MIN_REM = 0.75;
export const CELL_MAX_REM = 1.125;
/** The weekdays' column: their short names, and the room between them and the cells. */
const LABELS_REM = 2.5;
/** What is between two cells. */
const GAP = 2;
/** How far the readout stands from the day read. */
const READOUT_GAP = 6;

// Drawn once a day, or a week: worked out once.
const CELL = partClass("calendar-heatmap-cell");
const WEEKDAY = partClass("calendar-heatmap-weekday");
const MONTH = partClass("calendar-heatmap-month");

const at = (date: string) => `${date}T00:00:00Z`;

/** How many weeks a year's height is drawn for, where there are no days. */
const YEAR_ROWS = 7;

/**
 * A count a day over a year: a column a week, a row a day of the week, each day's colour one of
 * four levels of the series colour by the quartiles of the days with any, a day of none hollow.
 * It opens scrolled to the latest weeks, with no script, and a pointer, a finger or the arrow
 * keys read a day in a readout above it.
 *
 * Its dates are the server's, written in UTC so no reader sees a day move; the months and the
 * days of the week are in English on the server and the reader's language once hydrated.
 */
export function CalendarHeatmap({
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
  data,
  label,
  color,
  formatValue,
  weekStart,
  link,
  active,
  onActiveChange,
  selected,
  onSelectedChange,
  loading = false,
  empty,
  labels: wording,
  className,
  style,
  ref,
  ...props
}: CalendarHeatmapProps) {
  // The dates are the server's, read at midnight UTC so none moves.
  const options = useSteadyOptions("UTC");
  const labels = {
    ...VALUE_LABELS,
    ...SELECTION_LABELS,
    date: "Date",
    ...wording,
  };
  const { partial: partialText, missing: missingText, date: dateText } = labels;
  const id = React.useId().replace(/[^\w-]/g, "");
  const liveId = `${id}-live`;
  const rootRef = React.useRef<HTMLDivElement>(null);
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const gridRef = React.useRef<HTMLDivElement>(null);
  const readoutRef = React.useRef<HTMLDivElement>(null);
  const merged = React.useMemo(() => mergeRefs(rootRef, ref), [ref]);

  const count = data.length;
  const start = weekStart ?? weekStartOf(options.locale);
  const dates = React.useMemo(() => data.map((day) => day.date), [data]);
  const grid = React.useMemo(() => calendarGrid(dates, start), [dates, start]);
  const months = React.useMemo(() => monthLabels(dates, grid), [dates, grid]);
  const bounds = React.useMemo(
    () => levelBounds(data.map((day) => day.count)),
    [data],
  );
  const plainNumber = React.useMemo(
    () => defaultValueWriter(options.locale),
    [options.locale],
  );
  const when = React.useCallback(
    (day: CalendarDay) => formatTimestamp(at(day.date), "date", options),
    [options],
  );
  const text = React.useCallback(
    (day: CalendarDay) =>
      valueText(
        day.count,
        day.partial === true,
        formatValue ?? ((value: number) => plainNumber(value)),
        { partial: partialText, missing: missingText },
      ),
    [formatValue, plainNumber, partialText, missingText],
  );
  const monthName = new Intl.DateTimeFormat(options.locale, {
    month: "short",
    timeZone: "UTC",
  });
  const weekdayName = new Intl.DateTimeFormat(options.locale, {
    weekday: "short",
    timeZone: "UTC",
  });
  // Sunday Jan 4, 1970 is a day 0; the week's days follow it.
  const nameOf = (weekday: number) =>
    weekdayName.format(Date.UTC(1970, 0, 4 + weekday));

  // Each day's own time, worked out only where something may be selected in it or read beside it.
  const { timeZone } = useTimestampOptions();
  const timed =
    link !== undefined ||
    onSelectedChange !== undefined ||
    selected !== undefined;
  const spans = React.useMemo(() => {
    if (!timed) return [];
    const own = data.map(({ start, end }) =>
      start === undefined || end === undefined ? null : spanOf({ start, end }),
    );
    const here = own.includes(null) ? daySpans(dates, timeZone) : [];
    return own.map((span, i) => span ?? (here[i] as Span));
  }, [timed, data, dates, timeZone]);
  const selection = useSelection(
    { link, selected, onSelectedChange },
    wholeOf(spans) !== null,
  );
  const { draft, selectable } = selection;
  const pointed = link ? selection.active : null;
  // Longer than any day is, a chart's bucket is no one day's to read: all it runs over are ringed.
  const long =
    pointed !== null && pointed.end - pointed.start > DAY + HOUR
      ? pointed
      : null;
  const alone = useReading({ active, onActiveChange, count });
  const linked = useLinkedReading({
    selection,
    count,
    rowOf: ({ start, end, at }) =>
      long ? null : rowHolding(at ?? (start + end) / 2, spans),
    activeAt: (row) => {
      const [start, end] = spans[row] as Span;
      return { start, end };
    },
    onActiveChange,
  });
  const reading = link ? linked : alone;
  const { index, via } = reading;
  const shown = draft ?? selection.selected;
  const spanText = (span: Span) => {
    const [first, last] = rowsIn(span, spans) ?? [];
    if (first === undefined || last === undefined) return "";
    return formatTimestampRange(
      at(dates[first] as string),
      Date.parse(at(dates[last] as string)) + DAY,
      "date",
      options,
    );
  };

  // What of the grid is in sight: the weekdays' column stands over the weeks that scroll under it.
  const inSight = () => {
    const el = scrollerRef.current;
    const names =
      gridRef.current?.querySelector<HTMLElement>("[data-weekdays]");
    if (!el || !names) return null;
    return {
      el,
      left: names.getBoundingClientRect().right,
      right: el.getBoundingClientRect().right,
    };
  };
  /** The day a point is on, half the gap round it with it; `near`, the nearest one in sight. */
  const dayOn = ({ clientX, clientY }: Point, near: boolean) => {
    const first = gridRef.current?.querySelector<HTMLElement>("[data-index]");
    const sight = inSight();
    if (!first || !sight) return null;
    const box = first.getBoundingClientRect();
    const unit = box.width + GAP;
    const hidden = clientX < sight.left || clientX > sight.right;
    const x = Math.min(sight.right - GAP, Math.max(sight.left + GAP, clientX));
    const column = Math.floor((x - box.left + GAP / 2) / unit);
    const row =
      Math.floor((clientY - box.top + GAP / 2) / unit) +
      (grid.cells[0]?.row ?? 0);
    const day = column * 7 + Math.min(6, Math.max(0, row)) - grid.offset;
    if (!near && (hidden || row < 0 || row > 6 || day < 0 || day >= count))
      return null;
    return Math.min(count - 1, Math.max(0, day));
  };
  const cellAt = ({ target }: Point) => {
    const cell = (target as Element | null)?.closest?.("[data-index]");
    return cell ? Number(cell.getAttribute("data-index")) : null;
  };
  const selecting = useSelecting({
    selection,
    spans,
    layout: "weeks",
    reading,
    rowAt: cellAt,
    rowNear: (point) => dayOn(point, true),
    ref: gridRef,
    scroller: inSight,
  });
  /** Where a finger came down, which has scrolled the weeks once it is far from there. */
  const pressed = React.useRef<{ x: number; y: number } | null>(null);

  // Nothing read, Escape is the page's: a dialog's to close.
  useEscape(scrollerRef, () => {
    if (selecting?.escape()) return true;
    if (index === null) return false;
    reading.read(null, "keys");
    return true;
  });
  const latest = React.useRef(reading);
  latest.current = reading;
  React.useEffect(() => {
    if (via !== "touch") return;
    const away = (event: PointerEvent) => {
      if (gridRef.current?.contains(event.target as Node)) return;
      latest.current.read(null, "touch");
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [via]);

  // The readout over the day read, centred on it and held within the heatmap's width; placed
  // once a day is read, never while rendering, and again as the weeks scroll. Where a card would
  // cut it off, over its top days, it stands under the day, or for a finger, which would cover it
  // there, at the card's edge.
  const [placed, setPlaced] = React.useState<{
    left: number;
    top: number;
  } | null>(null);
  const [scrolled, setScrolled] = React.useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: placed again as the weeks scroll, and as what it says is of another width
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    const cell =
      index === null
        ? null
        : gridRef.current?.querySelector<HTMLElement>(
            `[data-index="${index}"]`,
          );
    if (!root || !cell) {
      setPlaced(null);
      return;
    }
    const box = root.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    // Read on a chart beside this one, a day that is scrolled out of sight has no readout: at the
    // edge it would be another day's.
    const sight = link && via === null ? inSight() : null;
    if (sight && (rect.right <= sight.left || rect.left >= sight.right)) {
      setPlaced(null);
      return;
    }
    const { offsetWidth: width = 0, offsetHeight: height = 0 } =
      readoutRef.current ?? {};
    const middle = rect.left + rect.width / 2 - box.left;
    const over = rect.top - box.top - READOUT_GAP - height;
    const edge = READOUT_EDGE - roomAbove(root);
    setPlaced({
      left: Math.max(0, Math.min(box.width - width, middle - width / 2)),
      top:
        over >= edge
          ? over
          : via === "touch"
            ? edge
            : rect.bottom - box.top + READOUT_GAP,
    });
  }, [index, scrolled, via, draft]);
  // A month whose name the weekdays' column would cut is not named until it is scrolled clear:
  // its last letters beside the weekdays would read as a word of their own. Told again as the
  // heatmap widens or narrows, which draws nothing here.
  const nameMonths = React.useCallback(() => {
    const names =
      gridRef.current?.querySelector<HTMLElement>("[data-weekdays]");
    if (!names) return;
    const edge = names.getBoundingClientRect().right;
    for (const month of gridRef.current?.querySelectorAll<HTMLElement>(
      "[data-month]",
    ) ?? []) {
      month.style.visibility =
        month.getBoundingClientRect().left < edge - 1 ? "hidden" : "";
    }
  }, []);
  React.useLayoutEffect(nameMonths);
  React.useEffect(() => {
    const scroller = scrollerRef.current;
    const view = windowOf(scroller);
    if (!scroller || typeof view.ResizeObserver === "undefined") return;
    const observer = new view.ResizeObserver(nameMonths);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [nameMonths]);
  // A day read by keys is scrolled clear of the weekdays' column.
  React.useLayoutEffect(() => {
    if (index === null || via !== "keys") return;
    const scroller = scrollerRef.current;
    const cell = gridRef.current?.querySelector<HTMLElement>(
      `[data-index="${index}"]`,
    );
    const names =
      gridRef.current?.querySelector<HTMLElement>("[data-weekdays]");
    if (!scroller || !cell) return;
    const view = scroller.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    const from = names?.getBoundingClientRect().right ?? view.left;
    if (rect.left < from) scroller.scrollLeft -= from - rect.left;
    else if (rect.right > view.right)
      scroller.scrollLeft += rect.right - view.right;
  }, [index, via]);

  // What is selected, on the grid's own lines: in days from its first cell.
  const whole = wholeOf(spans);
  const drawnSpan = shown && whole && overlap(shown, whole);
  const [from, to] = (drawnSpan && rowsIn(drawnSpan, spans)) ?? [];
  /** How far through a day an instant is, from 0 at its start to 1 at its end. */
  const through = (time: number, day: number) => {
    const [start, end] = spans[day] as Span;
    return Math.min(1, Math.max(0, (time - start) / (end - start)));
  };
  let shapes: ReturnType<typeof outline> = [];
  const rests: { day: number; top: number; height: number }[] = [];
  if (drawnSpan && from !== undefined && to !== undefined) {
    const begins = through(drawnSpan[0], from);
    const ends = through(drawnSpan[1], to);
    shapes = outline(grid.offset + from + begins, grid.offset + to + ends);
    if (begins > 0) rests.push({ day: from, top: 0, height: begins });
    if (ends < 1) rests.push({ day: to, top: ends, height: 1 - ends });
  }
  const contour = edgeOf(
    shapes,
    drawnSpan?.[0] === shown?.[0],
    drawnSpan?.[1] === shown?.[1],
  );
  const [longFrom, longTo] =
    (long && rowsIn([long.start, long.end], spans)) ?? [];
  const ring =
    longFrom === undefined || longTo === undefined
      ? undefined
      : pathOf(outline(grid.offset + longFrom, grid.offset + longTo + 1));
  const drawn = count > 0;
  const fill = seriesColor(color ?? 1, 0);
  const dayText = (day: CalendarDay | undefined) =>
    day === undefined ? "" : `${when(day)}: ${label} ${text(day)}`;
  // A slider says itself what is read, and the live region what is selected. Of linked charts only
  // the one the reader is on says anything.
  const live = selectable
    ? selectionText(selection, spanText, labels)
    : index === null || (link && via === null)
      ? ""
      : dayText(data[index]);
  const now = index ?? count - 1;
  const surface = {
    "aria-label": ariaLabel,
    "aria-labelledby": labelledBy,
    ...(selectable
      ? {
          role: "slider",
          "aria-valuemin": 0,
          "aria-valuemax": count - 1,
          "aria-valuenow": now,
          "aria-valuetext": dayText(data[now]),
        }
      : { role: "img", "aria-describedby": liveId }),
  };
  // Kept from one day read to the next: a year is over a thousand elements.
  const table = React.useMemo(
    () => (
      <DataTable
        name={
          labelledBy === undefined ? { label: ariaLabel ?? "" } : { labelledBy }
        }
        head={[dateText, label]}
        rows={data.map((day) => [when(day), text(day)])}
      />
    ),
    [ariaLabel, data, dateText, label, labelledBy, text, when],
  );
  const levels = bounds.length;
  const legend = levelRanges(bounds);
  const weeks = drawn ? grid.weeks : 53;
  const width = (cell: number) =>
    `calc(${LABELS_REM}rem + ${weeks} * (${cell}rem + 2px))`;

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is a form's group, and would disable what it holds with it
    <div
      ref={merged}
      data-slot={slotOf("calendar-heatmap")}
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-busy={loading || undefined}
      data-faded={loading && drawn ? "" : undefined}
      {...props}
      className={clsx(partClass("calendar-heatmap"), className)}
      style={{ "--orz-series": fill, ...style } as React.CSSProperties}
    >
      <div>
        {/* Reversed, a scroller starts at its end: the latest weeks show first, with no script. */}
        {/* The image, or the slider, the keys read on, and the box its focus ring goes around: the
            grid in it may be wider than what shows, and its weekdays' column would cover a ring
            inside. */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: `surface` says what it is */}
        <div
          ref={scrollerRef}
          data-slot={slotOf("calendar-heatmap-scroller")}
          {...surface}
          tabIndex={drawn ? 0 : undefined}
          data-reading={via ?? undefined}
          data-frames={timed ? "" : undefined}
          className={partClass("calendar-heatmap-scroller")}
          // As wide as the weekdays and a whole number of the narrowest weeks: scrolled to its
          // end, the earliest week in sight starts clear of the weekdays, where a week cut by
          // them would show a sliver beside their names.
          style={{
            width: timed
              ? `calc(${LABELS_REM}rem + round(down, 100% - ${LABELS_REM}rem - ${GAP}px, ${CELL_MIN_REM}rem + ${GAP}px) + ${GAP}px)`
              : `calc(${LABELS_REM}rem + round(down, 100% - ${LABELS_REM}rem, ${CELL_MIN_REM}rem + ${GAP}px))`,
          }}
          onScroll={() => {
            nameMonths();
            if (index !== null) setScrolled((n) => n + 1);
          }}
          onKeyDown={(event) => {
            if (!drawn || isShortcut(event) || selecting?.keyDown(event))
              return;
            const next = keyTarget(event.key, index, count, "weeks");
            if (next === undefined) return;
            event.preventDefault();
            reading.read(next, "keys");
          }}
          onKeyUp={selecting?.settle}
          onFocus={(event) => {
            if (
              !drawn ||
              event.target !== event.currentTarget ||
              index !== null
            ) {
              return;
            }
            if (focusVisible(event.currentTarget))
              reading.read(count - 1, "keys");
          }}
          onBlur={() => {
            selecting?.settle();
            if (via === "keys") reading.read(null, "keys");
          }}
        >
          {!drawn ? (
            <div
              data-slot={slotOf("calendar-heatmap-year")}
              className={partClass("calendar-heatmap-year")}
              style={{
                width: `clamp(${width(CELL_MIN_REM)}, 100%, ${width(CELL_MAX_REM)})`,
                height: `calc(1lh + ${YEAR_ROWS} * (${CELL_MIN_REM}rem + 2px))`,
              }}
            >
              {loading ? (
                <DelayedSkeleton
                  aria-hidden
                  className={partClass("calendar-heatmap-placeholder")}
                >
                  <Skeleton
                    className={partClass("calendar-heatmap-placeholder-block")}
                  />
                </DelayedSkeleton>
              ) : (
                empty !== undefined && (
                  <div
                    data-slot={slotOf("chart-empty")}
                    className={partClass("chart-empty")}
                  >
                    {empty}
                  </div>
                )
              )}
            </div>
          ) : (
            <div
              ref={gridRef}
              data-slot={slotOf("calendar-heatmap-grid")}
              className={partClass("calendar-heatmap-grid")}
              style={{
                gridTemplateColumns: `${LABELS_REM}rem repeat(${weeks}, minmax(0, 1fr))`,
                gridTemplateRows: "1lh repeat(7, auto)",
                width: `clamp(${width(CELL_MIN_REM)}, 100%, ${width(CELL_MAX_REM)})`,
              }}
              onPointerDown={(event) => {
                if (event.pointerType === "touch")
                  pressed.current = { x: event.clientX, y: event.clientY };
                else selecting?.press(event, dayOn(event, false));
              }}
              onPointerMove={(event) => {
                if (event.pointerType === "touch" || selecting?.dragging())
                  return;
                const cell = cellAt(event);
                if (cell !== null) reading.read(cell, "pointer");
                else if (via === "pointer") reading.read(null, "pointer");
              }}
              onPointerLeave={(event) => {
                if (selecting?.dragging()) return;
                if (event.pointerType !== "touch" && via === "pointer") {
                  reading.read(null, "pointer");
                }
              }}
              // A tap, on its release: a finger that moves on scrolls the weeks instead.
              onPointerUp={(event) => {
                if (event.pointerType !== "touch") return;
                const cell = cellAt(event);
                if (cell === null) {
                  if (via === "touch") reading.read(null, "touch");
                  return;
                }
                if (selecting) {
                  const { x, y } = pressed.current ?? {
                    x: event.clientX,
                    y: event.clientY,
                  };
                  const far = Math.hypot(event.clientX - x, event.clientY - y);
                  if (far > HOLD_SLOP_PX) return;
                  const held = selecting.tap(cell, false);
                  reading.read(held ? cell : null, "touch");
                  return;
                }
                reading.read(
                  via === "touch" && index === cell ? null : cell,
                  "touch",
                );
              }}
            >
              {/* The weekdays' column, held at the left as the weeks scroll under it. */}
              {Array.from({ length: 8 }, (_, row) => {
                const named = labelledRows(start).find(
                  (each) => each.row + 1 === row,
                );
                return (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: a row's place is its identity
                    key={row}
                    aria-hidden
                    data-slot={slotOf("calendar-heatmap-weekday")}
                    data-weekdays={row === 0 ? "" : undefined}
                    className={WEEKDAY}
                    style={{ gridColumn: 1, gridRow: row + 1 }}
                  >
                    {named ? nameOf(named.weekday) : ""}
                  </span>
                );
              })}
              {months.map((month) => (
                <span
                  key={month.date}
                  aria-hidden
                  data-slot={slotOf("calendar-heatmap-month")}
                  data-month=""
                  className={MONTH}
                  style={{
                    gridColumn: `${month.column + 2} / span 3`,
                    gridRow: 1,
                  }}
                >
                  {monthName.format(Date.parse(at(month.date)))}
                </span>
              ))}
              {shapes.length > 0 && (
                <svg
                  aria-hidden
                  data-slot={slotOf("calendar-heatmap-marks")}
                  data-under=""
                  className={partClass("calendar-heatmap-marks")}
                  viewBox={`0 0 ${weeks} 7`}
                  preserveAspectRatio="none"
                >
                  <path
                    data-slot={slotOf("calendar-heatmap-selection")}
                    d={pathOf(shapes)}
                    fill="none"
                    className={partClass("calendar-heatmap-selection")}
                  />
                </svg>
              )}
              {data.map((day, i) => {
                const cell = grid.cells[i];
                const level = levelOf(day.count, bounds);
                const read = index === i;
                return (
                  <span
                    key={day.date}
                    aria-hidden
                    data-index={i}
                    data-active={read ? (via ?? "app") : undefined}
                    data-shade={level < 0 ? undefined : shadeOf(level, levels)}
                    className={CELL}
                    style={{
                      gridColumn: (cell?.column ?? 0) + 2,
                      gridRow: (cell?.row ?? 0) + 2,
                    }}
                  />
                );
              })}
              {rests.map(({ day, top, height }) => {
                const { column = 0, row = 0 } = grid.cells[day] ?? {};
                return (
                  <span
                    key={top === 0 ? "before" : "after"}
                    aria-hidden
                    data-slot={slotOf("calendar-heatmap-rest")}
                    className={partClass("calendar-heatmap-rest")}
                    style={{
                      // Both lines of each: out of the flow, one with no end runs to the grid's own.
                      gridColumn: `${column + 2} / ${column + 3}`,
                      gridRow: `${row + 2} / ${row + 3}`,
                      top: `${top * 100}%`,
                      height: `${height * 100}%`,
                    }}
                  />
                );
              })}
              {(shapes.length > 0 || ring !== undefined) && (
                <svg
                  aria-hidden
                  data-slot={slotOf("calendar-heatmap-marks")}
                  className={partClass("calendar-heatmap-marks")}
                  viewBox={`0 0 ${weeks} 7`}
                  preserveAspectRatio="none"
                >
                  {shapes.length > 0 &&
                    [true, false].map((halo) => (
                      <path
                        key={String(halo)}
                        data-slot={slotOf("calendar-heatmap-selection-edge")}
                        data-halo={halo ? "" : undefined}
                        d={contour}
                        fill="none"
                        className={partClass("calendar-heatmap-selection-edge")}
                      />
                    ))}
                  {ring !== undefined && (
                    <path
                      data-slot={slotOf("calendar-heatmap-days-cue")}
                      d={ring}
                      fill="none"
                      className={partClass("calendar-heatmap-days-cue")}
                    />
                  )}
                </svg>
              )}
            </div>
          )}
        </div>
      </div>
      <ul
        data-slot={slotOf("chart-legend")}
        className={clsx(
          partClass("chart-legend"),
          partClass("calendar-heatmap-legend"),
        )}
      >
        {legend.map((range) => (
          <li
            key={range.level}
            data-slot={slotOf("calendar-heatmap-legend-item")}
            className={partClass("calendar-heatmap-legend-item")}
          >
            <span
              aria-hidden
              data-slot={slotOf("calendar-heatmap-legend-mark")}
              data-shade={shadeOf(range.level, levels)}
              className={partClass("calendar-heatmap-legend-mark")}
            />
            {range.from === range.to
              ? plainNumber(range.to)
              : `${plainNumber(range.from)}–${plainNumber(range.to)}`}
          </li>
        ))}
      </ul>
      {index !== null && data[index] !== undefined && (
        <ReadoutBox
          ref={readoutRef}
          className={partClass("calendar-heatmap-readout")}
          style={{
            left: placed?.left ?? 0,
            top: placed?.top ?? 0,
            visibility: placed ? undefined : "hidden",
          }}
        >
          {draft === null ? (
            <>
              <span
                data-slot={slotOf("chart-readout-when")}
                className={partClass("chart-readout-when")}
              >
                {when(data[index])}
              </span>{" "}
              <span
                data-slot={slotOf("chart-readout-value")}
                className={partClass("chart-readout-value")}
              >
                {text(data[index])}
              </span>
            </>
          ) : (
            <ReadoutSpan>{spanText(draft)}</ReadoutSpan>
          )}
        </ReadoutBox>
      )}
      {table}
      <LiveRegion id={liveId} text={live} />
    </div>
  );
}

/** Whether the focus came by keyboard: a click's focus reads nothing. */
function focusVisible(element: Element) {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}
