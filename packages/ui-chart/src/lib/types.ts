import type { TagColor } from "@orz/ui/components/badge";
import type * as React from "react";

/** One of the series colours a theme picks for charts, `chart-1` to `chart-5`. */
export type ChartColor = 1 | 2 | 3 | 4 | 5;

/**
 * A series' colour. By default, its place among the series: the first is `chart-1`. A tag
 * colour's name or any colour value is drawn in the theme by its hue, as `Badge`'s `color` is.
 */
export type SeriesColor = ChartColor | TagColor | (string & {});

/** The fields of `Row` whose values are numbers, `null` or left out. */
export type NumericKeys<Row> = {
  [K in keyof Row]-?: Row[K] extends number | null | undefined ? K : never;
}[keyof Row] &
  string;

/** The fields of `Row` whose values are strings. */
export type StringKeys<Row> = {
  [K in keyof Row]-?: Row[K] extends string ? K : never;
}[keyof Row] &
  string;

/** A chart's name, which it must have: one of the two. */
export type Named =
  | { "aria-label": string; "aria-labelledby"?: never }
  | { "aria-labelledby": string; "aria-label"?: never };

/** The root's other props. */
export type RootProps = Omit<
  React.ComponentProps<"div">,
  "children" | "role" | "aria-label" | "aria-labelledby" | "color"
>;

/** How a series is drawn. */
export type Mark = "bar" | "line" | "area";
/** The same, with the fill between two of a row's values. */
export type AnyMark = Mark | "band";
