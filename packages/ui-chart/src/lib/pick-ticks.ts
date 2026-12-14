import type { TimeTick } from "./time-ticks.ts";

/** The least room between two labels on the time axis. */
export const TICK_GAP = 12;

/** Where a label of `width` px runs along a plot `plotWidth` px wide. */
export function labelSpan(
  tick: TimeTick,
  width: number,
  plotWidth: number,
): [number, number] {
  const x = tick.at * plotWidth;
  if (tick.edge === "start") return [x, x + width];
  if (tick.edge === "end") return [x - width, x];
  return [x - width / 2, x + width / 2];
}

/**
 * The ticks whose labels fit a plot `plotWidth` px wide, by their measured widths: both ends
 * first, then the midnights (an axis of times writes their dates), then the rest from the
 * middle out. A label is kept when it stays on the plot and clears every kept label by `gap`.
 */
export function pickTicks(
  ticks: readonly TimeTick[],
  plotWidth: number,
  widthOf: (tick: TimeTick) => number,
  gap = TICK_GAP,
): TimeTick[] {
  if (!(plotWidth > 0)) return [];
  const rank = (tick: TimeTick) =>
    tick.edge !== "middle"
      ? 0
      : (tick.dayStart ? 1 : 2) + Math.abs(tick.at - 0.5);
  const kept: { tick: TimeTick; span: [number, number] }[] = [];
  for (const tick of [...ticks].sort((a, b) => rank(a) - rank(b))) {
    const [left, right] = labelSpan(tick, widthOf(tick), plotWidth);
    // Half a pixel either way: a label set flush to an edge measures a hair over it.
    if (left < -0.5 || right > plotWidth + 0.5) continue;
    const clear = kept.every(
      ({ span }) => right + gap <= span[0] || span[1] + gap <= left,
    );
    if (clear) kept.push({ tick, span: [left, right] });
  }
  return kept.map(({ tick }) => tick).sort((a, b) => a.at - b.at);
}
