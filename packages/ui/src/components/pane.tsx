import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * What a region of an app's frame is for, which decides how it is drawn.
 * `app` is the frame itself, the box its other panes sit side by side in;
 * `document` holds what is read or written (a message, a diff, an
 * editor); `toolbar` holds the controls that act on it; `statusbar` says
 * how it stands, in a line along the window's foot (a line count, the
 * first error); `sidebar` is the column of places to go beside the rest (an
 * app's folders, a settings screen's sections, a file list); `panel` holds
 * everything else on the window's face (a details column, a composer's rows
 * of fields). `window` is a window of the app's own that floats over the
 * rest (a composer docked in a corner), and `titlebar` its caption: its
 * title and the buttons that minimise, resize or close it. `banner` is the
 * bar across the top of a site or app that its pages scroll under (a logo,
 * the sections, search); it keeps the height its caller gives it, which
 * whatever sticks below it is offset by. `viewport` is a frame round the
 * whole window, the page's root box: a `banner` it holds as a child is the
 * frame's top, and the page is the screen inside the frame. The caller sets
 * where the frame starts, the banner's height where it stands still, as
 * `--viewport-top`. Where the banner moves (`useAutoHideHeader` slides it
 * away, a keyboard's pan carries it), mark the frame `data-header-follow`
 * too, and its top edge rides the banner. `edge` and `docked` do nothing for
 * it.
 */
type PaneVariant =
  | "app"
  | "banner"
  | "viewport"
  | "document"
  | "toolbar"
  | "statusbar"
  | "sidebar"
  | "panel"
  | "window"
  | "titlebar";

type PaneBreakpoint = "initial" | "sm" | "md" | "lg" | "xl";

/**
 * One value, or the value from each breakpoint up, as
 * `{ initial: "bottom", md: "end" }`: a pane's place moves as the layout
 * puts its panes side by side.
 */
type PaneResponsive<T> = T | Partial<Record<PaneBreakpoint, T>>;

/** The side of a pane that meets the pane beside it, `"none"` where none does. */
type PaneEdge = "top" | "bottom" | "start" | "end" | "none";

/**
 * The edge of the window a `window` is docked against, which draws no edge
 * or rounding there; `"fill"` when it fills the window, `"none"` when it
 * floats.
 */
type PaneDocked = "top" | "bottom" | "start" | "end" | "fill" | "none";

const BREAKPOINTS: readonly PaneBreakpoint[] = [
  "initial",
  "sm",
  "md",
  "lg",
  "xl",
];

// An app is laid out as modules on the page's ground: what
// is read and worked on, each pane the app sets beside another, is a card a
// module gap from the next, and a sidebar, the way around, stands on the
// ground between them with no fill or rule of its own. A part that paints
// the ground it sits on (bg-background) paints its card's, or in a window
// the window's. On a phone the app is one sheet, the screen, with no ground
// round it. Inside a card it rules off each edge a pane meets another at,
// and fills a sidebar only while it stands beside the rest: a sidebar that
// fills a phone's screen, or sits above the rest, is no column. A titlebar
// heads its window and a status bar runs along its foot, so their rules are
// their own. On touch a toolbar and a titlebar are at least the touch
// spacing tall, so a box that clips at their edge leaves their controls'
// whole; the room at their ends is the caller's padding. A viewport frames
// the window in the primary's deep colour, its sides and foot the viewport
// gap wide, round a rounded screen the page scrolls in; the frame is one
// box fixed to the window, under the banner and over the page, and the
// page keeps the window's own scroller; its top settles with a moving
// banner's, on the same transition. A banner that is a viewport's child
// is the frame's top, the full width of the window: opaque in the frame's
// colour, and what it holds is drawn on the frame (theme.css,
// `on-viewport`). Every class is written out whole, for Tailwind to find.
const LOOK: Record<PaneVariant, string> = {
  app: "bg-card text-foreground [--background:var(--card)] md:gap-module md:bg-background md:p-module md:[--background:inherit] md:[&>:not([data-variant=sidebar]):not([data-variant=window]):not([data-variant=toolbar]):not([data-variant=statusbar])]:overflow-clip md:[&>:not([data-variant=sidebar]):not([data-variant=window]):not([data-variant=toolbar]):not([data-variant=statusbar])]:rounded-surface md:[&>:not([data-variant=sidebar]):not([data-variant=window]):not([data-variant=toolbar]):not([data-variant=statusbar])]:border md:[&>:not([data-variant=sidebar]):not([data-variant=window]):not([data-variant=toolbar]):not([data-variant=statusbar])]:bg-card md:[&>:not([data-variant=sidebar]):not([data-variant=window]):not([data-variant=toolbar]):not([data-variant=statusbar])]:shadow-surface md:[&>:not([data-variant=sidebar]):not([data-variant=window]):not([data-variant=toolbar]):not([data-variant=statusbar])]:[--background:var(--card)] md:[&>[data-variant=sidebar]]:border-0 md:[&>[data-variant=sidebar]]:bg-transparent",
  banner:
    "bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 [:where([data-variant=viewport])>&]:-mx-(--viewport-gap) [:where([data-variant=viewport])>&]:border-transparent [:where([data-variant=viewport])>&]:bg-viewport [:where([data-variant=viewport])>&]:text-viewport-foreground [:where([data-variant=viewport])>&]:backdrop-blur-none [:where([data-variant=viewport])>&]:transition-colors [:where([data-variant=viewport])>&]:duration-200 [:where([data-variant=viewport])>&]:ease-out [:where([data-variant=viewport])>&]:motion-reduce:transition-none [:where([data-variant=viewport])>&]:viewport-band [:where([data-variant=viewport])>&]:*:on-viewport",
  viewport:
    "px-(--viewport-gap) pb-(--viewport-gap) before:pointer-events-none before:fixed before:top-[calc(var(--viewport-top,0px)+var(--vv-top,0px)-var(--header-hide,0px))] before:right-(--viewport-gap) before:bottom-(--viewport-gap) before:left-(--viewport-gap) before:z-39 before:rounded-viewport before:shadow-viewport before:transition-shadow before:duration-200 before:ease-out before:content-[''] motion-reduce:before:transition-none motion-safe:[:where([data-header-settling])_&[data-header-follow]]:before:[transition:top_150ms_ease-out,box-shadow_200ms_var(--ease-out)]",
  document: "",
  toolbar: "touch:min-h-touch",
  statusbar: "border-t text-muted-foreground text-ui-sm",
  sidebar: "",
  panel: "",
  window: "bg-popover shadow-overlay [--background:var(--popover)]",
  titlebar: "border-b border-border/60 touch:min-h-touch",
};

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

const DOCKED: Record<PaneBreakpoint, Record<PaneDocked, string>> = {
  initial: {
    none: "rounded-overlay border",
    fill: "rounded-none border-0",
    top: "rounded-overlay rounded-t-none border border-t-0",
    bottom: "rounded-overlay rounded-b-none border border-b-0",
    start: "rounded-overlay rounded-s-none border border-s-0",
    end: "rounded-overlay rounded-e-none border border-e-0",
  },
  sm: {
    none: "sm:rounded-overlay sm:border",
    fill: "sm:rounded-none sm:border-0",
    top: "sm:rounded-overlay sm:rounded-t-none sm:border sm:border-t-0",
    bottom: "sm:rounded-overlay sm:rounded-b-none sm:border sm:border-b-0",
    start: "sm:rounded-overlay sm:rounded-s-none sm:border sm:border-s-0",
    end: "sm:rounded-overlay sm:rounded-e-none sm:border sm:border-e-0",
  },
  md: {
    none: "md:rounded-overlay md:border",
    fill: "md:rounded-none md:border-0",
    top: "md:rounded-overlay md:rounded-t-none md:border md:border-t-0",
    bottom: "md:rounded-overlay md:rounded-b-none md:border md:border-b-0",
    start: "md:rounded-overlay md:rounded-s-none md:border md:border-s-0",
    end: "md:rounded-overlay md:rounded-e-none md:border md:border-e-0",
  },
  lg: {
    none: "lg:rounded-overlay lg:border",
    fill: "lg:rounded-none lg:border-0",
    top: "lg:rounded-overlay lg:rounded-t-none lg:border lg:border-t-0",
    bottom: "lg:rounded-overlay lg:rounded-b-none lg:border lg:border-b-0",
    start: "lg:rounded-overlay lg:rounded-s-none lg:border lg:border-s-0",
    end: "lg:rounded-overlay lg:rounded-e-none lg:border lg:border-e-0",
  },
  xl: {
    none: "xl:rounded-overlay xl:border",
    fill: "xl:rounded-none xl:border-0",
    top: "xl:rounded-overlay xl:rounded-t-none xl:border xl:border-t-0",
    bottom: "xl:rounded-overlay xl:rounded-b-none xl:border xl:border-b-0",
    start: "xl:rounded-overlay xl:rounded-s-none xl:border xl:border-s-0",
    end: "xl:rounded-overlay xl:rounded-e-none xl:border xl:border-e-0",
  },
};

/** Each breakpoint a value is given at, smallest first. */
function steps<T extends string>(
  value: PaneResponsive<T>,
): [PaneBreakpoint, T][] {
  if (typeof value === "string") return [["initial", value]];
  return BREAKPOINTS.flatMap((at) => {
    const each = value[at];
    return each === undefined ? [] : [[at, each] as [PaneBreakpoint, T]];
  });
}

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

function dockedClasses(docked: PaneResponsive<PaneDocked>) {
  return steps(docked).map(([at, side]) => DOCKED[at][side]);
}

/** A region of an app's frame, drawn for its purpose. With `asChild` it is the caller's element. */
function Pane({
  variant,
  edge = "none",
  docked = "none",
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  variant: PaneVariant;
  /** The side that meets the pane beside it, where it is ruled off. */
  edge?: PaneResponsive<PaneEdge>;
  /** A `window`'s: the edge of the window it is docked against. */
  docked?: PaneResponsive<PaneDocked>;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="pane"
      data-variant={variant}
      className={cn(
        LOOK[variant],
        variant === "window" && dockedClasses(docked),
        edgeClasses(edge, variant === "sidebar"),
        className,
      )}
      {...props}
    />
  );
}

export {
  Pane,
  type PaneBreakpoint,
  type PaneDocked,
  type PaneEdge,
  type PaneResponsive,
  type PaneVariant,
};
