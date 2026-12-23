import "#base/link-card.css";
import "#look/link-card.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";
import type { PartState } from "../contract.ts";
import { partClass, slotOf } from "../names/index.ts";

type LinkCardPart = PartState<"link-card">;

/**
 * Where a `LinkCard` stands, which decides how it is drawn: `card` on the page's ground, a module
 * of its own (the page before and after this one, a service on a dashboard); `tile` inside a
 * surface, a card, a pane, a sheet or the sheet a page is read on, as a quiet fill with no edge or
 * shadow (the runbooks in a card, the demos a guideline points to); `row` one ruled line of a list
 * of pages, its description beside the title from `sm` up.
 */
type LinkCardVariant = LinkCardPart["variant"];

/**
 * The text it is set in: `default` the prose of a page that is read, `sm` the UI text of an app's
 * own views, with the padding to match.
 */
type LinkCardSize = LinkCardPart["size"];

/**
 * A link to another place that says what is there: its `LinkCardTitle`, then a
 * `LinkCardDescription`, and a `LinkCardLabel` above the title where the link needs one ("Next").
 * `aria-current="true"` marks the one whose place is open beside it, as a nav marks the place the
 * reader is in: the primary's tint, and the bar in tint ink. `asChild` renders a router's link.
 */
function LinkCard({
  variant = "card",
  size = "default",
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"a"> & {
  variant?: LinkCardVariant;
  size?: LinkCardSize;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot={slotOf("link-card")}
      className={clsx(partClass("link-card", { variant, size }), className)}
      {...props}
    />
  );
}

/** The place's name. */
function LinkCardTitle({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot={slotOf("link-card-title")}
      className={clsx(partClass("link-card-title"), className)}
      {...props}
    />
  );
}

/** What the place holds, or where in it to look. */
function LinkCardDescription({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot={slotOf("link-card-description")}
      className={clsx(partClass("link-card-description"), className)}
      {...props}
    />
  );
}

/** A word above the title that says how the place relates to this one, with its arrow. */
function LinkCardLabel({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot={slotOf("link-card-label")}
      className={clsx(partClass("link-card-label"), className)}
      {...props}
    />
  );
}

export {
  LinkCard,
  LinkCardDescription,
  LinkCardLabel,
  type LinkCardSize,
  LinkCardTitle,
  type LinkCardVariant,
};
