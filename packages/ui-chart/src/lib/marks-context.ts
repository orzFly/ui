import * as React from "react";
import type { Via } from "./reading.tsx";

/** What the marks over a chart follow, from step to step of a pointer. */
export interface Marks {
  /** The row read, or `null`. */
  index: number | null;
  via: Via | null;
}

/**
 * What is read, for the parts drawn inside a chart. recharts' tree, with every bar and every line
 * in it, is kept from one step of a pointer to the next, and only what reads this draws again.
 */
export const MarksContext = React.createContext<Marks>({
  index: null,
  via: null,
});
