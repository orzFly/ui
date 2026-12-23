import "#base/meter.css";
import "#look/meter.css";
import { clsx } from "clsx";
import type * as React from "react";

import type { PartState } from "../contract.ts";
import { partClass, slotOf } from "../names/index.ts";

/** A status colour for the filled part: a quantity near its capacity, or at it. */
type MeterIntent = NonNullable<PartState<"meter">["intent"]>;

// The track is cut into cells: one a unit where the capacity counts few
// enough to see them (20 seats are 20 cells), else tenths.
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
      data-slot={slotOf("meter")}
      aria-valuenow={held}
      aria-valuemin={min}
      aria-valuemax={max}
      className={clsx(partClass("meter", { intent }), className)}
      style={{ "--orz-meter-cells": cells, ...style } as React.CSSProperties}
      {...props}
    >
      <div
        data-slot={slotOf("meter-fill")}
        className={partClass("meter-fill")}
        style={{ "--orz-meter-fill": `${share}%` } as React.CSSProperties}
      />
      <span
        data-slot={slotOf("meter-cells")}
        aria-hidden
        className={partClass("meter-cells")}
      />
    </div>
  );
}

export { Meter, type MeterIntent };
