import { cn } from "@orz/ui/lib/utils";
import * as React from "react";
import { Swatch } from "./legend.tsx";
import type { Mark } from "./types.ts";

/**
 * The readout's box: a popover's look by default, a tooltip's under raymond. It never takes the
 * pointer, and a screen reader reads the live region and the table instead.
 */
export function ReadoutBox({
  className,
  style,
  ref,
  children,
}: {
  className?: string;
  style?: React.CSSProperties;
  ref?: React.Ref<HTMLDivElement>;
  children: React.ReactNode;
}) {
  return (
    <div
      ref={ref}
      data-slot="chart-readout"
      aria-hidden
      className={cn(
        "pointer-events-none absolute z-10 w-max max-w-[min(16rem,100%)] rounded-overlay border bg-popover px-2.5 py-1.5 text-popover-foreground shadow-overlay",
        "raymond:rounded-none raymond:border-(--info-foreground) raymond:bg-(--info) raymond:px-1 raymond:py-px raymond:text-(--info-foreground) raymond:shadow-none",
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

export interface ReadoutRow {
  key: string;
  label: string;
  color: string;
  mark: Mark;
  value: string;
}

/** The time read, then a row a series: its colour, its name, its value. */
export function ReadoutRows({
  when,
  rows,
}: {
  when: string;
  rows: readonly ReadoutRow[];
}) {
  return (
    <>
      <div className="text-muted-foreground raymond:text-(--info-foreground)">
        {when}
      </div>
      <div className="mt-0.5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2">
        {rows.map((row) => (
          <React.Fragment key={row.key}>
            <Swatch color={row.color} mark={row.mark} />
            <span className="truncate">{row.label}</span>
            <span className="text-right font-semibold tabular-nums">
              {row.value}
            </span>
          </React.Fragment>
        ))}
      </div>
    </>
  );
}
