import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import {
  formatTimestamp,
  useTimestampOptions,
} from "@orz/ui/components/timestamp";
import { cn, mergeRefs } from "@orz/ui/lib/utils";
import * as React from "react";
import {
  calendarGrid,
  labelledRows,
  monthLabels,
  weekStartOf,
} from "./lib/calendar.ts";
import { seriesColor } from "./lib/color.ts";
import { defaultValueWriter, VALUE_LABELS, valueText } from "./lib/format.ts";
import { levelBounds, levelOf, levelRanges, shadeOf } from "./lib/levels.ts";
import { keyTarget, useReading } from "./lib/reading.tsx";
import { ReadoutBox } from "./lib/readout.tsx";
import { DataTable, LiveRegion } from "./lib/table.tsx";
import type { Weekday } from "./lib/time-ticks.ts";
import type { Named, RootProps, SeriesColor } from "./lib/types.ts";

export type { ChartColor, SeriesColor } from "./lib/types.ts";

export interface CalendarDay {
  /** The local date, `YYYY-MM-DD`, as the server counted it in its zone; never moved here. */
  date: string;
  count: number | null;
  /** The day is still counting: today. */
  partial?: boolean;
}

export interface CalendarHeatmapLabels {
  /** A day still counting. Default `` (value) => `${value} so far` ``. */
  partial: (value: string) => string;
  /** A count not known. Default `No data`. */
  missing: string;
  /** The table's header over the dates. Default `Date`. */
  date: string;
}

