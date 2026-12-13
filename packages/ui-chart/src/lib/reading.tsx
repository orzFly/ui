import * as React from "react";

/** How the row being read came to be read. */
export type Via = "pointer" | "touch" | "keys";

export interface Reading {
  /** The row read, or `null`. */
  index: number | null;
  /** How this chart came to read it; `null` where the app, or a chart beside it, set it. */
  via: Via | null;
  /** Reads a row, or none, as an input of `via` asks. */
  read: (index: number | null, via: Via) => void;
}

/**
 * The row a chart reads: its own, or the app's `active` once given, which the inputs then
 * only ask to change through `onActiveChange`, called when the row would change.
 */
export function useReading({
  active,
  onActiveChange,
  count,
}: {
  active: number | null | undefined;
  onActiveChange: ((active: number | null) => void) | undefined;
  count: number;
}): Reading {
  const [own, setOwn] = React.useState<{
    index: number | null;
    via: Via | null;
  }>({ index: null, via: null });
  const wanted = active === undefined ? own.index : active;
  const index =
    wanted !== null && wanted >= 0 && wanted < count ? wanted : null;
  return {
    index,
    via: index !== null && own.index === index ? own.via : null,
    read: (next, via) => {
      setOwn({ index: next, via: next === null ? null : via });
      if (next !== index) onActiveChange?.(next);
    },
  };
}

/** How a chart's keys move: along its rows, down its rows too, or about a grid of weeks. */
export type KeyLayout = "row" | "column" | "weeks";

/**
 * The row a key moves the reading to, from `index` (the last row when none is read), among
 * `count`: `null` for Escape, which stops reading, and `undefined` for a key that moves nothing.
 * ← and → step a row; in a `column` ↑ and ↓ do too; in `weeks`, a column a week and a row a
 * day of the week, ← and → step a week and ↑ and ↓ a day. Home and End go to either end.
 */
export function keyTarget(
  key: string,
  index: number | null,
  count: number,
  layout: KeyLayout = "row",
): number | null | undefined {
  if (key === "Escape") return null;
  if (count === 0) return undefined;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const across = layout === "weeks" ? 7 : 1;
  const down = layout === "row" ? undefined : 1;
  const steps: Record<string, number | undefined> = {
    ArrowLeft: -across,
    ArrowRight: across,
    ArrowUp: down && -down,
    ArrowDown: down,
  };
  const step = steps[key];
  if (step === undefined) return undefined;
  return Math.min(count - 1, Math.max(0, (index ?? count - 1) + step));
}

/** A plot's box in the chart's own px. */
export interface PlotBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Whether a point lies on the plot. */
export const onPlot = (x: number, y: number, plot: PlotBox) =>
  x >= plot.x &&
  x <= plot.x + plot.width &&
  y >= plot.y &&
  y <= plot.y + plot.height;

/** The bucket under `x` among `count` laid side by side across `from` to `from + length`. */
export function bandAt(
  x: number,
  from: number,
  length: number,
  count: number,
): number {
  const index = Math.floor(((x - from) / length) * count);
  return Math.min(count - 1, Math.max(0, index));
}

/** The sample nearest `x`, by the samples' x, which run left to right. */
export function nearestAt(x: number, xs: readonly number[]): number {
  let low = 0;
  let high = xs.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((xs[middle] as number) < x) low = middle + 1;
    else high = middle;
  }
  // `low` is the first at or past x; the one before may be nearer.
  if (low > 0 && x - (xs[low - 1] as number) <= (xs[low] as number) - x) {
    return low - 1;
  }
  return low;
}
