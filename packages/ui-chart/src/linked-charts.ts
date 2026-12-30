import * as React from "react";
import { type ChartLink, Link, type LinkedChartsOptions } from "./lib/link.ts";

export type {
  ChartLink,
  LinkedChartsOptions,
  SpanSelection,
} from "./lib/link.ts";
export type { ActiveSpan, TimeSpan } from "./lib/spans.ts";

/**
 * Joins charts by time, whatever their buckets: a `TimeChart` or a `CalendarHeatmap` given the `link`
 * it returns reads where a reader points at another, and draws and selects one stretch with them.
 * With no options they share what is read alone; `selected` and `onSelectedChange` let a reader
 * select, and `selected` by itself draws a stretch they cannot change.
 *
 * The link is one object for as long as the component lives. What is read and what is being
 * dragged out stays in it, so a step of a pointer draws the charts and not the component this is
 * called in; keep `selected` in state.
 */
export function useLinkedCharts(options: LinkedChartsOptions = {}): ChartLink {
  const [link] = React.useState(() => new Link(options));
  React.useLayoutEffect(() => link.hear(options));
  return link;
}
