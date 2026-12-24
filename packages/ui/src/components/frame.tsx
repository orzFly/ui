import "#base/frame.css";
import "#look/frame.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import type { PartState } from "../contract.ts";
import { partClass, slotOf } from "../names/index.ts";
import { FrameBarContext, FrameIntentContext } from "./frame-bar-context.ts";
import type { SurfaceIntent } from "./intent.ts";
import { Toolbar } from "./toolbar.tsx";

/** Which edge of its frame a `FrameBar` runs along: its lid, or its foot. */
type FrameBarSide = PartState<"frame-bar">["side"];

/**
 * How what a frame holds stands: `success` finished as it should, `warning`
 * wants the reader before it can go on, `danger` failed.
 */
type FrameIntent = SurfaceIntent;

/**
 * The classes a frame's lid or foot is drawn with, for a strip on a frame that
 * is not a toolbar, such as a full-width button along its foot: the groove
 * round the frame's block, wider at that end, a row tall and on touch as tall
 * as a hit area, with the room between it and the block. It sets nothing a
 * strip lays itself out by along its line (its display, the padding at its
 * ends), which a `FrameBar` takes from its toolbar.
 */
function frameBarClass(side: FrameBarSide = "top"): string {
  // A function of this module rather than `partClass` itself: the file that
  // draws the strip imports it, and with it this module's look.
  return partClass("frame-bar", { side });
}

/**
 * A box set in the flow of a surface (a card, a pane, a sheet) rather than
 * filling it: a block in a document, a comment, a reply box, a set of tabs
 * with their panels. It is one block in a groove; its lid and its foot are
 * `FrameBar`s, in the groove, and what lies between them runs edge to edge.
 * `inset` is a sample shown on its own, such as a preview of an editor's text,
 * on the groove's floor with no block. A class that fills the frame fills its
 * block. With `asChild` it is the caller's element
 * (an `article`, a `form`), whose own display wins over the frame's. It clips
 * what it holds without being a scroller, so a sticky part inside sticks to
 * the page's; one made resizable with `resize-x` takes `overflow-hidden` too.
 */
function Frame({
  inset = false,
  intent,
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  /** A sample shown on its own: the groove alone, the sample on its floor. */
  inset?: boolean;
  /**
   * How what it holds stands. The groove takes the status colour, its lid and
   * its foot with it; the words on the lid take the colour's ink and must say
   * the status, which the colour alone does not.
   * Its buttons and links keep the theme's colours, and a frame inside it
   * its own.
   */
  intent?: FrameIntent;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <FrameIntentContext.Provider value={intent}>
      <Comp
        data-slot={slotOf("frame")}
        data-inset={inset ? "" : undefined}
        className={clsx(partClass("frame", { intent }), className)}
        {...props}
      />
    </FrameIntentContext.Provider>
  );
}

/**
 * A strip on a `Frame`: its lid, or with `side="bottom"` its foot. It is an
 * `xs` `Toolbar`, so what it holds are toolbar parts (`ToolbarItem`,
 * `ToolbarButton`, a `TabsList`), which give way by the toolbar's rules. Name
 * it with `aria-label` or `aria-labelledby` as any toolbar.
 */
function FrameBar({
  side = "top",
  size = "xs",
  className,
  ...props
}: Omit<React.ComponentProps<typeof Toolbar>, "pane" | "edge"> & {
  side?: FrameBarSide;
}) {
  // Its own frame's, which every frame provides, rather than read off an
  // ancestor's class, which would reach the lid of a frame set inside one in
  // an intent.
  const intent = React.useContext(FrameIntentContext);
  return (
    <FrameBarContext.Provider value>
      <Toolbar
        data-slot={slotOf("frame-bar")}
        size={size}
        pane={false}
        // Its part's class stays where a caller names the slot after itself,
        // as a block's header does: tabs standing on the bar find it by it.
        className={clsx(partClass("frame-bar", { side, intent }), className)}
        {...props}
      />
    </FrameBarContext.Provider>
  );
}

export { Frame, FrameBar, type FrameBarSide, type FrameIntent, frameBarClass };
