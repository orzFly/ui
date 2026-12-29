/** The value axis: its gridlines, lowest first, and the span it draws. */
export interface ValueScale {
  ticks: number[];
  low: number;
  high: number;
}

/** Steps are 1, 2 and 5 × 10ⁿ, and 2.5 × 10ⁿ too where a value is fractional. */
const WHOLE = [1, 2, 5];
const FRACTIONAL = [1, 2, 2.5, 5];
/**
 * Whole values on an axis off 0 step by 25, 250 and so on too: with both ends to land on a step,
 * 1, 2 and 5 alone leave as much as half the plot unused.
 */
const RAISED = FRACTIONAL;
/** Three intervals, or two to four. */
const TARGET = 3;
const FEWEST = 2;
const MOST = 4;
/**
 * The finest step of an axis that starts by its data, as a share of its top: finer, one more
 * in a million would fill the plot, and two gridlines would be written alike.
 */
const FINEST = 1 / 2000;

/** Rounds away what binary floating point adds to a multiple of a step (0.30000000000000004). */
const clean = (value: number) => Number(value.toPrecision(12));

type Candidate = { step: number; from: number; to: number; rank: number[] };

const before = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return (a[i] ?? 0) < (b[i] ?? 0);
  }
  return false;
};

interface StepOptions {
  /** The steps to choose from, × 10ⁿ. */
  steps: readonly number[];
  /** The finest step allowed. */
  least: number;
  /** Every step is whole. */
  integer: boolean;
  /** Where the axis starts or ends as it is told to, not on a step. */
  bottom?: number;
  top?: number;
  /** The first gridline stands under `low`, never on it. */
  clear?: boolean;
}

/**
 * The step of two to four intervals that leaves the least room unused from `low` to `high`,
 * then the one nearest three intervals, then the one of fewer.
 */
function bestStep(
  low: number,
  high: number,
  { steps, least, integer, bottom, top, clear = false }: StepOptions,
): Candidate {
  const span = high - low;
  const exponent = Math.floor(Math.log10(span / MOST));
  let best: Candidate | undefined;
  for (let e = exponent - 1; e <= exponent + 2; e++) {
    for (const m of steps) {
      const step = clean(m * 10 ** e);
      if (step < least || (integer && !Number.isInteger(step))) continue;
      const from = clear
        ? Math.ceil(clean(low / step)) - 1
        : Math.floor(clean(low / step));
      const to = Math.ceil(clean(high / step));
      if (to - from < 1 || to - from > MOST) continue;
      const drawn = (top ?? to * step) - (bottom ?? from * step);
      // Below a top, the last interval may be cut short, and over a bottom the first.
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
  return best as Candidate;
}

/** The axis on a step: its gridlines, and its two ends, a step's or those it was given. */
function scaleOf(
  { step, from, to }: Pick<Candidate, "step" | "from" | "to">,
  bottom?: number,
  top?: number,
): ValueScale {
  const ticks: number[] = [];
  for (let i = from; i <= to; i++) {
    const tick = clean(i * step);
    if (
      (top === undefined || tick <= top) &&
      (bottom === undefined || tick >= bottom)
    )
      ticks.push(tick);
  }
  return {
    ticks,
    low: bottom ?? clean(from * step),
    high: top ?? clean(to * step),
  };
}

/**
 * The axis from the gridline under the lowest value, or `undefined` where it is to start at 0
 * after all: that gridline would be 0 or the first over it, or the values are so few that each
 * can have its own from 0. Values all alike, or as good as, run along its middle.
 */
function raisedScale(
  min: number,
  max: number,
  integer: boolean,
  top?: number,
): ValueScale | undefined {
  if (min < 0) {
    const steps = integer ? WHOLE : FRACTIONAL;
    const least = integer ? 1 : 0;
    const high = Math.max(0, top ?? max);
    return scaleOf(
      bestStep(min, high, { steps, least, integer, top, clear: true }),
      undefined,
      top,
    );
  }
  const high = top ?? max;
  if (high < min || (integer && high <= MOST)) return undefined;
  const least = Math.max(integer ? 1 : 0, high * FINEST);
  if (top === undefined && max - min < least) {
    const step = finestStep(least, integer);
    const at = clean((min + max) / 2 / step);
    const on = Number.isInteger(at);
    return scaleOf({
      step,
      from: on ? at - 2 : Math.floor(at) - 1,
      to: on ? at + 2 : Math.ceil(at) + 1,
    });
  }
  // Two steps at least under a top the values all but reach.
  const best = bestStep(Math.min(min, high - 2 * least), high, {
    steps: RAISED,
    least,
    integer,
    top,
    clear: true,
  });
  return best.from > 1 ? scaleOf(best, undefined, top) : undefined;
}

/** The finest step there is from `least` up. */
function finestStep(least: number, integer: boolean): number {
  const tens = 10 ** Math.floor(Math.log10(least));
  const step = [...RAISED, 10]
    .map((m) => clean(m * tens))
    .find((each) => each >= least && (!integer || Number.isInteger(each)));
  return step ?? least;
}

/**
 * The value axis for values from `min` to `max` (Heckbert's nice numbers). It starts at 0, or
 * on a step below the lowest value when one is negative, and ends on a step past the highest.
 * Given a `top`, the axis ends there, its gridlines the steps up to it; given a `bottom`, it
 * starts there. With `bottom: "auto"` it starts on the gridline under the lowest value, so what
 * lies on its foot is 0 and nothing else.
 */
export function niceScale(
  min: number,
  max: number,
  {
    integer,
    top,
    bottom,
  }: { integer: boolean; top?: number; bottom?: number | "auto" },
): ValueScale {
  if (bottom === "auto") {
    const raised = raisedScale(min, max, integer, top);
    if (raised) return raised;
  }
  const start = typeof bottom === "number" ? bottom : undefined;
  const low = start ?? Math.min(0, min);
  let high = top ?? Math.max(0, max);
  if (!(high > low)) {
    high = low + 1;
    // A top at or under the bottom it was given leaves no axis.
    if (start !== undefined) top = undefined;
  }
  const best = bestStep(low, high, {
    steps: !integer ? FRACTIONAL : low > 0 ? RAISED : WHOLE,
    least: integer ? 1 : 0,
    integer,
    bottom: start,
    top,
  });
  return scaleOf(best, start, top);
}
