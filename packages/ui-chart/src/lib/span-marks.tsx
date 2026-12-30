import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import * as React from "react";
import { partClass } from "../names.ts";
import { BAR_GAP } from "./bar-shape.tsx";
import { useRowGeometry } from "./geometry.tsx";
import { MarksContext } from "./marks-context.ts";
import { type Span, type Stretch, stretchOn } from "./spans.ts";

/** A chart's rows, as the marks on them need them. */
export interface PlotRows {
  times: readonly number[];
  bucketed: boolean;
  spans: readonly Span[];
}

/** Where a stretch of time is drawn, `null` where none of it is. */
function useStretch(
  { times, bucketed, spans }: PlotRows,
  span: Span | null,
): (Stretch & { top: number; foot: number; zero: number }) | null {
  const geometry = useRowGeometry(times, bucketed);
  const at = geometry && span && stretchOn(span, spans, geometry, bucketed);
  if (!geometry || !at) return null;
  const { y, height } = geometry.plot;
  return {
    ...at,
    top: Math.round(y),
    foot: Math.round(y + height),
    // At the plot's foot where the axis starts over 0.
    zero: Math.round(Math.min(geometry.y(0), y + height)),
  };
}

/** The ground of what is selected, behind every series. */
export function SelectionGround(rows: PlotRows) {
  const { selected } = React.useContext(MarksContext);
  const at = useStretch(rows, selected);
  return (
    at && (
      <rect
        data-slot={slotOf("chart-selection")}
        // Under its look's colour; without one, a black box would cover the plot.
        fill="none"
        aria-hidden
        x={at.left}
        y={at.top}
        width={at.right - at.left}
        height={at.foot - at.top}
        className={partClass("chart-selection")}
      />
    )
  );
}

/**
 * The line round what is selected, over every series, 1px on whole pixels. The two that stand across
 * the series have 1px of the surface on their far side, so they show on an opaque area too; an end
 * that lies out of the chart's own time has none.
 */
export function SelectionEdge(rows: PlotRows) {
  const { selected } = React.useContext(MarksContext);
  const at = useStretch(rows, selected);
  if (!at) return null;
  const { left, right, top, foot } = at;
  const line = (
    key: string,
    [x1, y1, x2, y2]: readonly [number, number, number, number],
    halo?: boolean,
  ) => (
    <line
      key={key}
      data-slot={slotOf("chart-selection-edge")}
      data-halo={halo ? "" : undefined}
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      className={partClass("chart-selection-edge")}
    />
  );
  const down = (key: string, x: number, halo?: boolean) =>
    line(key, [x, top, x, foot], halo);
  return (
    <g
      data-slot={slotOf("chart-layer")}
      aria-hidden
      className={partClass("chart-layer")}
    >
      {at.begins && down("before", left - 0.5, true)}
      {at.ends && down("after", right + 0.5, true)}
      {at.begins && down("start", left + 0.5)}
      {at.ends && down("end", right - 0.5)}
      {line("top", [left, top + 0.5, right, top + 0.5])}
      {line("foot", [left, foot + 0.5, right, foot + 0.5])}
    </g>
  );
}

/** The band of a day read on a heatmap, `over` laid thin on what is opaque. */
function Band({ over, ...rows }: PlotRows & { over: boolean }) {
  const { day } = React.useContext(MarksContext);
  const at = useStretch(rows, day);
  return (
    at && (
      <rect
        data-slot={slotOf("chart-day-cue")}
        data-over={over ? "" : undefined}
        // As the ground of what is selected.
        fill="none"
        aria-hidden
        x={at.left}
        y={at.top}
        width={at.right - at.left}
        height={at.foot - at.top}
        className={partClass("chart-day-cue")}
      />
    )
  );
}

/** A day read on a heatmap, behind the series: the band of a bucket read, as wide as the day. */
export const DayBand = (rows: PlotRows) => <Band {...rows} over={false} />;

/** The same over a stack of areas, which would hide it. */
export const DayWash = (rows: PlotRows) => <Band {...rows} over />;

/** The band's second cue: the stub under the 0 line that a bucket read has, over what is selected. */
export function DayStub(rows: PlotRows) {
  const { day } = React.useContext(MarksContext);
  const at = useStretch(rows, day);
  return (
    at && (
      <g
        data-slot={slotOf("chart-layer")}
        aria-hidden
        className={partClass("chart-layer")}
      >
        <rect
          data-slot={slotOf("chart-band-stub")}
          x={at.left}
          y={at.zero}
          width={at.right - at.left}
          height={BAR_GAP}
          className={partClass("chart-band-stub")}
        />
      </g>
    )
  );
}
