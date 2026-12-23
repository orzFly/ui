import "#base/sparkline.css";
import "#look/sparkline.css";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import type * as React from "react";
import { seriesColor, UNDRAWN_LINE } from "./lib/color.ts";
import { fieldValue } from "./lib/rows.ts";
import type { NumericKeys, SeriesColor } from "./lib/types.ts";
import { partClass } from "./names.ts";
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
    "data-slot": slotOf("sparkline"),
    role: "img",
    "aria-label": label,
    className: clsx(partClass("sparkline"), className),
    style: { "--orz-series": fill, ...style } as React.CSSProperties,
  };
  if (mark === "bar") {
    const top = Math.max(0, ...known) || 1;
    return (
      <span {...root}>
        <span
          aria-hidden
          data-slot={slotOf("sparkline-bars")}
          className={partClass("sparkline-bars")}
        >
          {values.map((each, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: a row's place is its identity
              key={i}
              data-slot={slotOf("sparkline-bar")}
              // A value not known draws nothing, and an outline would draw its edge.
              data-partial={each !== null && data[i]?.partial ? "" : undefined}
              className={partClass("sparkline-bar")}
              style={{
                height:
                  each === null
                    ? 0
                    : each <= 0
                      ? "1px"
                      : `${(each / top) * 100}%`,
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
        data-slot={slotOf("sparkline-plot")}
        className={partClass("sparkline-plot")}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <path
          data-slot={slotOf("sparkline-line")}
          d={solid.join("")}
          {...UNDRAWN_LINE}
          className={partClass("sparkline-line")}
        />
        {dashed.length > 0 && (
          <path
            data-slot={slotOf("sparkline-line")}
            d={dashed.join("")}
            {...UNDRAWN_LINE}
            data-partial=""
            className={partClass("sparkline-line")}
          />
        )}
      </svg>
      {last !== null && last !== undefined && (
        <span
          aria-hidden
          data-slot={slotOf("sparkline-dot")}
          className={partClass("sparkline-dot")}
          style={{ left: `${x(lastIndex)}%`, bottom: `${100 - y(last)}%` }}
        />
      )}
    </span>
  );
}
