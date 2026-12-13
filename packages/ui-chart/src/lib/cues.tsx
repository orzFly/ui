import { cn } from "@orz/ui/lib/utils";
import type * as React from "react";
import { BAR_GAP, barWidth } from "./bar-shape.tsx";
import type { RowGeometry } from "./geometry.tsx";
import type { Via } from "./reading.tsx";

/** Raymond's focus rectangle: a dotted line in the window text, on whole pixels. */
const DOTTED =
  "raymond:fill-none raymond:stroke-foreground raymond:[stroke-dasharray:1_1] raymond:[shape-rendering:crispEdges]";

/**
 * The bucket read on a chart of bars, behind them: the accent across its column, and a 2px
 * stub in the ink under the 0 line as wide as the bar, a second cue where the accent barely
 * parts from the surface. Under raymond, read by keys, a dotted focus rectangle about the
 * column; read by a pointer, a dotted line down its middle, the bar over it.
 */
export function BandCue({
  geometry,
  index,
  via,
}: {
  geometry: RowGeometry | undefined;
  index: number;
  via: Via | null;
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
  const keys = via === "keys";
  return (
    <g aria-hidden className="pointer-events-none">
      <rect
        x={left}
        y={plot.y}
        width={band}
        height={plot.height}
        className={cn("fill-accent raymond:fill-none", keys && DOTTED)}
      />
      <rect
        x={middle - w / 2}
        y={zero}
        width={w}
        height={BAR_GAP}
        className="fill-foreground forced-color-adjust-none raymond:hidden"
      />
      {!keys && (
        <line
          x1={Math.round(middle) + 0.5}
          x2={Math.round(middle) + 0.5}
          y1={plot.y}
          y2={plot.y + plot.height}
          className={cn("hidden raymond:inline", DOTTED)}
        />
      )}
    </g>
  );
}

/**
 * The row read on a chart of lines or areas, over them: a line down it in the ink at 45%, dotted
 * under raymond. Read by keys under raymond, a bucket's column takes a dotted focus rectangle
 * instead.
 */
export function LineCue({
  geometry,
  index,
  via,
  bucketed,
}: {
  geometry: RowGeometry | undefined;
  index: number;
  via: Via | null;
  bucketed: boolean;
}) {
  if (!geometry) return null;
  const { plot } = geometry;
  const middle = geometry.xs[index];
  const left = geometry.lefts[index];
  const right = geometry.rights[index];
  if (middle === undefined || left === undefined || right === undefined) {
    return null;
  }
  const x = Math.round(middle) + 0.5;
  const column = via === "keys" && bucketed;
  return (
    <g aria-hidden className="pointer-events-none">
      <line
        x1={x}
        x2={x}
        y1={plot.y}
        y2={plot.y + plot.height}
        className={cn(
          "stroke-foreground/45 raymond:stroke-foreground raymond:[stroke-dasharray:1_1] raymond:[shape-rendering:crispEdges]",
          column && "raymond:hidden",
        )}
      />
      {column && (
        <rect
          x={left}
          y={plot.y}
          width={right - left}
          height={plot.height}
          className={cn("hidden fill-none raymond:inline", DOTTED)}
        />
      )}
    </g>
  );
}

/**
 * A series' point on the row read: a 10px dot in the series colour ringed in the surface, or
 * under raymond an 8px square edged in the window text, as a Sparkline's end.
 */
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
      aria-hidden
      className="pointer-events-none"
      style={{ "--series": color } as React.CSSProperties}
    >
      <circle
        cx={x}
        cy={y}
        r={5}
        className="fill-(--series) stroke-(--chart-surface) [stroke-width:2px] forced-color-adjust-none raymond:hidden"
      />
      <rect
        x={Math.round(x) - 3.5}
        y={Math.round(y) - 3.5}
        width={7}
        height={7}
        className="hidden fill-(--series) stroke-foreground [shape-rendering:crispEdges] forced-color-adjust-none raymond:inline"
      />
    </g>
  );
}

/**
 * The row read on a chart of categories, behind its bar: the accent from the name to the value,
 * which stays inside it. Under raymond, read by keys, a dotted focus rectangle about the row;
 * read by a pointer, nothing here, the name being drawn as a list's selection.
 */
export function RowCue({
  top,
  height,
  right,
  via,
}: {
  top: number;
  height: number;
  /** Where the values' lane ends. */
  right: number;
  via: Via | null;
}) {
  return (
    <rect
      aria-hidden
      x={0.5}
      y={Math.round(top) + 0.5}
      width={Math.max(0, right - 1)}
      height={Math.max(0, Math.round(height) - 1)}
      className={cn(
        "pointer-events-none fill-accent raymond:fill-none",
        via === "keys" && DOTTED,
      )}
    />
  );
}
