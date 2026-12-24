import "#base/pane.css";
import "#look/pane.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";

import type { PartInput } from "../contract.ts";
import { partClass, slotOf } from "../names/index.ts";
import {
  type PaneBreakpoint,
  type PaneResponsive,
  steps,
} from "./responsive.ts";

/**
 * A strip or column along a pane, drawn for what it is: `toolbar` holds the
 * controls that act on the pane it runs along; `statusbar` says how that
 * stands, in a line along its foot (a line count, the first error);
 * `sidebar` is the column of places to go beside the rest (an app's
 * folders, a settings screen's sections, a file list).
 */
type PaneVariant = "sidebar" | "toolbar" | "statusbar";

/** The side of a pane that meets the pane beside it, `"none"` where none does. */
type PaneEdge = "top" | "bottom" | "start" | "end" | "none";

// The contract's dimension for each breakpoint's step: a pane carries only
// the steps it is given, so one given from md alone draws nothing below md.
const EDGE_AT = {
  initial: "edge",
  sm: "edge-sm",
  md: "edge-md",
  lg: "edge-lg",
  xl: "edge-xl",
} as const satisfies Record<PaneBreakpoint, keyof PartInput<"pane">>;

function edgeSteps(edge: PaneResponsive<PaneEdge>): PartInput<"pane"> {
  const given: PartInput<"pane"> = {};
  for (const [at, side] of steps(edge)) given[EDGE_AT[at]] = side;
  return given;
}

/**
 * A region of an app's face: what is read, written or worked on (a message,
 * a diff, an editor, a details column, a composer's rows of fields), or with
 * a `variant` a strip or column along one. With `asChild` it is the caller's
 * element.
 */
function Pane({
  variant,
  edge = "none",
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  variant?: PaneVariant;
  /** The side that meets the pane beside it, where it is ruled off. */
  edge?: PaneResponsive<PaneEdge>;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot={slotOf("pane")}
      className={clsx(
        partClass("pane", { variant, ...edgeSteps(edge) }),
        className,
      )}
      {...props}
    />
  );
}

/**
 * The box an app's panes sit side by side in. From `md` up it is the window's
 * shell: a `sidebar` and a `statusbar` `Pane` show it, and everything else it
 * directly holds is a sheet of paper laid on it, square and flush on hairline
 * seams, the one that follows a sidebar with its corner turned. It leaves a
 * `Window` and a `Masthead` as they are; on a phone it is one sheet. A pane's
 * own `edge` is for inside a card or a phone's sheet: in the group the seam is
 * the edge.
 * With `asChild` it is the caller's element.
 */
function PaneGroup({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot={slotOf("pane-group")}
      className={clsx(partClass("pane-group"), className)}
      {...props}
    />
  );
}

export {
  Pane,
  type PaneBreakpoint,
  type PaneEdge,
  PaneGroup,
  type PaneResponsive,
  type PaneVariant,
};
