import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";
import {
  type PaneBreakpoint,
  type PaneResponsive,
  steps,
} from "./responsive.ts";

/**
 * The side a `Window` is docked against, which draws no edge or rounding
 * there; `"fill"` when it fills the space it is docked in, `"none"` when it
 * floats.
 */
type WindowDocked = "top" | "bottom" | "start" | "end" | "fill" | "none";

// Every class is written out whole, for Tailwind to find.
const DOCKED: Record<PaneBreakpoint, Record<WindowDocked, string>> = {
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

function dockedClasses(docked: PaneResponsive<WindowDocked>) {
  return steps(docked).map(([at, side]) => DOCKED[at][side]);
}

/**
 * A window of the app's own that floats over the rest (a composer docked in
 * a corner). With `asChild` it is the caller's element.
 */
function Window({
  docked = "none",
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  /** The side it is docked against. */
  docked?: PaneResponsive<WindowDocked>;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="window"
      className={cn(
        // Its fill is the ground what it holds stands on: a part that paints
        // the ground it sits on (bg-background) paints the window's.
        "bg-popover shadow-overlay [--background:var(--popover)]",
        dockedClasses(docked),
        className,
      )}
      {...props}
    />
  );
}

/**
 * A `Window`'s caption: its title and the buttons that minimise, resize or
 * close it. With `asChild` it is the caller's element.
 */
function WindowTitleBar({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="window-title-bar"
      className={cn(
        // It heads its window, so its rule is its own. On touch it is at
        // least the touch spacing tall, so a window that clips at its edge
        // leaves its buttons whole; the room at its ends is the caller's
        // padding.
        "border-b border-border/60 touch:min-h-touch",
        className,
      )}
      {...props}
    />
  );
}

export { Window, type WindowDocked, WindowTitleBar };
