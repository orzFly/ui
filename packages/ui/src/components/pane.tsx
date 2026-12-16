import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";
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

// Inside a card a pane rules off each edge it meets another at, and fills a
// sidebar only while it stands beside the rest: a sidebar that fills a
// phone's screen, or sits above the rest, is no column. A status bar is a
// quiet band along its pane's foot, its rule its own. On touch a toolbar is
// at least the touch spacing tall, so a box that clips at its edge leaves its
// controls whole; the room at its ends is the caller's padding.
const LOOK: Record<PaneVariant, string> = {
  toolbar: "touch:min-h-touch",
  statusbar: "border-t bg-muted text-muted-foreground text-ui-sm",
  sidebar: "",
};

// From md up a group tiles the window: each region it holds meets the next on
// a hairline, with no gap and no margin, square. Each draws the seam round
// itself, a pixel from its neighbour's (`shadow-seam`), in place of the edges
// it rules off inside a card; room the regions leave shows the page's ground.
// What is read and worked on is a pane on the card; a sidebar, the way
// around, takes the sidebar's fill and hands its state fill to its rows (see
// SIDEBAR_FILL); a toolbar takes the card, a status bar its own band. A
// window floats over the group and a masthead heads it, so neither is
// tiled. A part that paints the ground it sits on (bg-background) paints its
// pane's. On a phone the group is one sheet, the screen. Every class is
// written out whole, for Tailwind to find.
const GROUP =
  "bg-card text-foreground [--background:var(--card)] md:gap-px md:bg-background md:[--background:inherit] md:[&>:not([data-slot=window]):not([data-slot=masthead])]:border-0 md:[&>:not([data-slot=window]):not([data-slot=masthead])]:shadow-seam md:[&>:not([data-variant=sidebar]):not([data-slot=window]):not([data-slot=masthead]):not([data-slot=banner]):not([data-variant=toolbar]):not([data-variant=statusbar])]:overflow-clip md:[&>:not([data-variant=sidebar]):not([data-slot=window]):not([data-slot=masthead]):not([data-slot=banner]):not([data-variant=statusbar])]:bg-card md:[&>:not([data-variant=sidebar]):not([data-slot=window]):not([data-slot=masthead]):not([data-slot=banner]):not([data-variant=statusbar])]:[--background:var(--card)] md:[&>[data-variant=sidebar]]:bg-sidebar md:[&>[data-variant=sidebar]]:text-sidebar-foreground md:[&>[data-variant=sidebar]]:[--accent:var(--sidebar-accent)] md:[&>[data-variant=sidebar]]:[--accent-foreground:var(--sidebar-accent-foreground)] md:[&>[data-variant=sidebar]]:[--tree-ground:var(--sidebar)] md:[&>[data-variant=sidebar]]:[--background:var(--sidebar)]";

const EDGE: Record<
  PaneBreakpoint,
  Record<Exclude<PaneEdge, "none">, readonly [on: string, off: string]>
> = {
  initial: {
    top: ["border-t", "border-t-0"],
    bottom: ["border-b", "border-b-0"],
    start: ["border-s", "border-s-0"],
    end: ["border-e", "border-e-0"],
  },
  sm: {
    top: ["sm:border-t", "sm:border-t-0"],
    bottom: ["sm:border-b", "sm:border-b-0"],
    start: ["sm:border-s", "sm:border-s-0"],
    end: ["sm:border-e", "sm:border-e-0"],
  },
  md: {
    top: ["md:border-t", "md:border-t-0"],
    bottom: ["md:border-b", "md:border-b-0"],
    start: ["md:border-s", "md:border-s-0"],
    end: ["md:border-e", "md:border-e-0"],
  },
  lg: {
    top: ["lg:border-t", "lg:border-t-0"],
    bottom: ["lg:border-b", "lg:border-b-0"],
    start: ["lg:border-s", "lg:border-s-0"],
    end: ["lg:border-e", "lg:border-e-0"],
  },
  xl: {
    top: ["xl:border-t", "xl:border-t-0"],
    bottom: ["xl:border-b", "xl:border-b-0"],
    start: ["xl:border-s", "xl:border-s-0"],
    end: ["xl:border-e", "xl:border-e-0"],
  },
};