export type CalendarHeatmapProps = RootProps &
  Named & {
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
    /** The index in `data` of the day read, `null` for none. Given, the reading is the app's. */
    active?: number | null;
    /** The day read is to change; with `active` given, the heatmap only asks. */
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

/**
 * Each level's colour: the series colour mixed into the surface. Written out whole, as Tailwind
 * finds classes only so.
 */
const SHADE_CLASS: Record<number, string> = {
  30: "bg-[color-mix(in_oklab,var(--series)_30%,var(--chart-surface))]",
  55: "bg-[color-mix(in_oklab,var(--series)_55%,var(--chart-surface))]",
  80: "bg-[color-mix(in_oklab,var(--series)_80%,var(--chart-surface))]",
  100: "bg-(--series)",
};
const EMPTY_CELL =
  "border border-border raymond:border-(--3d-shadow) forced-color-adjust-none";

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
  active,
  onActiveChange,
  loading = false,
  empty,
  labels: wording,
  className,
  style,
  ref,
  ...props
}: CalendarHeatmapProps) {
  const options = useTimestampOptions();
  const labels = { ...VALUE_LABELS, date: "Date", ...wording };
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
  const write = formatValue ?? ((value: number) => plainNumber(value));
  const utc = { ...options, timeZone: "UTC" };
  const when = (day: CalendarDay) => formatTimestamp(at(day.date), "date", utc);
  const text = (day: CalendarDay) =>
    valueText(day.count, day.partial === true, write, labels);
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

  const reading = useReading({ active, onActiveChange, count });
  const { index, via } = reading;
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
  // once a day is read, never while rendering, and again as the weeks scroll.
  const [placed, setPlaced] = React.useState<{
    left: number;
    top: number;
  } | null>(null);
  const [scrolled, setScrolled] = React.useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: placed again as the weeks scroll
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
    const width = readoutRef.current?.offsetWidth ?? 0;
    const middle = rect.left + rect.width / 2 - box.left;
    setPlaced({
      left: Math.max(0, Math.min(box.width - width, middle - width / 2)),
      top: rect.top - box.top,
    });
  }, [index, scrolled]);
  // A month whose name the weekdays' column would cut is not named until it is scrolled clear:
  // its last letters beside the weekdays would read as a word of their own.
  React.useLayoutEffect(() => {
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
  });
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

  const cellAt = (event: React.PointerEvent) => {
    const cell = (event.target as Element).closest?.("[data-index]");
    return cell ? Number(cell.getAttribute("data-index")) : null;
  };
  const drawn = count > 0;
  const fill = seriesColor(color ?? 1, 0);
  const name =
    labelledBy === undefined ? { label: ariaLabel ?? "" } : { labelledBy };
  const live =
    index === null || data[index] === undefined
      ? ""
      : `${when(data[index])}: ${label} ${text(data[index])}`;
  const levels = bounds.length;
  const legend = levelRanges(bounds);
  const weeks = drawn ? grid.weeks : 53;
  const width = (cell: number) =>
    `calc(${LABELS_REM}rem + ${weeks} * (${cell}rem + 2px))`;

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is a form's group, and would disable what it holds with it
    <div
      ref={merged}
      data-slot="calendar-heatmap"
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-busy={loading || undefined}
      {...props}
      className={cn(
        "relative grid gap-2 text-ui-xs [--chart-surface:var(--background)] raymond:[--chart-surface:var(--window)]",
        loading && drawn && "opacity-50",
        className,
      )}
      style={{ "--series": fill, ...style } as React.CSSProperties}
    >
      {/* The well is a frame around the scroller, never the scroller: a scroller paints its
          content over its own inset shadow. */}
      <div className="raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken">
        {/* Reversed, a scroller starts at its end: the latest weeks show first, with no script. */}
        {/* The image the keys read on, and the box its focus ring goes around: the grid in it
            may be wider than what shows, and its weekdays' column would cover a ring inside. */}
        <div
          ref={scrollerRef}
          role="img"
          tabIndex={drawn ? 0 : undefined}
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          aria-describedby={liveId}
          data-reading={via ?? undefined}
          className="flex flex-row-reverse overflow-x-auto outline-none focus-visible:focus-ring raymond:data-[reading=keys]:focus-visible:outline-none"
          // As wide as the weekdays and a whole number of the narrowest weeks: scrolled to its
          // end, the earliest week in sight starts clear of the weekdays, where a week cut by
          // them would show a sliver beside their names.
          style={{
            width: `calc(${LABELS_REM}rem + round(down, 100% - ${LABELS_REM}rem, ${CELL_MIN_REM}rem + 2px))`,
          }}
          onScroll={() => setScrolled((n) => n + 1)}
          onKeyDown={(event) => {
            if (!drawn) return;
            const next = keyTarget(event.key, index, count, "weeks");
            if (next === undefined || (next === null && index === null)) return;
            event.preventDefault();
            reading.read(next, "keys");
          }}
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
            if (via === "keys") reading.read(null, "keys");
          }}
        >
          {!drawn ? (
            <div
              className="relative mr-auto shrink-0"
              style={{
                width: `clamp(${width(CELL_MIN_REM)}, 100%, ${width(CELL_MAX_REM)})`,
                height: `calc(1lh + ${YEAR_ROWS} * (${CELL_MIN_REM}rem + 2px))`,
              }}
            >
              {loading ? (
                <DelayedSkeleton aria-hidden className="absolute inset-0">
                  <Skeleton className="size-full" />
                </DelayedSkeleton>
              ) : (
                empty !== undefined && (
                  <div className="absolute inset-0 grid place-items-center text-center text-muted-foreground raymond:text-foreground">
                    {empty}
                  </div>
                )
              )}
            </div>
          ) : (
            <div
              ref={gridRef}
              className="mr-auto grid shrink-0 gap-0.5 select-none"
              style={{
                gridTemplateColumns: `${LABELS_REM}rem repeat(${weeks}, minmax(0, 1fr))`,
                gridTemplateRows: "1lh repeat(7, auto)",
                width: `clamp(${width(CELL_MIN_REM)}, 100%, ${width(CELL_MAX_REM)})`,
              }}
              onPointerMove={(event) => {
                if (event.pointerType === "touch") return;
                const cell = cellAt(event);
                if (cell !== null) reading.read(cell, "pointer");
                else if (via === "pointer") reading.read(null, "pointer");
              }}
              onPointerLeave={(event) => {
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
                    data-weekdays={row === 0 ? "" : undefined}
                    className="sticky left-0 z-1 flex items-center bg-(--chart-surface) pr-3.5 leading-none text-muted-foreground raymond:text-foreground"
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
                  data-month=""
                  className="whitespace-nowrap text-muted-foreground raymond:text-foreground"
                  style={{
                    gridColumn: `${month.column + 2} / span 3`,
                    gridRow: 1,
                  }}
                >
                  {monthName.format(Date.parse(at(month.date)))}
                </span>
              ))}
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
                    className={cn(
                      "aspect-square rounded-[min(var(--radius-chip),2px)] forced-color-adjust-none",
                      level === 0 && EMPTY_CELL,
                      level > 0 && SHADE_CLASS[shadeOf(level, levels)],
                      "data-active:outline-2 data-active:outline-foreground raymond:data-active:outline-1 raymond:data-[active=keys]:-outline-offset-1 raymond:data-[active=keys]:outline-dotted",
                    )}
                    style={{
                      gridColumn: (cell?.column ?? 0) + 2,
                      gridRow: (cell?.row ?? 0) + 2,
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
      <ul
        data-slot="chart-legend"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground raymond:text-foreground"
      >
        {legend.map((range) => (
          <li key={range.level} className="flex items-center gap-1">
            <span
              aria-hidden
              className={cn(
                "size-2.5 rounded-[min(var(--radius-chip),2px)] forced-color-adjust-none raymond:size-[9px]",
                range.level === 0
                  ? EMPTY_CELL
                  : cn(
                      SHADE_CLASS[shadeOf(range.level, levels)],
                      "raymond:border raymond:border-foreground",
                    ),
              )}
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
          className="whitespace-nowrap"
          style={{
            left: placed?.left ?? 0,
            top: placed?.top ?? 0,
            transform: "translateY(calc(-100% - 0.375rem))",
            visibility: placed ? undefined : "hidden",
          }}
        >
          <span className="text-muted-foreground raymond:text-(--info-foreground)">
            {when(data[index])}
          </span>{" "}
          <span className="font-semibold tabular-nums">
            {text(data[index])}
          </span>
        </ReadoutBox>
      )}
      <DataTable
        name={name}
        head={[labels.date, label]}
        rows={data.map((day) => [when(day), text(day)])}
      />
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
