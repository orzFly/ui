import type { ContractParts } from "@orz/ui/names";

// The parts the charts are drawn from: an app styles them by class, `.orz-chart-bar`, and turns a
// look off by its name, `orz({ unstyled: ["chart"] })`. Only data and a type: the workspace's
// scripts load it in Node without a build.

/** Every part, with the values its dimensions take. */
export const CONTRACT = {
  "chart-plot": {},
  "chart-empty": {},
  "chart-legend": {},
  "chart-legend-item": {},
  "chart-legend-mark": {
    mark: { values: ["line", "square", "band"] },
  },
  "chart-readout": {},
  "chart-readout-when": {},
  "chart-readout-rows": {},
  "chart-readout-name": {},
  "chart-readout-value": {},
  "chart-table": {},
  "chart-live": {},
  // Drawn in the svg recharts gives.
  "chart-layer": {},
  "chart-tick": {},
  "chart-grid-line": {},
  "chart-band-cue": {},
  "chart-band-stub": {},
  "chart-line-cue": {},
  "chart-dot": {},
  "chart-row-cue": {},
  // What is selected: its ground, and the line round it, one with a `data-halo` in the surface.
  "chart-selection": {},
  "chart-selection-edge": {},
  // A day read on a heatmap beside the chart, `data-over` over a stack of areas.
  "chart-day-cue": {},
  "chart-hatch": {},
  "chart-bar": {},
  "chart-area": {
    mark: { values: ["area", "band"] },
  },
  "chart-line": {},

  "time-chart": {},
  // On DelayedSkeleton's and Skeleton's looks.
  "time-chart-placeholder": {},
  "time-chart-placeholder-bar": {},

  "category-chart": {},
  // On DelayedSkeleton's look.
  "category-chart-placeholder": {},
  "category-chart-name": {},
  "category-chart-bar": {},
  "category-chart-value": {},

  "calendar-heatmap": {},
  "calendar-heatmap-scroller": {},
  "calendar-heatmap-year": {},
  // On DelayedSkeleton's and Skeleton's looks.
  "calendar-heatmap-placeholder": {},
  "calendar-heatmap-placeholder-block": {},
  "calendar-heatmap-grid": {},
  "calendar-heatmap-weekday": {},
  "calendar-heatmap-month": {},
  // Drawn once a day of the year, so it carries no data-slot.
  "calendar-heatmap-cell": {},
  // What is selected, in an svg laid under the days and another over them: its ground, the line
  // round it, as a chart's, and over a day it takes a part of, the hours left out.
  "calendar-heatmap-marks": {},
  "calendar-heatmap-selection": {},
  "calendar-heatmap-selection-edge": {},
  "calendar-heatmap-rest": {},
  // The days a chart's bucket beside it runs over, where it is longer than one.
  "calendar-heatmap-days-cue": {},
  // On the charts' own legend and readout.
  "calendar-heatmap-legend": {},
  "calendar-heatmap-readout": {},
  "calendar-heatmap-legend-item": {},
  "calendar-heatmap-legend-mark": {},

  sparkline: {},
  "sparkline-bars": {},
  "sparkline-bar": {},
  "sparkline-plot": {},
  "sparkline-line": {},
  "sparkline-dot": {},
} as const satisfies ContractParts;

/** Every look: one a chart, and `chart`, what several of them share. */
export const LOOKS = [
  "chart",
  "time-chart",
  "category-chart",
  "calendar-heatmap",
  "sparkline",
] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "chart-plot": "chart",
  "chart-empty": "chart",
  "chart-legend": "chart",
  "chart-legend-item": "chart",
  "chart-legend-mark": "chart",
  "chart-readout": "chart",
  "chart-readout-when": "chart",
  "chart-readout-rows": "chart",
  "chart-readout-name": "chart",
  "chart-readout-value": "chart",
  "chart-table": "chart",
  "chart-live": "chart",
  "chart-layer": "chart",
  "chart-tick": "chart",
  "chart-grid-line": "chart",
  "chart-band-cue": "chart",
  "chart-band-stub": "chart",
  "chart-line-cue": "chart",
  "chart-dot": "chart",
  "chart-row-cue": "chart",
  "chart-selection": "chart",
  "chart-selection-edge": "chart",
  "chart-day-cue": "chart",
  "chart-hatch": "chart",
  "chart-bar": "chart",
  "chart-area": "chart",
  "chart-line": "chart",
  "time-chart-placeholder": "time-chart",
  "time-chart-placeholder-bar": "time-chart",
  "category-chart-placeholder": "category-chart",
  "category-chart-name": "category-chart",
  "category-chart-bar": "category-chart",
  "category-chart-value": "category-chart",
  "calendar-heatmap-scroller": "calendar-heatmap",
  "calendar-heatmap-year": "calendar-heatmap",
  "calendar-heatmap-placeholder": "calendar-heatmap",
  "calendar-heatmap-placeholder-block": "calendar-heatmap",
  "calendar-heatmap-grid": "calendar-heatmap",
  "calendar-heatmap-weekday": "calendar-heatmap",
  "calendar-heatmap-month": "calendar-heatmap",
  "calendar-heatmap-cell": "calendar-heatmap",
  "calendar-heatmap-marks": "calendar-heatmap",
  "calendar-heatmap-selection": "calendar-heatmap",
  "calendar-heatmap-selection-edge": "calendar-heatmap",
  "calendar-heatmap-rest": "calendar-heatmap",
  "calendar-heatmap-days-cue": "calendar-heatmap",
  "calendar-heatmap-legend": "calendar-heatmap",
  "calendar-heatmap-readout": "calendar-heatmap",
  "calendar-heatmap-legend-item": "calendar-heatmap",
  "calendar-heatmap-legend-mark": "calendar-heatmap",
  "sparkline-bars": "sparkline",
  "sparkline-bar": "sparkline",
  "sparkline-plot": "sparkline",
  "sparkline-line": "sparkline",
  "sparkline-dot": "sparkline",
};
