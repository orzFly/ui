import { cn } from "@orz/ui/lib/utils";
import type * as React from "react";
import { seriesColor } from "./lib/color.ts";
import { fieldValue } from "./lib/rows.ts";
import type { NumericKeys, SeriesColor } from "./lib/types.ts";
import type { TimeChartRow } from "./time-chart.tsx";

export type { ChartColor, SeriesColor } from "./lib/types.ts";

export type SparklineProps<Row extends TimeChartRow> = Omit<
  React.ComponentProps<"span">,
  "children" | "role" | "aria-label" | "color"
> & {
  /** What it draws and over when, such as "Sign-ins a day, last 14 days". */
  "aria-label": string;
  data: readonly Row[];
  /** The row's field that holds its value. */
  value: NumericKeys<Row>;
  /** Default `line`. */
  mark?: "line" | "bar";
  /** Default `1`. */
  color?: SeriesColor;
};

/** The 45° hatch inside a bar still counting, as `TimeChart` draws one: the colour at 45%. */
const HATCH =
  "repeating-linear-gradient(135deg, color-mix(in oklab, var(--series) 45%, transparent) 0 1px, transparent 1px 3px)";

/**
 * A trend beside a figure: a line from the least value to the most, or bars from 0, with no axis
 * and nothing to read, the exact numbers being in the figure and the charts elsewhere. A row
 * still counting is a dashed last stretch or an outlined bar; a value not known breaks the
 * line or leaves its bar out. An image, named by `aria-label`, a line tall and 4rem wide.
 */
export function Sparkline<Row extends TimeChartRow>({
  "aria-label": label,
  data,
  value,
  mark = "line",
  color,
  className,
  style,
  ...props
}: SparklineProps<Row>) {
  const values = data.map((row) => fieldValue(row, value));
  const known = values.filter((each): each is number => each !== null);
  const fill = seriesColor(color ?? 1, 0);
  const root = {
    ...props,
    "data-slot": "sparkline",
    role: "img",
    "aria-label": label,
    className: cn(
      "relative inline-block h-[1lh] w-16 shrink-0 align-middle",
      className,
    ),
    style: { "--series": fill, ...style } as React.CSSProperties,
  };
  if (mark === "bar") {
    const top = Math.max(0, ...known) || 1;
    return (
      <span {...root}>
        <span
          aria-hidden
          data-slot="sparkline-bars"
          className="absolute inset-0 flex items-end gap-px"
        >
          {values.map((each, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: a row's place is its identity
              key={i}
              data-slot="sparkline-bar"
              data-partial={data[i]?.partial || undefined}
              className={cn(
                "flex-1 rounded-t-[min(var(--radius-chip),1px)] forced-color-adjust-none",
                each === null
                  ? ""
                  : data[i]?.partial
                    ? "border border-b-0 border-(--series)"
                    : "bg-(--series)",
              )}
              style={{
                height:
                  each === null
                    ? 0
                    : each <= 0
                      ? "1px"
                      : `${(each / top) * 100}%`,
                backgroundImage: data[i]?.partial ? HATCH : undefined,
              }}
            />
          ))}
        </span>
      </span>
    );
  }
  const low = Math.min(...known);
  const high = Math.max(...known);
  const n = values.length;
  const x = (i: number) => (n === 1 ? 50 : (i / (n - 1)) * 100);
  const y = (each: number) =>
    high === low ? 50 : 100 - ((each - low) / (high - low)) * 100;
  // A line a stretch of known values; the one into a row still counting dashed.
  const solid: string[] = [];
  const dashed: string[] = [];
  values.forEach((each, i) => {
    const before = values[i - 1];
    if (each === null || before === null || before === undefined) return;
    const piece = `M${x(i - 1)},${y(before)}L${x(i)},${y(each)}`;
    (data[i]?.partial ? dashed : solid).push(piece);
  });
  const lastIndex = values.findLastIndex((each) => each !== null);
  const last = values[lastIndex];
  return (
    <span {...root}>
      <svg
        aria-hidden
        data-slot="sparkline-plot"
        className="absolute inset-0 size-full overflow-visible"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <path
          data-slot="sparkline-line"
          d={solid.join("")}
          className="fill-none stroke-(--series) [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.5px] [vector-effect:non-scaling-stroke] forced-color-adjust-none"
        />
        {dashed.length > 0 && (
          <path
            data-slot="sparkline-line"
            d={dashed.join("")}
            className="fill-none stroke-(--series) [stroke-dasharray:2_2] [stroke-width:1.5px] [vector-effect:non-scaling-stroke] forced-color-adjust-none"
          />
        )}
      </svg>
      {last !== null && last !== undefined && (
        <span
          aria-hidden
          data-slot="sparkline-dot"
          className="absolute size-1.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-(--series) forced-color-adjust-none"
          style={{ left: `${x(lastIndex)}%`, bottom: `${100 - y(last)}%` }}
        />
      )}
    </span>
  );
}
