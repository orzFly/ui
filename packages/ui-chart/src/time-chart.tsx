import "#base/chart.css";
import "#look/chart.css";
import "#base/time-chart.css";
import "#look/time-chart.css";
import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import {
  formatTimestamp,
  formatTimestampRange,
  type TimestampValue,
} from "@orz/ui/components/timestamp";
import { mergeRefs } from "@orz/ui/lib/utils";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import * as React from "react";
import { Bar, ComposedChart, XAxis, YAxis, ZIndexLayer } from "recharts";
import { BarShape, type BarShapeProps } from "./lib/bar-shape.tsx";
import { weekStartOf } from "./lib/calendar.ts";
import { seriesColors } from "./lib/color.ts";
import { ActiveDot, BandCue, LineCue } from "./lib/cues.tsx";
import {
  defaultValueWriter,
  rowTime,
  SELECTION_LABELS,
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
import {
  type Held,
  type SpanSelection,
  selectionText,
  useLinkedReading,
  useSelection,
} from "./lib/link.ts";
import { MarksContext } from "./lib/marks-context.ts";
import { textMeasurer, useFontsLoaded } from "./lib/measure.ts";
import {
  bandAt,
  nearestAt,
  onPlot,
  useReading,
  useReadingInput,
} from "./lib/reading.tsx";
import {
  READOUT_EDGE,
  ReadoutBox,
  ReadoutRows,
  ReadoutSpan,
  roomAbove,
} from "./lib/readout.tsx";
import { resolveRows } from "./lib/rows.ts";
import { niceScale } from "./lib/scale.ts";
import { type Point, useSelecting } from "./lib/selecting.ts";
import {
  DayBand,
  DayStub,
  DayWash,
  SelectionEdge,
  SelectionGround,
} from "./lib/span-marks.tsx";
import {
  type ActiveSpan,
  rowHolding,
  rowSpans,
  rowsIn,
  type Span,
  wholeOf,
} from "./lib/spans.ts";
import { type PathSeries, SeriesPaths } from "./lib/step-series.tsx";
import { DataTable, LiveRegion } from "./lib/table.tsx";
import { useSteadyOptions } from "./lib/time-options.ts";
import { bucketTicks, sampleTicks, type TimeTick } from "./lib/time-ticks.ts";
import type {
  AnyMark,
  Mark,
  Named,
  NumericKeys,
  RootProps,
  SeriesColor,
} from "./lib/types.ts";
import { partClass } from "./names.ts";

export type { ChartLink, SpanSelection } from "./lib/link.ts";
export type { ActiveSpan, TimeSpan } from "./lib/spans.ts";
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

/** The fill between two of the row's values: what is left between two lines, or a range. */
export interface TimeChartBand<Row> {
  /** The row's field that holds the band's own value, for the readout and the table. */
  key: NumericKeys<Row>;
  /** Its name in the legend, the readout and the table. */
  label: string;
  mark: "band";
  /**
   * The two fields it lies between, whichever is the higher. It has no edge of its own, so draw
   * each of them as a line. It breaks where either is not known, and never stacks.
   */
  between: readonly [NumericKeys<Row>, NumericKeys<Row>];
  /** Default the curve of the series that draws either field, so its edges are that line's. */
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
  /** Said to a screen reader as a stretch is selected. Default `` (span) => `Selected ${span}` ``. */
  selected: (span: string) => string;
  /** The same as it is cleared. Default `Selection cleared`. */
  cleared: string;
}

const LABELS: TimeChartLabels = {
  ...VALUE_LABELS,
  ...SELECTION_LABELS,
  date: "Date",
  time: "Time",
};

/**
 * With `onSelectedChange` a reader selects a stretch of time on the chart, whole buckets of it, by a
 * drag, a click, a finger held or the keys, and the focus lands on a slider in place of an image.
 */
export type TimeChartProps<Row extends TimeChartRow> = RootProps &
  Named &
  Held & {
    data: readonly Row[];
    series: readonly (TimeChartSeries<Row> | TimeChartBand<Row>)[];
    /**
     * Stacks the bars, and the areas, in the series' order, the first at the bottom. Lines and
     * bands never stack.
     */
    stack?: boolean;
    /** The value axis's top, such as a percentage's 100; by default a round number past the data. */
    max?: number;
    /**
     * The value axis's bottom; by default 0, or a round number below the lowest value where one
     * is negative. `"auto"` is for lines whose values are large and change by little: the axis
     * starts at the gridline under the lowest value, and still at 0 where that is hardly nearer,
     * or where a series is a bar or an area, which are read by their height. A number is taken
     * as it is, and cuts off what lies under it, a bar's or an area's foot too: their heights
     * are then no longer in proportion.
     */
    min?: number | "auto";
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
    // A method, whose parameters are checked both ways: a function written for a
    // `TimeChartSeries`, before there were bands, is still taken.
    formatValue?(
      value: number,
      series?: TimeChartSeries<Row> | TimeChartBand<Row>,
    ): string;
    /**
     * The row read is to change, by pointer, finger or keys on this chart; with `active` given, the
     * chart only asks, and draws what `active` says.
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
/** How far a touch readout stands over the plot. */
const READOUT_CLEAR = 8;
/** The placeholder's bars, their heights in percent. */
const PLACEHOLDER = [46, 64, 52, 78, 58, 70, 40, 62, 84, 56, 68, 50, 74, 60];

interface Resolved<Row> {
  series: TimeChartSeries<Row> | TimeChartBand<Row>;
  /** Its place in `series`. */
  index: number;
  color: string;
  mark: AnyMark;
}

/**
 * Values over time, in the theme's series colours: each series as bars, a line, an area or the
 * band between two others, bars and areas stacked if asked. A row is a bucket of time or a
 * sample; a bucket still counting is outlined and hatched. A pointer over a bucket, a finger on
 * it or the arrow keys read it in a readout, and a screen reader reads every value in a table.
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
  min,
  axisWidth,
  legend,
  formatValue,
  link,
  active,
  onActiveChange,
  selected: given,
  onSelectedChange,
  loading = false,
  empty,
  labels: wording,
  className,
  ref,
  ...props
}: TimeChartProps<Row>) {
  const options = useSteadyOptions();
  const labels = { ...LABELS, ...wording };
  const {
    partial: partialText,
    missing: missingText,
    date: dateText,
    time: timeText,
  } = labels;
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
  const { resolved, listed, bars, paths } = React.useMemo(() => {
    const resolved: Resolved<Row>[] = series.map((each, index) => ({
      series: each,
      index,
      color: colors[index] as string,
      mark: each.mark ?? "bar",
    }));
    const paths: PathSeries[] = resolved
      .filter((each) => each.mark !== "bar")
      .map((each) => ({
        key: each.series.key,
        color: each.color,
        mark: each.mark as PathSeries["mark"],
        step: curveOf(each.series, series) === "step",
        stacked: stack && each.mark === "area",
        spans: rows.series[each.index]?.spans ?? [],
      }));
    return {
      resolved,
      // A stack reads from the top down, as it is drawn.
      listed: stack ? [...resolved].reverse() : resolved,
      bars: resolved.filter((each) => each.mark === "bar"),
      paths,
    };
  }, [series, colors, stack, rows]);

  const plainNumber = React.useMemo(
    () => defaultValueWriter(options.locale),
    [options.locale],
  );
  const valueAt = React.useCallback(
    (each: Resolved<Row>, row: number) =>
      valueText(
        rows.series[each.index]?.values[row] ?? null,
        rows.partial[row] === true,
        (value) =>
          formatValue ? formatValue(value, each.series) : plainNumber(value),
        { partial: partialText, missing: missingText },
      ),
    [rows, formatValue, plainNumber, partialText, missingText],
  );
  const when = React.useCallback(
    (row: number) =>
      rowTime(rows.starts[row] as number, rows.ends[row], kind, options),
    [rows, kind, options],
  );

  const minGiven = min !== undefined;
  const foot =
    typeof min === "number" && Number.isFinite(min) ? min : undefined;
  const fromData =
    min === "auto" &&
    resolved.every((each) => each.mark === "line" || each.mark === "band");
  const scale = React.useMemo(
    () =>
      rows.empty
        ? { ticks: [foot ?? 0], low: foot ?? 0, high: (foot ?? 0) + 1 }
        : niceScale(rows.min, rows.max, {
            integer: rows.integer,
            top: max,
            bottom: fromData ? "auto" : foot,
          }),
    [rows, foot, max, fromData],
  );
  const axisLabel = React.useCallback(
    (value: number) =>
      formatValue
        ? formatValue(value)
        : plainNumber(value, minGiven ? "exact" : true),
    [formatValue, plainNumber, minGiven],
  );
  const axisText = scale.ticks.map(axisLabel);
  // Measured once the root is there to measure in; until then, a guess by characters.
  const [measuredAxis, setMeasuredAxis] = React.useState(
    () => Math.max(3, ...axisText.map((text) => text.length)) * 7,
  );
  const axisKey = axisText.join("\n");
  const fonts = useFontsLoaded();
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again once a font lands
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = textMeasurer(root);
    // The labels' figures are tabular, which a canvas does not measure: a 1 is as wide as a 0.
    // From 0 a label has one 1 at most, and its side bearing covers that.
    const labels = minGiven ? axisKey.replace(/\d/g, "0") : axisKey;
    const widest = Math.max(measure("000"), ...labels.split("\n").map(measure));
    setMeasuredAxis(Math.ceil(widest));
  }, [axisKey, fonts, minGiven]);
  const yAxisWidth = axisWidth ?? measuredAxis + LABEL_GAP;

  const spans = React.useMemo(
    () => rowSpans(starts, ends, bucketed),
    [starts, ends, bucketed],
  );
  const selection = useSelection(
    link,
    { selected: given, onSelectedChange } as SpanSelection,
    wholeOf(spans) !== null,
  );
  const alone = useReading({ active, onActiveChange, count });
  const linked = useLinkedReading({
    selection,
    count,
    // Another chart's bucket is read where its middle is; a heatmap's day only in a bucket that
    // holds all of it, as a day of hours is no one hour's to read.
    rowOf: ({ start, end, at }) => {
      const row = rowHolding(at ?? start, spans);
      return row === null || (at === undefined && end > (spans[row] as Span)[1])
        ? null
        : row;
    },
    activeAt: (row): ActiveSpan<number> => {
      const [start, end] = spans[row] as Span;
      const at = bucketed ? (start + end) / 2 : (starts[row] as number);
      return { start, end, at };
    },
    onActiveChange,
  });
  const reading = link ? linked : alone;
  const { index, via } = reading;
  const pointed = link ? selection.active : null;
  const day = pointed !== null && pointed.at === undefined ? pointed : null;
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
  const { draft, selectable } = selection;
  const shown = draft ?? selection.selected;
  // The rows' own times, whole: what is selected lies on them, or on a chart's of another grain.
  const spanText = (span: Span) => {
    const [first, last] = rowsIn(span, spans) ?? [];
    if (first === undefined || last === undefined) return "";
    const from = starts[first] as number;
    if (bucketed)
      return formatTimestampRange(
        from,
        ends[last] ?? from,
        kind === "date" ? "date" : "datetime",
        options,
      );
    const to = starts[last] as number;
    return first === last
      ? formatTimestamp(from, "datetime", options)
      : formatTimestampRange(from, to, "datetime", options);
  };

  // The pointer and the finger find a row by the plot's place in the element they land on, a drag
  // the nearest one wherever it goes.
  const rowNear = (point: Point) => {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box || !geometry || count === 0) return null;
    const x = point.clientX - box.left;
    return bucketed
      ? bandAt(x, geometry.plot.x, geometry.plot.width, count)
      : nearestAt(x, geometry.xs);
  };
  const rowAt = (point: Point) => {
    const box = plotRef.current?.getBoundingClientRect();
    return box &&
      geometry &&
      onPlot(point.clientX - box.left, point.clientY - box.top, geometry.plot)
      ? rowNear(point)
      : null;
  };
  const selecting = useSelecting({
    selection,
    spans,
    layout: "row",
    reading,
    rowAt,
    rowNear,
    ref: plotRef,
  });
  const input = useReadingInput({
    reading,
    count,
    rowAt,
    focusable: isSurface,
    plotRef,
    selecting,
  });

  const readoutRef = React.useRef<HTMLDivElement>(null);
  const [readoutWidth, setReadoutWidth] = React.useState(0);
  // Where a touch readout's top may go at the highest, from the plot's: undefined where it clears.
  const [readoutTop, setReadoutTop] = React.useState<number>();
  React.useLayoutEffect(() => {
    const box = readoutRef.current;
    if (!box) return;
    setReadoutWidth(box.offsetWidth);
    const above = via === "touch" ? roomAbove(plotRef.current) : Infinity;
    setReadoutTop(
      box.offsetHeight + READOUT_CLEAR > above
        ? READOUT_EDGE - above
        : undefined,
    );
  });
  let readout: React.ReactNode = null;
  const x = index === null ? undefined : geometry?.xs[index];
  if (index !== null && geometry && x !== undefined) {
    const room = geometry.plot.x + geometry.plot.width + MARGIN.right;
    const style: React.CSSProperties = {};
    if (via === "touch") {
      // Over the chart's top edge, clear of the finger, or as near to it as what the chart stands in
      // leaves in sight: a card cuts off what stands past its edge.
      style.left = Math.max(
        0,
        Math.min(room - readoutWidth, x - readoutWidth / 2),
      );
      if (readoutTop === undefined)
        style.bottom = `calc(100% + ${READOUT_CLEAR}px)`;
      else style.top = readoutTop;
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
        {draft === null ? (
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
        ) : (
          <ReadoutSpan>{spanText(draft)}</ReadoutSpan>
        )}
      </ReadoutBox>
    );
  }

  const rowText = (row: number) =>
    `${when(row)}: ${listed
      .map((each) => `${each.series.label} ${valueAt(each, row)}`)
      .join(", ")}`;
  // A slider says itself what is read, and the live region what is selected. Of linked charts only
  // the one the reader is on says anything.
  const live = selectable
    ? selectionText(selection, spanText, labels)
    : index === null || (link && via === null)
      ? ""
      : rowText(index);
  const now = index ?? count - 1;
  const nowText = selectable ? rowText(now) : null;
  const drawn = count > 0;
  const placeholder = loading && !drawn;

  const marks = React.useMemo(
    () => ({
      index,
      via,
      cue: day === null,
      day: day && ([day.start, day.end] as const),
      selected: shown,
      slider: nowText === null ? null : { now, max: count - 1, text: nowText },
    }),
    [index, via, day, shown, now, nowText, count],
  );
  // recharts' tree and the table are kept from one step of a pointer to the next: a year of hours
  // is thousands of elements, and what a step changes is the marks over them, which read
  // `MarksContext`. Whatever they are drawn from is held above by what it comes from.
  // biome-ignore lint/correctness/useExhaustiveDependencies: labels are measured again once a font lands
  const chart = React.useMemo(() => {
    // Each row's index and time, and each bar's value by its series' place: what recharts lays
    // the bars out from.
    const chartData = starts.map((time, row) => {
      const entry: Record<string, number | null> = { i: row, t: time };
      for (const each of bars)
        entry[`v${each.index}`] = rows.series[each.index]?.values[row] ?? null;
      return entry;
    });
    // Where each bar sits in its stack: the top one rounds, one on another leaves a gap below.
    const barPlace = (row: number, place: number) => {
      if (!stack) return { top: true, onAnother: false };
      const drawn = bars.filter(
        (each) => (rows.series[each.index]?.values[row] ?? 0) !== 0,
      );
      const at = drawn.findIndex((each) => each.index === place);
      return { top: at === drawn.length - 1, onAnother: at > 0 };
    };
    const tickText = (tick: TimeTick) =>
      tickTime(tick.time, kind, tick.dayStart, options);
    const measure = (text: string) =>
      rootRef.current ? textMeasurer(rootRef.current)(text) : text.length * 7;
    const cut = !rows.empty && rows.min < scale.low;
    const bands = paths.filter((each) => each.mark === "band");
    return (
      <ComposedChart
        responsive
        style={{ width: "100%", height: "100%" }}
        data={chartData}
        margin={MARGIN}
        barCategoryGap={0}
        barGap={0}
        accessibilityLayer={false}
        role={selectable ? "slider" : "img"}
        tabIndex={drawn ? 0 : undefined}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-describedby={selectable ? undefined : liveId}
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
        <SurfaceState plotRef={plotRef} />
        <GridLines ticks={scale.ticks} label={axisLabel} />
        <TimeAxis ticks={ticks} text={tickText} measure={measure} />
        <PlotGeometry
          times={starts}
          bucketed={bucketed}
          onChange={setGeometry}
        />
        <SelectionGround times={starts} bucketed={bucketed} spans={spans} />
        <DayBand times={starts} bucketed={bucketed} spans={spans} />
        {bars.length > 0 && bucketed && (
          <BandCueAt times={starts} bucketed={bucketed} />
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
                  return bucketed && left !== undefined && right !== undefined
                    ? { left, width: right - left }
                    : undefined;
                }}
                place={(row) => barPlace(row, each.index)}
                partial={(row) => partial[row] === true}
                value={(row) => rows.series[each.index]?.values[row] ?? null}
              />
            )}
          />
        ))}
        <ZIndexLayer zIndex={100}>
          <SeriesPathsAt
            cut={cut ? `${id}-cut-areas` : undefined}
            series={paths.filter((each) => each.mark === "area")}
            partial={partial}
            times={starts}
            bucketed={bucketed}
          />
        </ZIndexLayer>
        {/* Over the areas, which are opaque in a stack, and under every line. */}
        {bands.length > 0 && (
          <ZIndexLayer zIndex={150}>
            <SeriesPathsAt
              cut={cut ? `${id}-cut-bands` : undefined}
              series={bands}
              partial={partial}
              times={starts}
              bucketed={bucketed}
            />
          </ZIndexLayer>
        )}
        <ZIndexLayer zIndex={400}>
          <SeriesPathsAt
            cut={cut ? `${id}-cut-lines` : undefined}
            series={paths.filter((each) => each.mark === "line")}
            partial={partial}
            times={starts}
            bucketed={bucketed}
          />
        </ZIndexLayer>
        {paths.some((each) => each.stacked) && (
          <ZIndexLayer zIndex={160}>
            <DayWash times={starts} bucketed={bucketed} spans={spans} />
          </ZIndexLayer>
        )}
        <ZIndexLayer zIndex={440}>
          <SelectionEdge times={starts} bucketed={bucketed} spans={spans} />
          <DayStub times={starts} bucketed={bucketed} spans={spans} />
        </ZIndexLayer>
        {paths.length > 0 && bars.length === 0 && (
          <ZIndexLayer zIndex={450}>
            <LineCueAt times={starts} bucketed={bucketed} />
          </ZIndexLayer>
        )}
        {paths.length > 0 && (
          <ZIndexLayer zIndex={500}>
            <DotsAt
              times={starts}
              bucketed={bucketed}
              series={paths.filter((each) => each.mark !== "band")}
              low={scale.low}
            />
          </ZIndexLayer>
        )}
      </ComposedChart>
    );
  }, [
    ariaLabel,
    axisLabel,
    bars,
    bucketed,
    drawn,
    fonts,
    geometry,
    id,
    kind,
    labelledBy,
    liveId,
    options,
    partial,
    paths,
    rows,
    scale,
    selectable,
    spans,
    stack,
    starts,
    ticks,
    yAxisWidth,
  ]);
  const table = React.useMemo(
    () => (
      <DataTable
        name={
          labelledBy === undefined ? { label: ariaLabel ?? "" } : { labelledBy }
        }
        head={[
          kind === "date" ? dateText : timeText,
          ...resolved.map((each) => each.series.label),
        ]}
        rows={starts.map((_, row) => [
          when(row),
          ...resolved.map((each) => valueAt(each, row)),
        ])}
      />
    ),
    [
      ariaLabel,
      dateText,
      kind,
      labelledBy,
      resolved,
      starts,
      timeText,
      valueAt,
      when,
    ],
  );

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is a form's group, and would disable what it holds with it
    <div
      ref={merged}
      data-slot={slotOf("time-chart")}
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-busy={loading || undefined}
      data-faded={loading && drawn ? "" : undefined}
      {...props}
      className={clsx(partClass("time-chart"), className)}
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
      {/* The pointer, the finger and the keys read the SVG inside, which is the image and takes
          the focus; they are caught here, around what recharts draws. */}
      <div
        ref={plotRef}
        data-slot={slotOf("chart-plot")}
        className={partClass("chart-plot")}
        {...input}
      >
        {placeholder ? (
          // Where the plot will be, between the value labels' column and the time axis.
          <DelayedSkeleton
            aria-hidden
            className={partClass("time-chart-placeholder")}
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
                className={partClass("time-chart-placeholder-bar")}
                style={{ height: `${height}%` }}
              />
            ))}
          </DelayedSkeleton>
        ) : (
          <MarksContext value={marks}>{chart}</MarksContext>
        )}
        {readout}
        {rows.empty && !loading && empty !== undefined && (
          <div
            data-slot={slotOf("chart-empty")}
            className={partClass("chart-empty")}
          >
            {empty}
          </div>
        )}
      </div>
      {table}
      <LiveRegion id={liveId} text={live} />
    </div>
  );
}

