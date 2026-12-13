import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import {
  type TimestampValue,
  useTimestampOptions,
} from "@orz/ui/components/timestamp";
import { cn, mergeRefs } from "@orz/ui/lib/utils";
import * as React from "react";
import { Bar, ComposedChart, XAxis, YAxis, ZIndexLayer } from "recharts";
import { BarShape, type BarShapeProps } from "./lib/bar-shape.tsx";
import { weekStartOf } from "./lib/calendar.ts";
import { seriesColors } from "./lib/color.ts";
import { ActiveDot, BandCue, LineCue } from "./lib/cues.tsx";
import {
  defaultValueWriter,
  rowTime,
  tickTime,
  timeKind,
  VALUE_LABELS,
  valueText,
} from "./lib/format.ts";
import {
  PlotGeometry,
  type RowGeometry,
  useRowGeometry,
} from "./lib/geometry.tsx";
import {
  GridLines,
  LABEL_GAP,
  TIME_AXIS_HEIGHT,
  TimeAxis,
} from "./lib/grid.tsx";
import { Hatch } from "./lib/hatch.tsx";
import { Legend } from "./lib/legend.tsx";
import { textMeasurer } from "./lib/measure.ts";
import {
  bandAt,
  keyTarget,
  nearestAt,
  onPlot,
  type Reading,
  useReading,
} from "./lib/reading.tsx";
import { ReadoutBox, ReadoutRows } from "./lib/readout.tsx";
import { resolveRows } from "./lib/rows.ts";
import { niceScale } from "./lib/scale.ts";
import { type PathSeries, SeriesPaths } from "./lib/step-series.tsx";
import { DataTable, LiveRegion } from "./lib/table.tsx";
import { bucketTicks, sampleTicks, type TimeTick } from "./lib/time-ticks.ts";
import type {
  Mark,
  Named,
  NumericKeys,
  RootProps,
  SeriesColor,
} from "./lib/types.ts";
import { PlotWell } from "./lib/well.tsx";

export type { ChartColor, SeriesColor } from "./lib/types.ts";

/** A bucket (with an `end`) or a sample (without), the rows earliest first. */
export interface TimeChartRow {
  /** The bucket's start, or the sample's instant. */
  start: TimestampValue;
  /**
   * The bucket's end, outside it: a day's bucket ends at the next midnight, the half-open span
   * a server sends.
   */
  end?: TimestampValue;
  /** The bucket is still counting: today, this hour. */
  partial?: boolean;
}

export interface TimeChartSeries<Row> {
  /** The row's field that holds this series' value. */
  key: NumericKeys<Row>;
  /** Its name in the legend, the readout and the table. */
  label: string;
  /** Default `bar`. */
  mark?: Mark;
  /**
   * A line's or an area's: `linear`, the default, joins the buckets' middles or the samples;
   * `step` holds each value across its whole bucket. Bars take no curve.
   */
  curve?: "linear" | "step";
  color?: SeriesColor;
}

export interface TimeChartLabels {
  /** A bucket still counting. Default `` (value) => `${value} so far` ``. */
  partial: (value: string) => string;
  /** A value not known. Default `No data`. */
  missing: string;
  /**
   * The table's first column's header: `date` (default `Date`) where the buckets are a day or
   * longer, else `time` (default `Time`).
   */
  date: string;
  time: string;
}

const LABELS: TimeChartLabels = { ...VALUE_LABELS, date: "Date", time: "Time" };

export type TimeChartProps<Row extends TimeChartRow> = RootProps &
  Named & {
    data: readonly Row[];
    series: readonly TimeChartSeries<Row>[];
    /** Stacks the bars, and the areas, in the series' order, the first at the bottom. Lines never stack. */
    stack?: boolean;
    /** The value axis's top, such as a percentage's 100; by default a round number past the data. */
    max?: number;
    /**
     * The width in px of the value labels' column; by default as wide as its widest label, at
     * least 3ch. Two charts aligned one over the other take the same.
     */
    axisWidth?: number;
    /**
     * Draws the legend, which by default only two or more series have. Give it to each of a set
     * of aligned charts, so one of a single series names it too.
     */
    legend?: boolean;
    /**
     * How a value is written on the axis, in the readout, the table and the live region; on the
     * axis it is called without a series. By default as the reader's language writes a number,
     * on the axis past ten thousand compact (12K).
     */
    formatValue?: (value: number, series?: TimeChartSeries<Row>) => string;
    /** The index of the row read, `null` for none. Given, the reading is the app's. */
    active?: number | null;
    /**
     * The row read is to change, by pointer, finger or keys; with `active` given, the chart
     * only asks, and draws what `active` says.
     */
    onActiveChange?: (active: number | null) => void;
    /** The data is on its way: rows are drawn faded and `aria-busy`, no rows as a placeholder. */
    loading?: boolean;
    /** Centred on the plot where there are no rows, or no value is known. */
    empty?: React.ReactNode;
    labels?: Partial<TimeChartLabels>;
  };

