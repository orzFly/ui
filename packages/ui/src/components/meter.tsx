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
  return (
    // biome-ignore lint/a11y/useSemanticElements: each browser draws a meter element its own way, which CSS cannot fully redraw
    <div
      role="meter"
      data-slot="meter"
      data-intent={intent}
      aria-valuenow={held}
      aria-valuemin={min}
      aria-valuemax={max}
      // The slider's track, segmented in 4px blocks and filled up to the value.
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-control border border-key-edge bg-well meter-track shadow-sunken",
        intent && INTENT[intent],
        className,
      )}
      {...props}
    >
      <div
        data-slot="meter-fill"
        className="h-full w-(--meter-fill) bg-primary"
        style={{ "--meter-fill": `${share}%` } as React.CSSProperties}
      />
    </div>
  );
}

export { Meter, type MeterIntent };
