import type * as React from "react";

import { cn } from "../lib/utils.ts";

/** A status colour for the filled part: a quantity near its capacity, or at it. */
type MeterIntent = "warning" | "danger";

// An intent stands a status colour in for the primary, as a button's does,
// so the filled part draws in it.
const INTENT: Record<MeterIntent, string> = {
  warning: "[--primary:var(--warning)]",
  danger: "[--primary:var(--destructive)]",
};

// The track is cut into cells: one a unit where the capacity counts few
// enough to see them (20 seats are 20 cells), else tenths. The cuts are the
// ground the meter stands on, laid over the track and the filled part alike,
// so what is filled reads in cells too; the image is a pixel wider than the
// track, which puts the cut after the last cell past its edge.
const MOST_CELLS = 24;
const TENTHS = 10;

/**
 * A quantity against its capacity, which it only shows: seats taken, storage used. Name it
 * with `aria-label` or `aria-labelledby`; where the number alone does not say what it counts,
 * give `aria-valuetext` too ("14 of 20 seats"). `className` places it.
 */
function Meter({
  value,
  min = 0,
  max = 100,
  intent,
  className,
  style,
  ...props
}: Omit<React.ComponentProps<"div">, "children" | "role"> & {
  /** Held to `min`…`max`. */
  value: number;
  /** 0 unless set. */
  min?: number;
  /** 100 unless set. */
  max?: number;
  /** Draws the filled part in a status colour instead of the primary. */
  intent?: MeterIntent;
}) {
  const held = Math.min(max, Math.max(min, value));
  const share = max > min ? ((held - min) / (max - min)) * 100 : 0;
  const span = max - min;
  const cells =
    Number.isInteger(span) && span >= 2 && span <= MOST_CELLS ? span : TENTHS;
  return (
    // biome-ignore lint/a11y/useSemanticElements: each browser draws a meter element its own way, which CSS cannot fully redraw
    <div
      role="meter"
      data-slot="meter"
      data-intent={intent}
      aria-valuenow={held}
      aria-valuemin={min}
      aria-valuemax={max}
      // The slider's track, filled up to the value and cut into cells.
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-control border border-key-edge bg-well shadow-sunken",
        intent && INTENT[intent],
        className,
      )}
      style={{ "--meter-cells": cells, ...style } as React.CSSProperties}
      {...props}
    >
      <div
        data-slot="meter-fill"
        className="h-full w-(--meter-fill) bg-primary"
        style={{ "--meter-fill": `${share}%` } as React.CSSProperties}
      />
      <span
        data-slot="meter-cells"
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_calc(100%/var(--meter-cells)-1px),var(--background)_calc(100%/var(--meter-cells)-1px)_calc(100%/var(--meter-cells)))] bg-size-[calc(100%+1px)_100%] bg-no-repeat"
      />
    </div>
  );
}

export { Meter, type MeterIntent };