/** The room left about the plot: above it, half a label over the top line, and 1px at the right. */
const MARGIN = { top: 6, right: 1, bottom: 0, left: 0 };
/** How far the readout stands from the row read, and from the plot's top. */
const READOUT_OFFSET = 12;
const READOUT_TOP = 4;
/** The placeholder's bars, their heights in percent. */
const PLACEHOLDER = [46, 64, 52, 78, 58, 70, 40, 62, 84, 56, 68, 50, 74, 60];

interface Resolved<Row> {
  series: TimeChartSeries<Row>;
  /** Its place in `series`. */
  index: number;
  color: string;
  mark: Mark;
}

/**
 * Values over time, in the theme's series colours: each series as bars, a line or an area,
 * bars and areas stacked if asked. A row is a bucket of time or a sample; a bucket still
 * counting is outlined and hatched. A pointer over a bucket, a finger on it or the arrow keys
 * read it in a readout, and a screen reader reads every value in a table.
 *
 * On the server, and until it has measured its box, it draws its frame, legend and table but
 * not the plot, which recharts draws once measured; the box keeps its height meanwhile.
 */
export function TimeChart<Row extends TimeChartRow>({
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
  data,
  series,
  stack = false,
  max,
  axisWidth,
  legend,
  formatValue,
  active,
  onActiveChange,
  loading = false,
  empty,
  labels: wording,
  className,
  ref,
  ...props
}: TimeChartProps<Row>) {
  const options = useTimestampOptions();
  const labels = { ...LABELS, ...wording };
  const id = React.useId().replace(/[^\w-]/g, "");
  const liveId = `${id}-live`;
  const rootRef = React.useRef<HTMLDivElement>(null);
  const plotRef = React.useRef<HTMLDivElement>(null);
  const merged = React.useMemo(() => mergeRefs(rootRef, ref), [ref]);

  const rows = React.useMemo(
    () => resolveRows(data, series, stack),
    [data, series, stack],
  );
  const count = data.length;
  const { bucketed, starts, ends, partial } = rows;
  const kind = timeKind(starts, ends[0]);
  const colors = React.useMemo(() => seriesColors(series), [series]);
  const resolved: Resolved<Row>[] = series.map((each, index) => ({
    series: each,
    index,
    color: colors[index] as string,
    mark: each.mark ?? "bar",
  }));
  // A stack reads from the top down, as it is drawn.
  const listed = stack ? [...resolved].reverse() : resolved;
  const bars = resolved.filter((each) => each.mark === "bar");
  const paths: PathSeries[] = resolved
    .filter((each) => each.mark !== "bar")
    .map((each) => ({
      key: each.series.key,
      color: each.color,
      mark: each.mark as "line" | "area",
      step: each.series.curve === "step",
      stacked: stack && each.mark === "area",
      spans: rows.series[each.index]?.spans ?? [],
    }));

  const plainNumber = React.useMemo(
    () => defaultValueWriter(options.locale),
    [options.locale],
  );
  const write = (value: number, each: TimeChartSeries<Row>) =>
    formatValue ? formatValue(value, each) : plainNumber(value);
  const axisLabel = (value: number) =>
    formatValue ? formatValue(value) : plainNumber(value, true);
  const valueAt = (each: Resolved<Row>, row: number) =>
    valueText(
      rows.series[each.index]?.values[row] ?? null,
      partial[row] === true,
      (value) => write(value, each.series),
      labels,
    );
  const when = (row: number) =>
    rowTime(starts[row] as number, ends[row], kind, options);

  const scale = rows.empty
    ? { ticks: [0], low: 0, high: 1 }
    : niceScale(rows.min, rows.max, { integer: rows.integer, top: max });
  const axisText = scale.ticks.map(axisLabel);
  // Measured once the root is there to measure in; until then, a guess by characters.
  const [measuredAxis, setMeasuredAxis] = React.useState(
    () => Math.max(3, ...axisText.map((text) => text.length)) * 7,
  );
  const axisKey = axisText.join("\n");
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = textMeasurer(root);
    const widest = Math.max(
      measure("000"),
      ...axisKey.split("\n").map(measure),
    );
    setMeasuredAxis(Math.ceil(widest));
  }, [axisKey]);
  const yAxisWidth = axisWidth ?? measuredAxis + LABEL_GAP;

  const reading = useReading({ active, onActiveChange, count });
  const { index, via } = reading;
  const [geometry, setGeometry] = React.useState<RowGeometry | null>(null);

  const zone = React.useMemo(
    () => ({
      timeZone: options.timeZone,
      weekStart: weekStartOf(options.locale),
    }),
    [options.timeZone, options.locale],
  );
  const ticks = React.useMemo(() => {
    const first = starts[0];
    const last = starts[starts.length - 1];
    if (first === undefined || last === undefined) return [];
    return bucketed
      ? bucketTicks(starts, zone)
      : sampleTicks(first, last, zone);
  }, [bucketed, starts, zone]);
  const tickText = (tick: TimeTick) =>
    tickTime(tick.time, kind, tick.dayStart, options);
  const measure = (text: string) =>
    rootRef.current ? textMeasurer(rootRef.current)(text) : text.length * 7;

  // Each row's index and time, and each bar's value by its series' place: what recharts lays
  // the bars out from.
  const chartData = React.useMemo(
    () =>
      starts.map((time, row) => {
        const entry: Record<string, number | null> = { i: row, t: time };
        series.forEach((each, place) => {
          if ((each.mark ?? "bar") !== "bar") return;
          entry[`v${place}`] = rows.series[place]?.values[row] ?? null;
        });
        return entry;
      }),
    [starts, rows, series],
  );

  // Where each bar sits in its stack: the top one rounds, one on another leaves a gap below.
  const barPlace = (row: number, place: number) => {
    if (!stack) return { top: true, onAnother: false };
    const drawn = bars.filter(
      (each) => (rows.series[each.index]?.values[row] ?? 0) !== 0,
    );
    const at = drawn.findIndex((each) => each.index === place);
    return { top: at === drawn.length - 1, onAnother: at > 0 };
  };

  // The pointer and the finger find a row by the plot's place in the element they land on.
  const rowAt = (event: React.PointerEvent) => {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box || !geometry || count === 0) return null;
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    if (!onPlot(x, y, geometry.plot)) return null;
    return bucketed
      ? bandAt(x, geometry.plot.x, geometry.plot.width, count)
      : nearestAt(x, geometry.xs);
  };
  const touching = React.useRef(false);
  const latest = React.useRef<Reading>(reading);
  latest.current = reading;
  // A finger's reading stays once it is lifted, until a press anywhere off the plot.
  React.useEffect(() => {
    if (via !== "touch") return;
    const away = (event: PointerEvent) => {
      if (plotRef.current?.contains(event.target as Node)) return;
      latest.current.read(null, "touch");
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [via]);

  const readoutRef = React.useRef<HTMLDivElement>(null);
  const [readoutWidth, setReadoutWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    const width = readoutRef.current?.offsetWidth;
    if (width !== undefined) setReadoutWidth(width);
  });
  let readout: React.ReactNode = null;
  const x = index === null ? undefined : geometry?.xs[index];
  if (index !== null && geometry && x !== undefined) {
    const room = geometry.plot.x + geometry.plot.width + MARGIN.right;
    const style: React.CSSProperties = {};
    if (via === "touch") {
      // Over the chart's top edge, clear of the finger.
      style.left = Math.max(
        0,
        Math.min(room - readoutWidth, x - readoutWidth / 2),
      );
      style.bottom = "calc(100% + 0.5rem)";
    } else {
      const right = x + READOUT_OFFSET;
      style.left = Math.max(
        0,
        right + readoutWidth <= room
          ? right
          : x - READOUT_OFFSET - readoutWidth,
      );
      style.top = geometry.plot.y + READOUT_TOP;
    }
    readout = (
      <ReadoutBox ref={readoutRef} style={style}>
        <ReadoutRows
          when={when(index)}
          rows={listed.map((each) => ({
            key: String(each.index),
            label: each.series.label,
            color: each.color,
            mark: each.mark,
            value: valueAt(each, index),
          }))}
        />
      </ReadoutBox>
    );
  }

  const live =
    index === null
      ? ""
      : `${when(index)}: ${listed
          .map((each) => `${each.series.label} ${valueAt(each, index)}`)
          .join(", ")}`;
  const name =
    labelledBy === undefined ? { label: ariaLabel ?? "" } : { labelledBy };
  const drawn = count > 0;
  const placeholder = loading && !drawn;

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is a form's group, and would disable what it holds with it
    <div
      ref={merged}
      data-slot="time-chart"
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-busy={loading || undefined}
      {...props}
      className={cn(
        "flex h-40 flex-col gap-2 text-ui-xs [--chart-surface:var(--card)] raymond:[--chart-surface:var(--window)]",
        loading && drawn && "opacity-50",
        className,
      )}
    >
      {(legend ?? series.length > 1) && (
        <Legend
          items={listed.map((each) => ({
            key: String(each.index),
            label: each.series.label,
            color: each.color,
            mark: each.mark,
          }))}
        />
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the pointer, the finger and the keys read the SVG inside, which is the image and takes the focus; they are caught here, around what recharts draws */}
      <div
        ref={plotRef}
        data-slot="chart-plot"
        className="relative min-h-0 flex-1 touch-pan-y select-none"
        onPointerDown={(event) => {
          if (event.pointerType !== "touch") return;
          const row = rowAt(event);
          if (row === null) {
            if (via === "touch") reading.read(null, "touch");
            return;
          }
          touching.current = true;
          reading.read(via === "touch" && index === row ? null : row, "touch");
        }}
        onPointerMove={(event) => {
          if (event.pointerType === "touch") {
            const row = touching.current ? rowAt(event) : null;
            if (row !== null) reading.read(row, "touch");
            return;
          }
          const row = rowAt(event);
          if (row !== null) reading.read(row, "pointer");
          else if (via === "pointer") reading.read(null, "pointer");
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch" && via === "pointer") {
            reading.read(null, "pointer");
          }
        }}
        onPointerUp={() => {
          touching.current = false;
        }}
        onPointerCancel={() => {
          touching.current = false;
        }}
        onKeyDown={(event) => {
          const next = keyTarget(event.key, index, count);
          if (next === undefined || (next === null && index === null)) return;
          event.preventDefault();
          reading.read(next, "keys");
        }}
        onFocus={(event) => {
          if (!isSurface(event.target) || index !== null || !drawn) return;
          if (focusVisible(event.target)) reading.read(count - 1, "keys");
        }}
        onBlur={(event) => {
          if (isSurface(event.target) && via === "keys") {
            reading.read(null, "keys");
          }
        }}
      >
        {placeholder ? (
          // Where the plot will be, between the value labels' column and the time axis.
          <DelayedSkeleton
            aria-hidden
            className="absolute flex items-end gap-0.5"
            style={{
              left: yAxisWidth,
              right: MARGIN.right,
              top: MARGIN.top,
              bottom: TIME_AXIS_HEIGHT,
            }}
          >
            {PLACEHOLDER.map((height) => (
              <Skeleton
                key={height}
                className="flex-1"
                style={{ height: `${height}%` }}
              />
            ))}
          </DelayedSkeleton>
        ) : (
          <ComposedChart
            responsive
            style={{ width: "100%", height: "100%" }}
            data={chartData}
            margin={MARGIN}
            barCategoryGap={0}
            barGap={0}
            accessibilityLayer={false}
            role="img"
            tabIndex={drawn ? 0 : undefined}
            aria-label={ariaLabel}
            aria-labelledby={labelledBy}
            aria-describedby={liveId}
            data-reading={via ?? undefined}
          >
            <defs>
              {bars.map((each) => (
                <Hatch
                  key={each.index}
                  id={`${id}-hatch-${each.index}`}
                  color={each.color}
                />
              ))}
            </defs>
            <PlotWell />
            <GridLines ticks={scale.ticks} label={axisLabel} />
            <TimeAxis ticks={ticks} text={tickText} measure={measure} />
            <PlotGeometry
              times={starts}
              bucketed={bucketed}
              onChange={setGeometry}
            />
            {index !== null && bars.length > 0 && bucketed && (
              <BandCueAt
                times={starts}
                bucketed={bucketed}
                index={index}
                via={via}
              />
            )}
            <XAxis
              dataKey={bucketed ? "i" : "t"}
              type={bucketed ? "category" : "number"}
              scale={bucketed ? "band" : "linear"}
              domain={
                bucketed
                  ? undefined
                  : [starts[0] ?? 0, starts[starts.length - 1] ?? 0]
              }
              height={TIME_AXIS_HEIGHT}
              tick={false}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              width={yAxisWidth}
              domain={[scale.low, scale.high]}
              ticks={scale.ticks}
              allowDataOverflow
              tick={false}
              tickLine={false}
              axisLine={false}
            />
            {bars.map((each) => (
              <Bar
                key={each.index}
                dataKey={`v${each.index}`}
                stackId={stack ? "bars" : undefined}
                isAnimationActive={false}
                activeBar={false}
                shape={(shape: BarShapeProps) => (
                  <BarShape
                    {...shape}
                    color={each.color}
                    hatch={`${id}-hatch-${each.index}`}
                    bucket={(row) => {
                      const left = geometry?.lefts[row];
                      const right = geometry?.rights[row];
                      return bucketed &&
                        left !== undefined &&
                        right !== undefined
                        ? { left, width: right - left }
                        : undefined;
                    }}
                    place={(row) => barPlace(row, each.index)}
                    partial={(row) => partial[row] === true}
                    value={(row) =>
                      rows.series[each.index]?.values[row] ?? null
                    }
                  />
                )}
              />
            ))}
            <ZIndexLayer zIndex={100}>
              <SeriesPathsAt
                series={paths.filter((each) => each.mark === "area")}
                partial={partial}
                times={starts}
                bucketed={bucketed}
              />
            </ZIndexLayer>
            <ZIndexLayer zIndex={400}>
              <SeriesPathsAt
                series={paths.filter((each) => each.mark === "line")}
                partial={partial}
                times={starts}
                bucketed={bucketed}
              />
            </ZIndexLayer>
            {index !== null && paths.length > 0 && (
              <>
                {bars.length === 0 && (
                  <ZIndexLayer zIndex={450}>
                    <LineCueAt
                      times={starts}
                      bucketed={bucketed}
                      index={index}
                      via={via}
                    />
                  </ZIndexLayer>
                )}
                <ZIndexLayer zIndex={500}>
                  <DotsAt
                    times={starts}
                    bucketed={bucketed}
                    index={index}
                    series={paths}
                  />
                </ZIndexLayer>
              </>
            )}
          </ComposedChart>
        )}
        {readout}
        {rows.empty && !loading && empty !== undefined && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center text-muted-foreground raymond:text-foreground">
            {empty}
          </div>
        )}
      </div>
      <DataTable
        name={name}
        head={[
          kind === "date" ? labels.date : labels.time,
          ...series.map((each) => each.label),
        ]}
        rows={starts.map((_, row) => [
          when(row),
          ...resolved.map((each) => valueAt(each, row)),
        ])}
      />
      <LiveRegion id={liveId} text={live} />
    </div>
  );
}

