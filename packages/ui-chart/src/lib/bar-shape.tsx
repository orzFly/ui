import { cn } from "@orz/ui/lib/utils";
import type * as React from "react";

/** The widest a bar is drawn, in px. */
export const BAR_MAX = 40;
/** The narrowest a wide bucket's bar is drawn before it fills the bucket. */
const BAR_MIN = 24;
/** The share of a wide bucket its bar takes. */
const BAR_SHARE = 0.62;
/** What is left between two bars that fill their buckets, and between a stack's segments. */
export const BAR_GAP = 2;
/** The narrowest bar raymond edges in the window text. */
const EDGED_MIN = 4;
/** The height of a bar of 0, which tells it from a value not known. */
const ZERO_HEIGHT = 2;

/**
 * A bar's width in a bucket `band` px wide: the bucket less a 2px gap where it is narrow, 62%
 * of it where it is wide, and at most 40px.
 */
export const barWidth = (band: number) =>
  Math.max(
    1,
    Math.min(BAR_MAX, band - BAR_GAP, Math.max(band * BAR_SHARE, BAR_MIN)),
  );

/**
 * The corners at a bar's far end: the chip's radius held to 2px, as theme.css holds a small
 * part's corners to the style's token, so raymond's 0 squares them. The near end is straight.
 * A stack's segment above another leaves a 2px gap below it, which raymond closes, its edge
 * there being the segment's own.
 */
const UP =
  "[clip-path:inset(0_round_min(var(--radius-chip),2px)_min(var(--radius-chip),2px)_0_0)]";
const DOWN =
  "[clip-path:inset(0_round_0_0_min(var(--radius-chip),2px)_min(var(--radius-chip),2px))]";
const SQUARE = "[clip-path:none]";
const ON_ANOTHER = "[clip-path:inset(0_0_2px_0)]";
const ROUND_ON_ANOTHER =
  "[clip-path:inset(0_0_2px_0_round_min(var(--radius-chip),2px)_min(var(--radius-chip),2px)_0_0)]";
// A bucket still counting is an outline: its box is set in by half the stroke, which the clip
// lets out again.
const OUTLINE_UP =
  "[clip-path:inset(-1px_round_min(var(--radius-chip),2px)_min(var(--radius-chip),2px)_0_0)]";
const OUTLINE_DOWN =
  "[clip-path:inset(-1px_round_0_0_min(var(--radius-chip),2px)_min(var(--radius-chip),2px))]";
const OUTLINE_ON_ANOTHER = "[clip-path:inset(-1px_-1px_1.25px_-1px)]";
const OUTLINE_ROUND_ON_ANOTHER =
  "[clip-path:inset(-1px_-1px_1.25px_-1px_round_min(var(--radius-chip),2px)_min(var(--radius-chip),2px)_0_0)]";

/** The look of a bar, by its part in a stack. */
export function barClip({
  top,
  onAnother,
  down,
  outline,
}: {
  /** The topmost of its stack, or alone: its far corners round. */
  top: boolean;
  /** Stacked on another segment: a gap below. */
  onAnother: boolean;
  /** A negative value, its far end at the bottom. */
  down: boolean;
  /** Drawn as an outline. */
  outline: boolean;
}): string {
  if (down) return top ? (outline ? OUTLINE_DOWN : DOWN) : SQUARE;
  if (onAnother) {
    if (outline) return top ? OUTLINE_ROUND_ON_ANOTHER : OUTLINE_ON_ANOTHER;
    return top ? ROUND_ON_ANOTHER : ON_ANOTHER;
  }
  return top ? (outline ? OUTLINE_UP : UP) : SQUARE;
}

/** The bar shape's own props, past recharts'. */
export interface BarLook {
  color: string;
  hatch: string;
  /** Each row's bucket, left edge and width. */
  bucket: (index: number) => { left: number; width: number } | undefined;
  /** Whether the row's bar is the top of its stack, and whether it sits on another. */
  place: (index: number) => { top: boolean; onAnother: boolean };
  /** Whether the row is still counting. */
  partial: (index: number) => boolean;
  /** The row's value, `null` where it is not known. */
  value: (index: number) => number | null;
}

/** What recharts gives a bar's shape. */
export interface BarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  /** The chart's entry for the row: its index there, which recharts' own `index` is not past a bar it skipped. */
  payload?: { i?: number };
}

/**
 * A bar in its bucket: as wide as `barWidth` gives, centred, its far corners rounded. A bar of
 * 0 is a 2px stub, a value not known draws nothing. A bucket still counting is outlined in the
 * series colour and hatched inside. Under raymond a bar is square and edged in the window
 * text, as Excel 2000 drew one.
 */
export function BarShape({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  payload,
  color,
  hatch,
  bucket,
  place,
  partial,
  value,
}: BarShapeProps & BarLook) {
  const index = payload?.i;
  if (index === undefined) return null;
  const known = value(index);
  if (known === null) return null;
  const band = bucket(index) ?? { left: x, width };
  const w = barWidth(band.width);
  const left = band.left + (band.width - w) / 2;
  // recharts gives a negative value's bar from the 0 line down, or a negative height.
  const down = known < 0;
  const top = height < 0 ? y + height : y;
  const tall = Math.abs(height);
  const zero = known === 0;
  const box = zero
    ? { y: top + tall - ZERO_HEIGHT, height: ZERO_HEIGHT }
    : { y: top, height: tall };
  const { top: last, onAnother } = place(index);
  const outline = partial(index);
  const clip = barClip({
    top: last || zero,
    onAnother: onAnother && !zero,
    down,
    outline,
  });
  const style = { "--series": color } as React.CSSProperties;
  if (outline) {
    // The outline inside the bar's box, as wide as a bar beside it.
    return (
      <rect
        x={left + 0.75}
        y={box.y + 0.75}
        width={Math.max(0, w - 1.5)}
        height={Math.max(0, box.height - 0.75)}
        fill={`url(#${hatch})`}
        style={style}
        className={`stroke-(--series) [stroke-width:1.5px] forced-color-adjust-none ${clip} raymond:[clip-path:none] raymond:[shape-rendering:crispEdges] raymond:[stroke-width:1px]`}
      />
    );
  }
  return (
    <rect
      x={left}
      y={box.y}
      width={w}
      height={box.height}
      style={style}
      className={cn(
        "fill-(--series) forced-color-adjust-none raymond:[clip-path:none] raymond:[shape-rendering:crispEdges]",
        clip,
        // A bar a few pixels wide would be all edge, a month of hours a black mass.
        w >= EDGED_MIN && "raymond:stroke-foreground",
      )}
    />
  );
}
