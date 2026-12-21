import "#base/frame.css";
import "#look/frame.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import { cn } from "../lib/utils.ts";
import { partClass } from "../names/index.ts";
import { FrameBarContext, FrameIntentContext } from "./frame-bar-context.ts";
import type { SurfaceIntent } from "./intent.ts";
import { Toolbar } from "./toolbar.tsx";

/** Which edge of its frame a `FrameBar` runs along: its lid, or its foot. */
type FrameBarSide = "top" | "bottom";

/**
 * How what a frame holds stands: `success` finished as it should, `warning`
 * wants the reader before it can go on, `danger` failed.
 */
type FrameIntent = SurfaceIntent;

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
  top: "min-h-row border-b border-border bg-key text-ui-sm text-muted-foreground shadow-lid select-none [--frame-band:oklch(from_var(--card)_calc(l_+_var(--step-key))_var(--ground-c,c)_var(--ground-h,h))] *:[--card:var(--frame-band)] touch:min-h-touch",
  bottom:
    "min-h-row border-t border-border bg-key text-ui-sm text-muted-foreground shadow-lid select-none [--frame-band:oklch(from_var(--card)_calc(l_+_var(--step-key))_var(--ground-c,c)_var(--ground-h,h))] *:[--card:var(--frame-band)] touch:min-h-touch",
};

// The lid and the foot of a frame in an intent: the status colour's tint,
// its keys stepped from it, ruled off in the frame's edge. Their words, the
// marker and any quiet ink take the colour's ink, a name written in the
// foreground included (inside the item's text the foreground is the words'
// own colour): the ink holds 4.5:1 on the tint in every palette, where the
// grey does not (test/intent-contrast.test.ts). Their flat and outline
// commands rest in the foreground, so the frame lends them no intent; a
// primary or secondary key, or one with an intent of its own, keeps its look.
// The colour is the frame's `--intent`, which its look sets (css/frame.css).
const INTENT_BAR =
  "border-intent-edge bg-intent-tint text-intent-ink [--frame-band:color-mix(in_oklab,var(--intent)_var(--share-tint),var(--card))] [--muted-foreground:oklch(from_color-mix(in_oklab,var(--intent),var(--foreground)_35%)_clamp(var(--tint-ink-least),l,var(--tint-ink-most))_c_h)] [&_[data-slot=toolbar-item-text]]:[--foreground:currentColor] [&_:is(button,a):is(.orz-button--variant-ghost,.orz-button--variant-outline):not(.orz-button--intent-success,.orz-button--intent-warning,.orz-button--intent-danger)]:text-foreground";

/**
 * A box set in the flow of a surface (a card, a pane, a sheet) rather than
 * filling it: a block in a document, a comment, a reply box, a set of tabs
 * with their panels. Its lid and its foot are `FrameBar`s, and what lies
 * between them runs edge to edge. `inset` is a sample shown on its own, such
 * as a preview of an editor's text. With `asChild` it is the caller's element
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
  /** A sample shown on its own: a quiet ground, edged and not lifted. */
  inset?: boolean;
  /**
   * How what it holds stands. Its edge, its lid and its foot take the status
   * colour and what it holds a wash of it; the words on the lid take the
   * colour's ink and must say the status, which the colour alone does not.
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
        data-slot="frame"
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
  // ancestor's attribute, which would reach the lid of a frame set inside
  // one in an intent.
  const intent = React.useContext(FrameIntentContext);
  return (
    <FrameBarContext.Provider value>
      <Toolbar
        data-slot="frame-bar"
        // Kept where a caller names the slot after itself, as a block's header
        // does: tabs standing on the bar find it by this.
        data-frame-bar={side}
        data-intent={intent}
        size={size}
        pane={false}
        className={cn(
          FRAME_BAR[side],
          intent && INTENT_BAR,
          "py-0.5 pr-1 pl-2",
          className,
        )}
        {...props}
      />
    </FrameBarContext.Provider>
  );
}

export { FRAME_BAR, Frame, FrameBar, type FrameBarSide, type FrameIntent };