/** Whether a focus event's target is the chart's own SVG. */
const isSurface = (target: EventTarget) =>
  target instanceof SVGSVGElement &&
  target.classList.contains("recharts-surface");

/** Whether the focus came by keyboard: a click's focus reads nothing. */
function focusVisible(element: Element) {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/** The parts drawn inside the chart, each on the rows' geometry. */
function BandCueAt({
  times,
  bucketed,
  index,
  via,
}: {
  times: readonly number[];
  bucketed: boolean;
  index: number;
  via: Reading["via"];
}) {
  return (
    <BandCue
      geometry={useRowGeometry(times, bucketed)}
      index={index}
      via={via}
    />
  );
}

function LineCueAt({
  times,
  bucketed,
  index,
  via,
}: {
  times: readonly number[];
  bucketed: boolean;
  index: number;
  via: Reading["via"];
}) {
  return (
    <LineCue
      geometry={useRowGeometry(times, bucketed)}
      index={index}
      via={via}
      bucketed={bucketed}
    />
  );
}

function SeriesPathsAt({
  series,
  partial,
  times,
  bucketed,
}: {
  series: readonly PathSeries[];
  partial: readonly boolean[];
  times: readonly number[];
  bucketed: boolean;
}) {
  const geometry = useRowGeometry(times, bucketed);
  if (series.length === 0) return null;
  return (
    <SeriesPaths
      series={series}
      partial={partial}
      geometry={geometry}
      bucketed={bucketed}
    />
  );
}

function DotsAt({
  times,
  bucketed,
  index,
  series,
}: {
  times: readonly number[];
  bucketed: boolean;
  index: number;
  series: readonly PathSeries[];
}) {
  const geometry = useRowGeometry(times, bucketed);
  const x = geometry?.xs[index];
  if (!geometry || x === undefined) return null;
  return (
    <>
      {series.map((each) => {
        const span = each.spans[index];
        if (!span) return null;
        return (
          <ActiveDot
            key={each.key}
            x={x}
            y={geometry.y(span[1])}
            color={each.color}
          />
        );
      })}
    </>
  );
}
