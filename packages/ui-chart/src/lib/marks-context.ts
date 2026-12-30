import * as React from "react";
import type { Via } from "./reading.tsx";
import type { Span } from "./spans.ts";

/** What the marks on a chart follow, from step to step of a pointer. */
export interface Marks {
  /** The row read, or `null`. */
  index: number | null;
  via: Via | null;
  /** Whether the row's own cue is drawn: not over a day read on a heatmap, which has its band. */
  cue: boolean;
  /** The day read on a heatmap beside the chart, for its band. */
  day: Span | null;
  /** The stretch selected, or being selected. */
  selected: Span | null;
  /** What a slider says of itself, on a chart a reader can select on. */
  slider: { now: number; max: number; text: string } | null;
}

/**
 * What is read and selected, for the parts drawn inside a chart. recharts' tree, with every bar and every line
 * in it, is kept from one step of a pointer to the next, and only what reads this draws again.
 */
export const MarksContext = React.createContext<Marks>({
  index: null,
  via: null,
  cue: false,
  day: null,
  selected: null,
  slider: null,
});
