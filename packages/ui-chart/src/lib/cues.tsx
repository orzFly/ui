import type * as React from "react";
import { BAR_GAP, barWidth } from "./bar-shape.tsx";
import type { RowGeometry } from "./geometry.tsx";

/**
 * The bucket read on a chart of bars, behind them: the accent across its column, and a 2px
 * stub in the ink under the 0 line as wide as the bar, a second cue where the accent barely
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
  const zero = Math.round(geometry.y(0));
  return (
    <g data-slot="chart-layer" aria-hidden className="pointer-events-none">
      <rect
        data-slot="chart-band-cue"
        x={left}
        y={plot.y}
        width={band}
        height={plot.height}
        className="fill-accent"
      />
      <rect
        data-slot="chart-band-stub"
        x={middle - w / 2}
        y={zero}
        width={w}
        height={BAR_GAP}
        className="fill-foreground forced-color-adjust-none"
      />
    </g>
  );
}

/** The row read on a chart of lines or areas, over them: a line down it in the ink at 45%. */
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
    <g data-slot="chart-layer" aria-hidden className="pointer-events-none">
      <line
        data-slot="chart-line-cue"
        x1={x}
        x2={x}
        y1={plot.y}
        y2={plot.y + plot.height}
        className="stroke-foreground/45"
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
      data-slot="chart-layer"
      aria-hidden
      className="pointer-events-none"
      style={{ "--series": color } as React.CSSProperties}
    >
      <circle
        data-slot="chart-dot"
        cx={x}
        cy={y}
        r={5}
        className="fill-(--series) stroke-(--chart-surface) [stroke-width:2px] forced-color-adjust-none"
      />
    </g>
  );
}

/**
 * The row read on a chart of categories, behind its bar: the accent from the name to the value,
 * which stays inside it.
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
      data-slot="chart-row-cue"
      aria-hidden
      x={0.5}
      y={Math.round(top) + 0.5}
      width={Math.max(0, right - 1)}
      height={Math.max(0, Math.round(height) - 1)}
      className="pointer-events-none fill-accent"
    />
  );
}
