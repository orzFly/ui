import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { useTimestampOptions } from "@orz/ui/components/timestamp";
import { cn, mergeRefs } from "@orz/ui/lib/utils";
import * as React from "react";
import {
  Bar,
  BarChart,
  usePlotArea,
  useXAxisScale,
  XAxis,
  YAxis,
} from "recharts";
import { seriesColor } from "./lib/color.ts";
import { RowCue } from "./lib/cues.tsx";
import { defaultValueWriter, VALUE_LABELS, valueText } from "./lib/format.ts";
import { PlotBoxReport } from "./lib/geometry.tsx";
import { fitText, textMeasurer, useFontsLoaded } from "./lib/measure.ts";
import {
  bandAt,
  type PlotBox,
  useReading,
  useReadingInput,
  type Via,
} from "./lib/reading.tsx";
import { fieldValue } from "./lib/rows.ts";
import { DataTable, LiveRegion } from "./lib/table.tsx";
import type {
  Named,
  NumericKeys,
  RootProps,
  SeriesColor,
  StringKeys,
} from "./lib/types.ts";
import { PlotWell } from "./lib/well.tsx";

export type { ChartColor, SeriesColor } from "./lib/types.ts";

export type CategoryChartProps<Row> = RootProps &
  Named & {
    data: readonly Row[];
    /** The row's field that holds the category's name. */
    category: StringKeys<Row>;
    /** The row's field that holds its value. */
    value: NumericKeys<Row>;
    /** The table's header over the values, such as "Members". */
    label: string;
    /** Default `1`. */
    color?: SeriesColor;
    /** The value a bar fills the bars' room at; by default the largest. */
    max?: number;
    formatValue?: (value: number) => string;
    /** The index of the row read, `null` for none. Given, the reading is the app's. */
    active?: number | null;
    /** The row read is to change; with `active` given, the chart only asks. */
    onActiveChange?: (active: number | null) => void;
    /** The data is on its way: rows are drawn faded and `aria-busy`, no rows as a placeholder. */
    loading?: boolean;
    /** Centred where there are no rows. */
    empty?: React.ReactNode;
    /** A value not known. Default `No data`. */
    labels?: Partial<{ missing: string }>;
  };

/** A bar takes this share of its row; the rest parts it from the next. */
const ROW_GAP = "28%";
/** The widest the names' column grows, as a share of the chart. */
const NAMES_SHARE = 0.4;
/** The room between a name and its bar, and a bar's end and its value. */
const NAME_GAP = 8;
const VALUE_GAP = 6;
/** The rows a placeholder or the empty words stand in. */
const PLACEHOLDER_ROWS = 3;

/** The far corners of a bar, the chip's radius held to 2px. */
const ROUNDED =
  "[clip-path:inset(0_round_0_min(var(--radius-chip),2px)_min(var(--radius-chip),2px)_0)]";

/**
 * A value across categories, one row a category, its bar from the names' column and its value
 * written at the bar's end, for counts with no common limit where what is compared is which
 * is more. The rows are drawn in the order given. A pointer, a finger or the arrow keys read a
 * row; the value is written already, so there is no readout.
 *
 * Its height is its rows', each a line and 0.75rem; on the server it draws its frame and table,
 * and recharts draws the bars once it has measured.
 */
