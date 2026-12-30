import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import * as React from "react";
import { partClass } from "../names.ts";
import { Swatch } from "./legend.tsx";
import type { AnyMark } from "./types.ts";

/**
 * The readout's box, in a popover's look. It never takes the pointer, and a screen reader reads
 * the live region and the table instead.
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
      data-slot={slotOf("chart-readout")}
      aria-hidden
      className={clsx(partClass("chart-readout"), className)}
      style={style}
    >
      {children}
    </div>
  );
}

/** How near a readout comes to the edge that would cut it off. */
export const READOUT_EDGE = 4;

/**
 * How far over the top of `el` something may stand and still be seen: to the edge of the nearest
 * box that cuts off what is past it, a card or a frame, or else to the window's.
 */
export function roomAbove(el: Element | null): number {
  if (!el) return Number.POSITIVE_INFINITY;
  const { top } = el.getBoundingClientRect();
  const { body } = el.ownerDocument;
  for (let at = el.parentElement; at && at !== body; at = at.parentElement) {
    const overflow = getComputedStyle(at).overflowY;
    if (overflow !== "" && overflow !== "visible")
      return top - at.getBoundingClientRect().top - at.clientTop;
  }
  return top;
}

export interface ReadoutRow {
  key: string;
  label: string;
  color: string;
  mark: AnyMark;
  value: string;
}

/** A stretch of time as it is being selected, in place of what is read. */
export function ReadoutSpan({ children }: { children: string }) {
  return (
    <span
      data-slot={slotOf("chart-readout-value")}
      className={partClass("chart-readout-value")}
    >
      {children}
    </span>
  );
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
      <div
        data-slot={slotOf("chart-readout-when")}
        className={partClass("chart-readout-when")}
      >
        {when}
      </div>
      <div
        data-slot={slotOf("chart-readout-rows")}
        className={partClass("chart-readout-rows")}
      >
        {rows.map((row) => (
          <React.Fragment key={row.key}>
            <Swatch color={row.color} mark={row.mark} />
            <span
              data-slot={slotOf("chart-readout-name")}
              className={partClass("chart-readout-name")}
            >
              {row.label}
            </span>
            <span
              data-slot={slotOf("chart-readout-value")}
              className={partClass("chart-readout-value")}
            >
              {row.value}
            </span>
          </React.Fragment>
        ))}
      </div>
    </>
  );
}
