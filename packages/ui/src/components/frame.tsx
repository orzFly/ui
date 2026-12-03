import { Slot } from "radix-ui";
import * as React from "react";

import { cn } from "../lib/utils.ts";
import { CAPTION_BUTTONS, CAPTION_WORD_BUTTONS } from "./caption.ts";
import { FrameBarContext, FrameIntentContext } from "./frame-bar-context.ts";
import { INTENT_COLOUR, type SurfaceIntent } from "./intent.ts";
import { Toolbar } from "./toolbar.tsx";

/** Which edge of its frame a `FrameBar` runs along: its lid, or its foot. */
type FrameBarSide = "top" | "bottom";

/**
 * How what a frame holds stands: `success` finished as it should, `warning`
 * wants the reader before it can go on, `danger` failed.
 */
type FrameIntent = SurfaceIntent;

// The card's own colour, handed to what is drawn inside as the ground, in the
// hairline rule a card is edged in and lifted a hair, so a box reads the same
// on the page and in a card. Not the key's edge: that is drawn to show where a
// control is, and round a page of code blocks it outweighed the text. Clipped,
// so its bars and what runs edge to edge between them keep to its corners;
// the ring is a shadow, which the clip leaves whole. Clipped rather than
// hidden, as a Card is: a hidden overflow makes the frame a scroll container
// that never scrolls, which a sticky part inside (a comparison's row under a
// side shown alone) sticks to instead of the page, and which a focus could
// scroll out of place. A clip makes no formatting context of its own, so
// `Frame` adds `flow-root`, or a margin inside (a code view's) would fall
// through its edge. A frame the caller resizes (`resize-x`) needs
// `overflow-hidden` back: a clipped box takes no resize handle. A sample shown
// on its own sits lower: a quiet ground with a rule round it, and no lift.
const LOOK = {
  raised:
    "relative overflow-clip rounded-frame bg-card shadow-lift ring-1 ring-border [--background:var(--card)]",
  inset: "relative overflow-clip rounded-frame border bg-muted/40",
} as const;

// A frame in an intent: its rule in the status colour, and what it holds on
// a wash of it, which it hands down as the ground (a current tab's panel, a
// fade). A frame inside it keeps its own card colour, so a log in a failed
// run's frame reads as a plate set into it. Under raymond the frame keeps
// the face and the edges it always had: its lid, a caption in the colour,
// says the status.
const INTENT_LOOK = {
  raised:
    "bg-intent-wash ring-intent-edge [--background:color-mix(in_oklab,var(--intent)_var(--share-wash),var(--card))] raymond:bg-card raymond:ring-border raymond:[--background:var(--card)]",
  inset:
    "border-intent-edge bg-intent-wash raymond:border-border raymond:bg-muted/40",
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

// The lid and the foot of a frame in an intent: the status colour's tint,
// its keys stepped from it, ruled off in the frame's edge. Their words, the
// marker and any quiet ink take the colour's ink, a name written in the
// foreground included (inside the item's text the foreground is the words'
// own colour): the ink holds 4.5:1 on the tint in every palette, where the
// grey does not (test/intent-contrast.test.ts). Their flat and outline
// commands rest in the foreground, so the frame lends them no intent; a
// primary or secondary key, or one with an intent of its own, keeps its look.
const INTENT_BAR =
  "border-intent-edge bg-intent-tint text-intent-ink [--frame-band:color-mix(in_oklab,var(--intent)_var(--share-tint),var(--card))] [--muted-foreground:oklch(from_color-mix(in_oklab,var(--intent),var(--foreground)_35%)_clamp(var(--tint-ink-least),l,var(--tint-ink-most))_c_h)] [&_[data-slot=toolbar-item-text]]:[--foreground:currentColor] [&_:is(button,a):is([data-variant=ghost],[data-variant=outline]):not([data-intent])]:text-foreground";

// Under raymond the lid is a window's caption in the status colour, with no
// bevel: its words bold and reversed out of the colour, its buttons the
// caption's. Its gradient has a dialog caption's three stops, to the colour
// mixed with white and half as much at 60% along, but only to a fifth of
// white: the words say the status and a narrow lid runs them to its end,
// where at two fifths of white they fell to 3:1 (test/intent-contrast.test.ts).
// The foot is the band it always was.
const INTENT_STYLE: Record<FrameBarSide, string> = {
  top: `raymond:border-border raymond:bg-[linear-gradient(to_right,var(--intent),color-mix(in_oklab,var(--intent),#fff_10%)_60%,color-mix(in_oklab,var(--intent),#fff_20%))] raymond:text-intent-reversed raymond:[--muted-foreground:currentColor] raymond:font-bold raymond:[--font-weight-medium:700] raymond:shadow-none ${CAPTION_BUTTONS} ${CAPTION_WORD_BUTTONS}`,
  bottom:
    "raymond:border-border raymond:bg-key raymond:text-muted-foreground raymond:[--frame-band:oklch(from_var(--card)_calc(l_+_var(--step-key))_var(--ground-c,c)_var(--ground-h,h))] raymond:[--muted-foreground:inherit] raymond:[&_[data-slot=toolbar-item-text]]:[--foreground:inherit] raymond:[&_:is(button,a)[data-variant=ghost]:not([data-intent])]:text-inherit",
};

/**
 * A box set in the flow of a surface (a card, a pane, a sheet) rather than
 * filling it: a block in a document, a comment, a reply box, a set of tabs
 * with their panels. Its lid and its foot are `FrameBar`s, and what lies
 * between them runs edge to edge. `inset` is a sample shown on its own, such
 * as a preview of an editor's text. With `asChild` it is the caller's element
 * (an `article`, a `form`). It clips what it holds without being a scroller,
 * so a sticky part inside sticks to the page's; one made resizable with
 * `resize-x` takes `overflow-hidden` too.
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
   * its own. Under raymond its lid is a caption in the colour.
   */
  intent?: FrameIntent;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  const look = inset ? "inset" : "raised";
  return (
    <FrameIntentContext.Provider value={intent}>
      <Comp
        data-slot="frame"
        data-inset={inset ? "" : undefined}
        data-intent={intent}
        className={cn(
          LOOK[look],
          // Not on the caller's element: Slot joins its classes to the
          // element's without merging them, and `flow-root` would fight its
          // own display (a Pane's grid). A caller's display here wins.
          !asChild && "flow-root",
          intent && [INTENT_COLOUR[intent], INTENT_LOOK[look]],
          className,
        )}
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
          intent && [INTENT_BAR, INTENT_STYLE[side]],
          "py-0.5 pr-1 pl-2",
          className,
        )}
        {...props}
      />
    </FrameBarContext.Provider>
  );
}

export { FRAME_BAR, Frame, FrameBar, type FrameBarSide, type FrameIntent };
