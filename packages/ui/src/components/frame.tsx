import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";
import { FrameBarContext } from "./frame-bar-context.ts";
import { Toolbar } from "./toolbar.tsx";

/** Which edge of its frame a `FrameBar` runs along: its lid, or its foot. */
type FrameBarSide = "top" | "bottom";

// The card's own colour, handed to what is drawn inside as the ground, in the
// hairline rule a card is edged in and lifted a hair, so a box reads the same
// on the page and in a card. Not the key's edge: that is drawn to show where a
// control is, and round a page of code blocks it outweighed the text. Clipped,
// so its bars and what runs edge to edge between them keep to its corners;
// the ring is a shadow, which the clip leaves whole. A sample shown on its own
// sits lower: a quiet ground with a rule round it, and no lift.
const LOOK = {
  raised:
    "relative overflow-hidden rounded-frame bg-card shadow-lift ring-1 ring-border [--background:var(--card)]",
  inset: "relative overflow-hidden rounded-frame border bg-muted/40",
} as const;

/**
 * The band a frame's lid or foot is drawn as, for a strip on a frame that is
 * not a toolbar, such as a full-width button along its foot: a raised grey
 * band, a key's colour stepped from the frame's card, ruled off in the
 * frame's hairline. What stands on it steps its own keys from the band rather
 * than the card, so a command under the pointer still rises out of it; a
 * ghost command takes the band's muted colour until hovered. A row tall, and
 * on touch as tall as a hit area, since the frame clips.
 */
const FRAME_BAR: Record<FrameBarSide, string> = {
  // The spaces in calc() are written as underscores: a calc() whose + has
  // no space round it is invalid, and the band would draw no colour at all.
  top: "min-h-row border-b border-border bg-key text-ui-sm text-muted-foreground shadow-raised select-none [--frame-band:oklch(from_var(--card)_calc(l_+_var(--step-key))_var(--ground-c,c)_var(--ground-h,h))] *:[--card:var(--frame-band)] touch:min-h-touch",
  bottom:
    "min-h-row border-t border-border bg-key text-ui-sm text-muted-foreground shadow-raised select-none [--frame-band:oklch(from_var(--card)_calc(l_+_var(--step-key))_var(--ground-c,c)_var(--ground-h,h))] *:[--card:var(--frame-band)] touch:min-h-touch",
};

/**
 * A box set in the flow of a surface (a card, a pane, a sheet) rather than
 * filling it: a block in a document, a comment, a reply box, a set of tabs
 * with their panels. Its lid and its foot are `FrameBar`s, and what lies
 * between them runs edge to edge. `inset` is a sample shown on its own, such
 * as a preview of an editor's text. With `asChild` it is the caller's element
 * (an `article`, a `form`).
 */
function Frame({
  inset = false,
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  /** A sample shown on its own: a quiet ground, edged and not lifted. */
  inset?: boolean;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="frame"
      data-inset={inset ? "" : undefined}
      className={cn(inset ? LOOK.inset : LOOK.raised, className)}
      {...props}
    />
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
  return (
    <FrameBarContext.Provider value>
      <Toolbar
        data-slot="frame-bar"
        // Kept where a caller names the slot after itself, as a block's header
        // does: tabs standing on the bar find it by this.
        data-frame-bar={side}
        size={size}
        pane={false}
        className={cn(FRAME_BAR[side], "py-0.5 pr-1 pl-2", className)}
        {...props}
      />
    </FrameBarContext.Provider>
  );
}

export { FRAME_BAR, Frame, FrameBar, type FrameBarSide };
