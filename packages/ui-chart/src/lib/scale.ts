/** The value axis: its gridlines, lowest first, and the span it draws. */
export interface ValueScale {
  ticks: number[];
  low: number;
  high: number;
}

/** Steps are 1, 2 and 5 × 10ⁿ, and 2.5 × 10ⁿ too where a value is fractional. */
const WHOLE = [1, 2, 5];
const FRACTIONAL = [1, 2, 2.5, 5];
/** Three intervals, or two to four. */
const TARGET = 3;
const FEWEST = 2;
const MOST = 4;

/** Rounds away what binary floating point adds to a multiple of a step (0.30000000000000004). */
const clean = (value: number) => Number(value.toPrecision(12));

type Candidate = { step: number; from: number; to: number; rank: number[] };

const before = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return (a[i] ?? 0) < (b[i] ?? 0);
  }
  return false;
};

/**
 * The value axis for values from `min` to `max` (Heckbert's nice numbers). It starts at 0, or
 * on a step below the lowest value when one is negative, and ends on a step past the highest.
 * The step is the one of two to four intervals that leaves the least room unused, then the one
 * nearest three intervals, then the one of fewer. Given a `top`, the axis ends there, its
 * gridlines the steps up to it.
 */
export function niceScale(
  min: number,
  max: number,
  { integer, top }: { integer: boolean; top?: number },
): ValueScale {
  const low = Math.min(0, min);
  let high = top ?? Math.max(0, max);
  if (!(high > low)) high = low + 1;
  const span = high - low;
  const exponent = Math.floor(Math.log10(span / MOST));
  let best: Candidate | undefined;
  for (let e = exponent - 1; e <= exponent + 2; e++) {
    for (const m of integer ? WHOLE : FRACTIONAL) {
      const step = clean(m * 10 ** e);
      if (integer && step < 1) continue;
      const from = Math.floor(clean(low / step));
      const to = Math.ceil(clean(high / step));
      if (to - from < 1 || to - from > MOST) continue;
      const drawn = (top ?? to * step) - from * step;
      // Below a top, the last interval may be cut short.
      const intervals = clean(drawn / step);
      const rank = [
        intervals >= FEWEST ? 0 : 1,
        clean(drawn / span),
        Math.abs(intervals - TARGET),
        intervals,
      ];
      if (best === undefined || before(rank, best.rank)) {
        best = { step, from, to, rank };
      }
    }
  }
  // A span of one step at most four intervals long is always among those tried.
  const { step, from, to } = best as Candidate;
  const ticks: number[] = [];
  for (let i = from; i <= to; i++) {
    const tick = clean(i * step);
    if (top === undefined || tick <= top) ticks.push(tick);
  }
  return {
    ticks,
    low: clean(from * step),
    high: top ?? clean(to * step),
  };
}