export function CategoryChart<Row>({
  "aria-label": ariaLabel,
  "aria-labelledby": labelledBy,
  data,
  category,
  value,
  label,
  color,
  max,
  formatValue,
  active,
  onActiveChange,
  loading = false,
  empty,
  labels: wording,
  className,
  style,
  ref,
  ...props
}: CategoryChartProps<Row>) {
  const options = useTimestampOptions();
  const labels = { ...VALUE_LABELS, ...wording };
  const id = React.useId().replace(/[^\w-]/g, "");
  const liveId = `${id}-live`;
  const rootRef = React.useRef<HTMLDivElement>(null);
  const plotRef = React.useRef<HTMLDivElement>(null);
  const merged = React.useMemo(() => mergeRefs(rootRef, ref), [ref]);

  const count = data.length;
  const names = data.map((row) => String(row[category] ?? ""));
  const values = data.map((row) => fieldValue(row as object, value));
  const plainNumber = React.useMemo(
    () => defaultValueWriter(options.locale),
    [options.locale],
  );
  const write = formatValue ?? ((each: number) => plainNumber(each));
  const texts = values.map((each) => valueText(each, false, write, labels));
  const top = max ?? (Math.max(0, ...values.map((each) => each ?? 0)) || 1);
  const fill = seriesColor(color ?? 1, 0);

  // The values' lane: the longest bar stops where its value still fits in the bars' room.
  const [lane, setLane] = React.useState(
    () => VALUE_GAP + Math.max(0, ...texts.map((text) => text.length)) * 8,
  );
  const textsKey = texts.join("\n");
  // The names are measured as each render draws them, which a font's landing asks for.
  const fonts = useFontsLoaded();
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again once a font lands
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = textMeasurer(root, 600);
    setLane(
      Math.ceil(
        VALUE_GAP + Math.max(0, ...textsKey.split("\n").map(measure)) + 2,
      ),
    );
  }, [textsKey, fonts]);

  const reading = useReading({ active, onActiveChange, count });
  const { index, via } = reading;
  const [plot, setPlot] = React.useState<PlotBox | null>(null);
  const rowAt = (event: React.PointerEvent) => {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box || !plot || count === 0) return null;
    const y = event.clientY - box.top;
    const x = event.clientX - box.left;
    if (y < plot.y || y > plot.y + plot.height || x < 0 || x > box.width) {
      return null;
    }
    return bandAt(y, plot.y, plot.height, count);
  };
  const input = useReadingInput({
    reading,
    count,
    layout: "column",
    rowAt,
    focusable: isSurface,
    plotRef,
  });
  const measure = (text: string) =>
    rootRef.current ? textMeasurer(rootRef.current)(text) : text.length * 7;
  // The names' column: as wide as the widest name, at most 40% of the chart, a longer name cut.
  // The chart's width is the plot's and its two columns', whatever the names take of it.
  const chartWidth = plot ? plot.x + plot.width + lane : undefined;
  const room =
    chartWidth === undefined ? Infinity : chartWidth * NAMES_SHARE - NAME_GAP;
  const shown = names.map((each) => fitText(each, room, measure));
  const namesWidth = Math.ceil(Math.max(0, ...shown.map(measure))) + NAME_GAP;

  const chartData = React.useMemo(
    () => data.map((row, i) => ({ i, v: fieldValue(row as object, value) })),
    [data, value],
  );
  const live = index === null ? "" : `${names[index]}: ${texts[index] ?? ""}`;
  const name =
    labelledBy === undefined ? { label: ariaLabel ?? "" } : { labelledBy };
  const drawn = count > 0;
  const rows = drawn ? count : PLACEHOLDER_ROWS;

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is a form's group, and would disable what it holds with it
    <div
      ref={merged}
      data-slot="category-chart"
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      aria-busy={loading || undefined}
      {...props}
      className={cn("text-ui-xs", loading && drawn && "opacity-50", className)}
      // A row a line and 0.75rem, in the style's own type.
      style={{ height: `calc(${rows} * (1lh + 0.75rem))`, ...style }}
    >
      {/* The pointer, the finger and the keys read the SVG inside, which is the image and takes
          the focus; they are caught here, around what recharts draws. */}
      <div
        ref={plotRef}
        data-slot="chart-plot"
        className="relative size-full touch-pan-y select-none"
        {...input}
      >
        {loading && !drawn ? (
          <DelayedSkeleton
            aria-hidden
            className="absolute inset-0 grid grid-rows-3 gap-[28%] py-[2%]"
          >
            {[62, 44, 30].map((width) => (
              <Skeleton key={width} style={{ width: `${width}%` }} />
            ))}
          </DelayedSkeleton>
        ) : (
          <BarChart
            responsive
            style={{ width: "100%", height: "100%" }}
            data={chartData}
            layout="vertical"
            margin={{ top: 0, right: lane, bottom: 0, left: 0 }}
            barCategoryGap={ROW_GAP}
            accessibilityLayer={false}
            role="img"
            tabIndex={drawn ? 0 : undefined}
            aria-label={ariaLabel}
            aria-labelledby={labelledBy}
            aria-describedby={liveId}
            data-reading={via ?? undefined}
          >
            <PlotWell extend={lane} />
            <PlotBoxReport onChange={setPlot} />
            {index !== null && (
              <RowCueAt index={index} count={count} lane={lane} via={via} />
            )}
            <XAxis type="number" hide domain={[0, top]} allowDataOverflow />
            <YAxis
              type="category"
              dataKey="i"
              width={namesWidth}
              interval={0}
              tickLine={false}
              axisLine={false}
              tickSize={0}
              tickMargin={NAME_GAP}
              tick={(tick: NameTickProps) => (
                <NameTick
                  {...tick}
                  names={shown}
                  index={index}
                  via={via}
                  measure={measure}
                />
              )}
            />
            <Bar
              dataKey="v"
              isAnimationActive={false}
              activeBar={false}
              shape={(shape: CategoryBarProps) => (
                <CategoryBar {...shape} color={fill} values={values} />
              )}
            />
            <ValueLabels values={values} texts={texts} />
          </BarChart>
        )}
        {!drawn && !loading && empty !== undefined && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center text-muted-foreground raymond:text-foreground">
            {empty}
          </div>
        )}
      </div>
      <DataTable
        name={name}
        head={["", label]}
        rows={names.map((each, i) => [each, texts[i] ?? ""])}
      />
      <LiveRegion id={liveId} text={live} />
    </div>
  );
}

