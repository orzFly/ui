import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import type * as React from "react";
import { partClass } from "../names.ts";
import type { AnyMark } from "./types.ts";

/**
 * A series' colour beside its name: a square for bars and areas, a short line for a line, and a
 * band's own square, filled as it is. Its colour is `--orz-series`, set on it, so a theme
 * repaints it with no render.
 */
export function Swatch({ color, mark }: { color: string; mark: AnyMark }) {
  return (
    <span
      aria-hidden
      data-slot={slotOf("chart-legend-mark")}
      className={partClass("chart-legend-mark", {
        mark: mark === "line" || mark === "band" ? mark : "square",
      })}
      style={{ "--orz-series": color } as React.CSSProperties}
    />
  );
}

export interface LegendItem {
  key: string;
  label: string;
  color: string;
  mark: AnyMark;
}

/** The series' names with their colours, above the plot; it wraps on a narrow chart. */
export function Legend({ items }: { items: readonly LegendItem[] }) {
  return (
    <ul
      data-slot={slotOf("chart-legend")}
      className={partClass("chart-legend")}
    >
      {items.map((item) => (
        <li
          key={item.key}
          data-slot={slotOf("chart-legend-item")}
          className={partClass("chart-legend-item")}
        >
          <Swatch color={item.color} mark={item.mark} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