// A filled sidebar hands its own state fill to the rows it holds as the
// accent they highlight and select with: the page's accent is drawn for the
// page's ground, and on a sidebar's it can measure barely over 1:1. Its fill
// goes along too, as the ground a tree paints its pinned branches on.
const SIDEBAR_FILL: Record<PaneBreakpoint, readonly [on: string, off: string]> =
  {
    initial: [
      "bg-sidebar text-sidebar-foreground [--accent:var(--sidebar-accent)] [--accent-foreground:var(--sidebar-accent-foreground)] [--tree-ground:var(--sidebar)]",
      "",
    ],
    sm: [
      "sm:bg-sidebar sm:text-sidebar-foreground sm:[--accent:var(--sidebar-accent)] sm:[--accent-foreground:var(--sidebar-accent-foreground)] sm:[--tree-ground:var(--sidebar)]",
      "sm:bg-transparent sm:text-inherit sm:[--accent:inherit] sm:[--accent-foreground:inherit] sm:[--tree-ground:inherit]",
    ],
    md: [
      "md:bg-sidebar md:text-sidebar-foreground md:[--accent:var(--sidebar-accent)] md:[--accent-foreground:var(--sidebar-accent-foreground)] md:[--tree-ground:var(--sidebar)]",
      "md:bg-transparent md:text-inherit md:[--accent:inherit] md:[--accent-foreground:inherit] md:[--tree-ground:inherit]",
    ],
    lg: [
      "lg:bg-sidebar lg:text-sidebar-foreground lg:[--accent:var(--sidebar-accent)] lg:[--accent-foreground:var(--sidebar-accent-foreground)] lg:[--tree-ground:var(--sidebar)]",
      "lg:bg-transparent lg:text-inherit lg:[--accent:inherit] lg:[--accent-foreground:inherit] lg:[--tree-ground:inherit]",
    ],
    xl: [
      "xl:bg-sidebar xl:text-sidebar-foreground xl:[--accent:var(--sidebar-accent)] xl:[--accent-foreground:var(--sidebar-accent-foreground)] xl:[--tree-ground:var(--sidebar)]",
      "xl:bg-transparent xl:text-inherit xl:[--accent:inherit] xl:[--accent-foreground:inherit] xl:[--tree-ground:inherit]",
    ],
  };

const beside = (edge: PaneEdge) => edge === "start" || edge === "end";

function edgeClasses(edge: PaneResponsive<PaneEdge>, sidebar: boolean) {
  const classes: string[] = [];
  let was: PaneEdge = "none";
  for (const [at, side] of steps(edge)) {
    if (side === was) continue;
    if (was !== "none") classes.push(EDGE[at][was][1]);
    if (side !== "none") classes.push(EDGE[at][side][0]);
    if (sidebar && beside(side) !== beside(was)) {
      classes.push(SIDEBAR_FILL[at][beside(side) ? 0 : 1]);
    }
    was = side;
  }
  return classes;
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
      data-slot="pane"
      data-variant={variant}
      className={cn(
        variant && LOOK[variant],
        edgeClasses(edge, variant === "sidebar"),
        className,
      )}
      {...props}
    />
  );
}

/**
 * The box an app's panes sit side by side in. From `md` up it tiles what it
 * directly holds on hairline seams, square and flush, each pane on the card,
 * a `sidebar` `Pane` on the sidebar's fill, and leaves a `Window` and a
 * `Masthead` as they are; on a phone it is one sheet. A pane's own `edge` is
 * for inside a card or a phone's sheet: in the group the seam is the edge.
 * With `asChild` it is the caller's element.
 */
function PaneGroup({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp data-slot="pane-group" className={cn(GROUP, className)} {...props} />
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
