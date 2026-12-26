import "#base/window.css";
import "#look/window.css";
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
 * The side a `Window` is docked against, which has no round corner
 * there; `"fill"` when it fills the space it is docked in, which has neither
 * lip nor shade, `"none"` when it floats.
 */
type WindowDocked = "top" | "bottom" | "start" | "end" | "fill" | "none";

// The contract's dimension for each breakpoint's step: a window carries only
// the steps it is given, so one given from md alone draws no frame below md.
const DOCKED_AT = {
  initial: "docked",
  sm: "docked-sm",
  md: "docked-md",
  lg: "docked-lg",
  xl: "docked-xl",
} as const satisfies Record<PaneBreakpoint, keyof PartInput<"window">>;

function dockedSteps(docked: PaneResponsive<WindowDocked>) {
  const given: PartInput<"window"> = {};
  for (const [at, side] of steps(docked)) given[DOCKED_AT[at]] = side;
  return given;
}

/**
 * A window of the app's own that floats over the rest (a composer docked in
 * a corner): a block in a groove, whose lip is the window's border. An app that lays blocks of its own
 * in it takes the lip away and shows the groove through (`border-0 bg-none`). With `asChild` it is
 * the caller's element.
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
      data-slot={slotOf("window")}
      className={clsx(partClass("window", dockedSteps(docked)), className)}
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
      data-slot={slotOf("window-title-bar")}
      className={clsx(partClass("window-title-bar"), className)}
      {...props}
    />
  );
}

export { Window, type WindowDocked, WindowTitleBar };
