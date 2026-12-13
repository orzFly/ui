import * as React from "react";
import { usePlotArea, useXAxisScale, useYAxisScale } from "recharts";
import type { PlotBox } from "./reading.tsx";

/** Where a chart's rows sit across its plot. */
export interface RowGeometry {
  plot: PlotBox;
  /** Each row's x: a bucket's middle, a sample's instant. */
  xs: number[];
  /** Each row's left and right edge: a bucket's, or a sample's x twice. */
  lefts: number[];
  rights: number[];
  /** The y of a value. */
  y: (value: number) => number;
}

/**
 * The plot and each row's place on it, from recharts' scales, for a part drawn inside the
 * chart: buckets on a band axis by their index, samples on a number axis by their instant.
 */
export function useRowGeometry(
  times: readonly number[],
  bucketed: boolean,
): RowGeometry | undefined {
  const plot = usePlotArea();
  const x = useXAxisScale();
  const y = useYAxisScale();
  return React.useMemo(() => {
    if (!plot || !x || !y) return undefined;
    const at = (value: unknown, position?: "start" | "middle" | "end") =>
      x(value, position && { position }) ?? Number.NaN;
    const xs = times.map((time, i) => (bucketed ? at(i, "middle") : at(time)));
    return {
      plot: {
        x: plot.x,
        y: plot.y,
        width: plot.width,
        height: plot.height,
      },
      xs,
      lefts: bucketed ? times.map((_, i) => at(i, "start")) : xs,
      rights: bucketed ? times.map((_, i) => at(i, "end")) : xs,
      y: (value: number) => y(value) ?? Number.NaN,
    };
  }, [plot, x, y, times, bucketed]);
}

/** Draws nothing: tells the chart around it where its plot is. */
export function PlotBoxReport({
  onChange,
}: {
  onChange: React.Dispatch<React.SetStateAction<PlotBox | null>>;
}) {
  const plot = usePlotArea();
  React.useLayoutEffect(() => {
    if (!plot) return;
    onChange((last) =>
      last !== null &&
      last.x === plot.x &&
      last.y === plot.y &&
      last.width === plot.width &&
      last.height === plot.height
        ? last
        : { x: plot.x, y: plot.y, width: plot.width, height: plot.height },
    );
  }, [plot, onChange]);
  return null;
}

const sameGeometry = (a: RowGeometry | null, b: RowGeometry) =>
  a !== null &&
  a.plot.x === b.plot.x &&
  a.plot.y === b.plot.y &&
  a.plot.width === b.plot.width &&
  a.plot.height === b.plot.height &&
  a.xs.length === b.xs.length &&
  a.xs.every((x, i) => x === b.xs[i]);

/**
 * Draws nothing: tells the chart around it where the plot and each row are, for the pointer
 * to find a row by and the readout to stand beside.
 */
export function PlotGeometry({
  times,
  bucketed,
  onChange,
}: {
  times: readonly number[];
  bucketed: boolean;
  onChange: React.Dispatch<React.SetStateAction<RowGeometry | null>>;
}) {
  const geometry = useRowGeometry(times, bucketed);
  React.useLayoutEffect(() => {
    if (geometry === undefined) return;
    onChange((last) => (sameGeometry(last, geometry) ? last : geometry));
  }, [geometry, onChange]);
  return null;
}
