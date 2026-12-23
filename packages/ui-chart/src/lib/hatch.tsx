import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import type * as React from "react";
import { partClass } from "../names.ts";

/**
 * The 45° hatch inside a bucket still counting: the series colour at 45%. Its colour is
 * `--orz-series`, set on it.
 */
export function Hatch({ id, color }: { id: string; color: string }) {
  return (
    <pattern
      id={id}
      width={4}
      height={4}
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
      style={{ "--orz-series": color } as React.CSSProperties}
    >
      <rect
        data-slot={slotOf("chart-hatch")}
        width={1.5}
        height={4}
        className={partClass("chart-hatch")}
      />
    </pattern>
  );
}
