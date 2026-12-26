import "#base/preview-card.css";
import "#look/preview-card.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";
import { partClass, slotOf } from "../names/index.ts";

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
      data-slot={slotOf("preview-card")}
      className={clsx(partClass("preview-card"), className)}
      {...props}
    />
  );
}

/**
 * The picture's mat, a groove in the ground the picture lies in as a block; what it holds sets its
 * height, an `img` drawn at the groove's width and its own proportions. Hidden from assistive technology:
 * the name says where the link goes.
 */
function PreviewCardPicture({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("preview-card-picture")}
      aria-hidden
      className={clsx(partClass("preview-card-picture"), className)}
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
      data-slot={slotOf("preview-card-title")}
      className={clsx(partClass("preview-card-title"), className)}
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
      data-slot={slotOf("preview-card-link")}
      className={clsx(partClass("preview-card-link"), className)}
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
      data-slot={slotOf("preview-card-label")}
      className={clsx(partClass("preview-card-label"), className)}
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
      data-slot={slotOf("preview-card-description")}
      className={clsx(partClass("preview-card-description"), className)}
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