/** A band's curve is its own, or that of the series its edges are drawn by. */
function curveOf<Row>(
  each: Resolved<Row>["series"],
  series: readonly Resolved<Row>["series"][],
) {
  if (each.mark !== "band" || each.curve !== undefined) return each.curve;
  return series.find(
    (other) => other.curve !== undefined && each.between.includes(other.key),
  )?.curve;
}

/** Whether a focus event's target is the chart's own SVG. */
const isSurface = (target: EventTarget) =>
  target instanceof SVGSVGElement &&
  target.classList.contains("recharts-surface");

/**
 * What the reading writes on the SVG, which recharts draws and which keeps the attributes it was
 * drawn with.
 */
function SurfaceState({
  plotRef,
}: {
  plotRef: React.RefObject<HTMLElement | null>;
}) {
  const { via, slider } = React.useContext(MarksContext);
  React.useLayoutEffect(() => {
    const svg = plotRef.current?.querySelector(".recharts-surface");
    for (const [name, value] of [
      ["data-reading", via],
      // From 0: Orca says how far along it is as a share of the most, of which 1 would be too much.
      ["aria-valuemin", slider && 0],
      ["aria-valuemax", slider?.max],
      ["aria-valuenow", slider?.now],
      ["aria-valuetext", slider?.text],
    ] as const) {
      if (value === null || value === undefined) svg?.removeAttribute(name);
      else svg?.setAttribute(name, String(value));
    }
  }, [plotRef, via, slider]);
  return null;
}

