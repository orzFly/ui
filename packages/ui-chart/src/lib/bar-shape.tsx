import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import type * as React from "react";
import { partClass } from "../names.ts";

/** The widest a bar is drawn, in px. */
export const BAR_MAX = 40;
/** The narrowest a wide bucket's bar is drawn before it fills the bucket. */
const BAR_MIN = 24;
/** The share of a wide bucket its bar takes. */
const BAR_SHARE = 0.62;
/** What is left between two bars that fill their buckets, and between a stack's segments. */
export const BAR_GAP = 2;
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
 * series colour and hatched inside.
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
  // What the look cuts the bar's far corners and the gap below it by: a negative bar's far end is
  // its foot, where no gap is left.
  const look = {
    "data-slot": slotOf("chart-bar"),
    "data-top": last || zero ? "" : undefined,
    "data-on-another": onAnother && !zero && !down ? "" : undefined,
    "data-down": down ? "" : undefined,
    "data-partial": outline ? "" : undefined,
    className: partClass("chart-bar"),
    style: { "--orz-series": color } as React.CSSProperties,
  };
  if (outline) {
    // The outline inside the bar's box, as wide as a bar beside it.
    return (
      <rect
        {...look}
        x={left + 0.75}
        y={box.y + 0.75}
        width={Math.max(0, w - 1.5)}
        height={Math.max(0, box.height - 0.75)}
        fill={`url(#${hatch})`}
      />
    );
  }
  return <rect {...look} x={left} y={box.y} width={w} height={box.height} />;
}