/** Whether a focus event's target is the chart's own SVG. */
const isSurface = (target: EventTarget) =>
  target instanceof SVGSVGElement &&
  target.classList.contains("recharts-surface");

interface NameTickProps {
  x?: number | string;
  y?: number | string;
  payload?: { value?: unknown };
}

/**
 * A category's name, as cut to its column, right-aligned against its bar, muted, in the ink
 * while its row is read. Under raymond, read by a pointer, it is a list's selection, in the
 * name's cell alone.
 */
function NameTick({
  x = 0,
  y = 0,
  payload,
  names,
  index,
  via,
  measure,
}: NameTickProps & {
  names: readonly string[];
  index: number | null;
  via: Via | null;
  measure: (text: string) => number;
}) {
  const row = Number(payload?.value);
  const text = names[row] ?? "";
  const read = index === row;
  const selected = read && via !== "keys" && via !== null;
  const right = Number(x);
  const middle = Number(y);
  const span = measure(text);
  return (
    <g>
      {selected && (
        <rect
          aria-hidden
          x={Math.round(right - span) - 2.5}
          y={Math.round(middle) - 7.5}
          width={Math.round(span) + 4}
          height={15}
          className="hidden raymond:inline raymond:fill-primary"
        />
      )}
      <text
        x={right}
        y={middle}
        dy="0.35em"
        textAnchor="end"
        className={cn(
          "raymond:fill-foreground",
          read ? "fill-foreground" : "fill-muted-foreground",
          selected && "raymond:fill-primary-foreground",
        )}
      >
        {text}
      </text>
    </g>
  );
}

interface CategoryBarProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: { i?: number };
}

/** A bar from the names' column, its far corners round; 0 a 2px stub, a value not known none. */
function CategoryBar({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  payload,
  color,
  values,
}: CategoryBarProps & { color: string; values: readonly (number | null)[] }) {
  const known = payload?.i === undefined ? null : values[payload.i];
  if (known === null || known === undefined) return null;
  return (
    <rect
      x={x}
      y={y}
      width={known === 0 ? 2 : Math.max(2, width)}
      height={height}
      style={{ "--series": color } as React.CSSProperties}
      className={`fill-(--series) forced-color-adjust-none ${ROUNDED} raymond:[clip-path:none] raymond:stroke-foreground raymond:[shape-rendering:crispEdges]`}
    />
  );
}

/** Each value 6px past its bar's end, in the values' lane, in the ink. */
function ValueLabels({
  values,
  texts,
}: {
  values: readonly (number | null)[];
  texts: readonly string[];
}) {
  const plot = usePlotArea();
  const x = useXAxisScale();
  if (!plot || !x) return null;
  const band = plot.height / Math.max(1, values.length);
  return (
    <g aria-hidden className="pointer-events-none">
      {texts.map((text, i) => {
        const known = values[i] ?? null;
        const end =
          known === null ? plot.x : Math.max(plot.x + 2, x(known) ?? plot.x);
        return (
          <text
            // biome-ignore lint/suspicious/noArrayIndexKey: a row's place is its identity
            key={i}
            x={end + VALUE_GAP}
            y={plot.y + band * (i + 0.5)}
            dy="0.35em"
            className="fill-foreground font-semibold tabular-nums"
          >
            {text}
          </text>
        );
      })}
    </g>
  );
}

/** The row read, behind its bar, from the chart's left edge to the end of the values' lane. */
function RowCueAt({
  index,
  count,
  lane,
  via,
}: {
  index: number;
  count: number;
  lane: number;
  via: Via | null;
}) {
  const plot = usePlotArea();
  if (!plot) return null;
  const band = plot.height / Math.max(1, count);
  return (
    <RowCue
      top={plot.y + band * index}
      height={band}
      right={plot.x + plot.width + lane}
      via={via}
    />
  );
}
