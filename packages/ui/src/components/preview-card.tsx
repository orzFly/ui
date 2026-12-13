import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * A link to another place whose look is the point, shown as a picture of it standing on the page's
 * ground: a `PreviewCardPicture`, then under it a `PreviewCardTitle` holding the
 * `PreviewCardLink`, a `PreviewCardLabel` beside the name, and a `PreviewCardDescription` on the
 * line below. The link's hit area covers the whole card, so a click anywhere on it, a middle
 * click and the context menu all take the link.
 */
function PreviewCard({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="preview-card"
      className={cn(
        // One wrapping row: the picture and the description each take a line of their own, and
        // the name and its label share the one between, the label going under the name when the
        // two do not fit. The picture's margin makes up the rest of its gap to the name. Its
        // parts read its hover and focus by its slot, never `group-…/preview-card:`, whose
        // `.part:is(… *)` restyled everything in any card the pointer crossed.
        "group/preview-card relative flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The picture's frame, a card on the ground clipped to its corner; what it holds sets its height,
 * an `img` drawn at the frame's width and its own proportions. Hidden from assistive technology:
 * the name says where the link goes.
 */
function PreviewCardPicture({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="preview-card-picture"
      aria-hidden
      className={cn(
        "mb-1.5 basis-full overflow-clip rounded-surface border bg-card shadow-surface transition-[box-shadow,translate] duration-100 [&_img]:block [&_img]:h-auto [&_img]:w-full",
        // The link's own pseudo-element takes the pointer over the whole card, so the card's hover
        // is the link's; the picture lifts as a link card does, and the focus ring goes round it.
        "[@media(hover:hover)]:[:where([data-slot=preview-card]):hover_&]:-translate-y-px [@media(hover:hover)]:[:where([data-slot=preview-card]):hover_&]:shadow-surface-hover motion-reduce:[@media(hover:hover)]:[:where([data-slot=preview-card]):hover_&]:translate-y-0 [:where([data-slot=preview-card]):has([data-slot=preview-card-link]:focus-visible)_&]:focus-ring",
        // Under raymond the wall is Explorer's thumbnails view: each picture in a 1px shadow edge,
        // no corner or shadow, and nothing lifts; the focus rectangle goes round the name.
        "raymond:rounded-none raymond:border-(--3d-shadow) raymond:shadow-none raymond:transition-none raymond:[@media(hover:hover)]:[:where([data-slot=preview-card]):hover_&]:translate-y-0 raymond:[@media(hover:hover)]:[:where([data-slot=preview-card]):hover_&]:shadow-none raymond:[:where([data-slot=preview-card]):has([data-slot=preview-card-link]:focus-visible)_&]:outline-none",
        className,
      )}
      {...props}
    />
  );
}

/** The place's name, an `h3` unless `asChild` gives it another level. */
function PreviewCardTitle({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"h3"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "h3";
  return (
    <Comp
      data-slot="preview-card-title"
      className={cn(
        "min-w-0 font-medium text-foreground text-ui raymond:font-normal",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The link to the place, inside its `PreviewCardTitle`; `asChild` renders a router's link. A
 * plain click handled in place keeps the `href` and checks `isPlainClick`.
 */
function PreviewCardLink({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"a"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="preview-card-link"
      className={cn(
        "outline-none after:absolute after:inset-0 after:content-[''] [@media(hover:hover)]:[:where([data-slot=preview-card]):hover_&]:underline raymond:focus-visible:focus-ring",
        className,
      )}
      {...props}
    />
  );
}

/** A few words beside the name about the picture: the look it wears, its state. */
function PreviewCardLabel({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="preview-card-label"
      className={cn(
        "text-muted-foreground text-ui-sm raymond:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** One line of what the place is, under the name. */
function PreviewCardDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="preview-card-description"
      className={cn(
        "basis-full text-pretty text-muted-foreground text-ui-sm raymond:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  PreviewCard,
  PreviewCardDescription,
  PreviewCardLabel,
  PreviewCardLink,
  PreviewCardPicture,
  PreviewCardTitle,
};
