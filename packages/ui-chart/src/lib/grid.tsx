import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import { usePlotArea, useYAxisScale } from "recharts";
import { partClass } from "../names.ts";
import { pickTicks } from "./pick-ticks.ts";
import type { TimeTick } from "./time-ticks.ts";

/** The room between a value's label and the plot. */
export const LABEL_GAP = 6;
/** The height of the time axis under the plot, its labels' line. */
export const TIME_AXIS_HEIGHT = 18;

/**
 * The time axis's labels under the plot: of the ticks it may take, those whose labels fit by
 * their measured widths, the first bucket's from the plot's left edge, the last's up to its
 * right edge, the rest centred.
 */
export function TimeAxis({
  ticks,
  text,
  measure,
}: {
  ticks: readonly TimeTick[];
  text: (tick: TimeTick) => string;
  measure: (text: string) => number;
}) {
  const plot = usePlotArea();
  if (!plot) return null;
  const kept = pickTicks(ticks, plot.width, (tick) => measure(text(tick)));
  return (
    <g
      data-slot={slotOf("chart-layer")}
      aria-hidden
      className={partClass("chart-layer")}
    >
      {kept.map((tick) => (
        <text
          data-slot={slotOf("chart-tick")}
          key={tick.value}
          x={plot.x + tick.at * plot.width}
          y={plot.y + plot.height + 3}
          dy="0.85em"
          textAnchor={
            tick.edge === "start"
              ? "start"
              : tick.edge === "end"
                ? "end"
                : "middle"
          }
          className={partClass("chart-tick")}
        >
          {text(tick)}
        </text>
      ))}
    </g>
  );
}

/**
 * A 1px line across the plot at each of the value axis's steps, the 0 line darker, and each
 * step's label right-aligned in the column left of the plot, its middle on the line.
 */
export function GridLines({
  ticks,
  label,
}: {
  ticks: readonly number[];
  label: (tick: number) => string;
}) {
  const plot = usePlotArea();
  const y = useYAxisScale();
  if (!plot || !y) return null;
  // On the pixel's middle, so a 1px line is one pixel and not two half-lit ones.
  const at = (tick: number) => Math.round(y(tick) ?? 0) - 0.5;
  return (
    <g
      data-slot={slotOf("chart-layer")}
      aria-hidden
      className={partClass("chart-layer")}
    >
      {ticks.map((tick) => (
        <line
          data-slot={slotOf("chart-grid-line")}
          key={tick}
          x1={plot.x}
          x2={plot.x + plot.width}
          y1={at(tick)}
          y2={at(tick)}
          data-zero={tick === 0 ? "" : undefined}
          className={partClass("chart-grid-line")}
        />
      ))}
      {ticks.map((tick) => (
        <text
          data-slot={slotOf("chart-tick")}
          key={tick}
          x={plot.x - LABEL_GAP}
          y={at(tick)}
          dy="0.35em"
          textAnchor="end"
          className={partClass("chart-tick")}
        >
          {label(tick)}
        </text>
      ))}
    </g>
  );
}