/** The parts drawn inside the chart, each on the rows' geometry. */
interface AtRows {
  times: readonly number[];
  bucketed: boolean;
}

function BandCueAt({ times, bucketed }: AtRows) {
  const geometry = useRowGeometry(times, bucketed);
  const { index, cue } = React.useContext(MarksContext);
  return index !== null && cue && <BandCue geometry={geometry} index={index} />;
}

function LineCueAt({ times, bucketed }: AtRows) {
  const geometry = useRowGeometry(times, bucketed);
  const { index, cue } = React.useContext(MarksContext);
  return index !== null && cue && <LineCue geometry={geometry} index={index} />;
}

function SeriesPathsAt({
  series,
  partial,
  times,
  bucketed,
  cut,
}: AtRows & {
  series: readonly PathSeries[];
  partial: readonly boolean[];
  cut?: string;
}) {
  const geometry = useRowGeometry(times, bucketed);
  if (series.length === 0) return null;
  return (
    <SeriesPaths
      series={series}
      partial={partial}
      geometry={geometry}
      bucketed={bucketed}
      cut={cut}
    />
  );
}

function DotsAt({
  times,
  bucketed,
  series,
  low,
}: AtRows & {
  series: readonly PathSeries[];
  /** The value axis's bottom: a point under it is off the plot. */
  low: number;
}) {
  const geometry = useRowGeometry(times, bucketed);
  const { index } = React.useContext(MarksContext);
  const x = index === null ? undefined : geometry?.xs[index];
  if (index === null || !geometry || x === undefined) return null;
  return (
    <>
      {series.map((each) => {
        const span = each.spans[index];
        if (!span || span[1] < low) return null;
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
