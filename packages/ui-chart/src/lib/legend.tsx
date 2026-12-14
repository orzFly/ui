import { cn } from "@orz/ui/lib/utils";
import type * as React from "react";
import type { Mark } from "./types.ts";

/**
 * A series' colour beside its name: a square for bars and areas, a short line for a line. Its
 * colour is `--series`, set on it, so a theme repaints it with no render.
 */
export function Swatch({
  color,
  mark,
  className,
}: {
  color: string;
  mark: Mark;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "block shrink-0 bg-(--series) forced-color-adjust-none",
        mark === "line"
          ? "h-0.5 w-3"
          : "size-2 rounded-[min(var(--radius-chip),1px)] raymond:size-[9px] raymond:border raymond:border-foreground",
        className,
      )}
      style={{ "--series": color } as React.CSSProperties}
    />
  );
}

export interface LegendItem {
  key: string;
  label: string;
  color: string;
  mark: Mark;
}

/** The series' names with their colours, above the plot; it wraps on a narrow chart. */
export function Legend({ items }: { items: readonly LegendItem[] }) {
  return (
    <ul
      data-slot="chart-legend"
      className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground raymond:text-foreground"
    >
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1.5">
          <Swatch color={item.color} mark={item.mark} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
