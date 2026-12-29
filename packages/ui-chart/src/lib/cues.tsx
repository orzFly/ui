import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import type * as React from "react";
import { partClass } from "../names.ts";
import { BAR_GAP, barWidth } from "./bar-shape.tsx";
import type { RowGeometry } from "./geometry.tsx";

/**
 * The bucket read on a chart of bars, behind them: a lit row's fill down its column, and a 2px
 * stub in the ink under the 0 line as wide as the bar, a second cue where the fill barely
 * parts from the surface.
 */
export function BandCue({
  geometry,
  index,
}: {
  geometry: RowGeometry | undefined;
  index: number;
}) {
  if (!geometry) return null;
  const { plot } = geometry;
  const left = geometry.lefts[index];
  const right = geometry.rights[index];
  const middle = geometry.xs[index];
  if (left === undefined || right === undefined || middle === undefined) {
    return null;
  }
  const band = right - left;
  const w = barWidth(band);
  // At the plot's foot where the axis starts over 0.
  const zero = Math.round(Math.min(geometry.y(0), plot.y + plot.height));
  return (
    <g
      data-slot={slotOf("chart-layer")}
      aria-hidden
      className={partClass("chart-layer")}
    >
      <rect
        data-slot={slotOf("chart-band-cue")}
        // Under its look's colour; without one, a black column would cover the plot.
        fill="none"
        x={left}
        y={plot.y}
        width={band}
        height={plot.height}
        className={partClass("chart-band-cue")}
      />
      <rect
        data-slot={slotOf("chart-band-stub")}
        x={middle - w / 2}
        y={zero}
        width={w}
        height={BAR_GAP}
        className={partClass("chart-band-stub")}
      />
    </g>
  );
}

/** The row read on a chart of lines or areas, over them: a line down it. */
export function LineCue({
  geometry,
  index,
}: {
  geometry: RowGeometry | undefined;
  index: number;
}) {
  if (!geometry) return null;
  const { plot } = geometry;
  const middle = geometry.xs[index];
  if (middle === undefined) return null;
  const x = Math.round(middle) + 0.5;
  return (
    <g
      data-slot={slotOf("chart-layer")}
      aria-hidden
      className={partClass("chart-layer")}
    >
      <line
        data-slot={slotOf("chart-line-cue")}
        x1={x}
        x2={x}
        y1={plot.y}
        y2={plot.y + plot.height}
        className={partClass("chart-line-cue")}
      />
    </g>
  );
}

/** A series' point on the row read: a 10px dot in the series colour ringed in the surface. */
export function ActiveDot({
  x,
  y,
  color,
}: {
  x: number;
  y: number;
  color: string;
}) {
  return (
    <g
      data-slot={slotOf("chart-layer")}
      aria-hidden
      className={partClass("chart-layer")}
      style={{ "--orz-series": color } as React.CSSProperties}
    >
      <circle
        data-slot={slotOf("chart-dot")}
        cx={x}
        cy={y}
        r={5}
        className={partClass("chart-dot")}
      />
    </g>
  );
}

/** How far the row's cue reaches past the chart's two ends, in the room its look leaves there. */
const ROW_CUE_PAST = 4;

/**
 * The row read on a chart of categories, behind its bar: a lit row's fill from the name to the value,
 * which stays inside it, and a little past both ends, so the words do not touch its edge.
 */
export function RowCue({
  top,
  height,
  right,
}: {
  top: number;
  height: number;
  /** Where the values' lane ends. */
  right: number;
}) {
  return (
    <rect
      data-slot={slotOf("chart-row-cue")}
      // As the band's is.
      fill="none"
      aria-hidden
      x={-ROW_CUE_PAST}
      y={Math.round(top) + 0.5}
      width={Math.max(0, right + 2 * ROW_CUE_PAST)}
      height={Math.max(0, Math.round(height) - 1)}
      className={partClass("chart-row-cue")}
    />
  );
}
