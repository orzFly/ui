import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * Where a `LinkCard` stands, which decides how it is drawn: `card` on the page's ground, a module
 * of its own (the page before and after this one, a service on a dashboard); `tile` inside a
 * surface, a card, a pane, a sheet or the sheet a page is read on, as a quiet fill with no edge or
 * shadow (the runbooks in a card, the demos a guideline points to); `row` one ruled line of a list
 * of pages, its description beside the title from `sm` up.
 */
type LinkCardVariant = "card" | "tile" | "row";

/**
 * The text it is set in: `default` the prose of a page that is read, `sm` the UI text of an app's
 * own views, with the padding to match.
 */
type LinkCardSize = "default" | "sm";

// A card lifts off the ground under the pointer. A tile has no edge to lift:
// its fill steps as a key's does under the pointer, from the quiet fill
// rather than the card, since the state fill sits a shade off the quiet fill
// and barely showed; its title takes the underline a link takes. The spaces
// round calc()'s signs are written as underscores, which Tailwind turns back
// into the spaces calc() needs.
const VARIANT: Record<LinkCardVariant, string> = {
  card: "flex min-h-11 flex-col gap-1 rounded-surface border bg-card px-4 py-3 shadow-surface transition-[color,background-color,box-shadow,translate] duration-100 hover:-translate-y-px hover:bg-accent hover:shadow-surface-hover motion-reduce:hover:translate-y-0",
  tile: "flex min-h-11 flex-col gap-1 rounded-surface bg-muted px-4 py-3 hover:bg-[oklch(from_var(--muted)_calc(l_+_var(--step-key-hover)_-_var(--step-key))_c_h)] hover:[&_[data-slot=link-card-title]]:underline",
  row: "grid min-h-row gap-x-6 gap-y-0.5 border-b px-2 py-2 hover:bg-accent sm:grid-cols-[11rem_1fr] touch:min-h-touch [li:first-child>&]:border-t",
};

const SIZE: Record<LinkCardSize, Record<LinkCardVariant, string>> = {
  default: {
    card: "text-prose [&_[data-slot=link-card-description]]:leading-prose-sm",
    tile: "text-prose [&_[data-slot=link-card-description]]:leading-prose-sm",
    row: "text-prose-sm",
  },
  sm: {
    card: "min-h-0 gap-1 px-3 py-2 text-ui [&_[data-slot=link-card-description]]:text-ui-sm [&_[data-slot=link-card-label]]:text-ui-xs",
    tile: "min-h-0 gap-1 px-3 py-2 text-ui [&_[data-slot=link-card-description]]:text-ui-sm [&_[data-slot=link-card-label]]:text-ui-xs",
    row: "text-ui [&_[data-slot=link-card-description]]:text-ui-sm",
  },
};

/**
 * A link to another place that says what is there: its `LinkCardTitle`, then a
 * `LinkCardDescription`, and a `LinkCardLabel` above the title where the link needs one ("Next").
 * `aria-current="true"` marks the one whose place is open beside it, as a nav marks the place the
 * reader is in: the primary's tint, and the tick in tint ink. `asChild` renders a router's link.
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
      data-slot="link-card"
      data-variant={variant}
      data-size={size}
      className={cn(
        "group/link-card transition-colors outline-none focus-visible:focus-ring",
        VARIANT[variant],
        SIZE[size][variant],
        // After the variant's own fill and hover, so the mark holds under the
        // pointer too.
        "aria-[current=true]:bg-tint aria-[current=true]:text-tint-ink aria-[current=true]:state-cue aria-[current=true]:hover:bg-tint",
        // Under raymond a link to another place is what HTML Help and a
        // folder's web view draw: no frame, rule, fill or shadow, and nothing
        // lifts under the pointer; the title underlined in the link colour,
        // the rest in the window text, and the dotted focus rectangle around
        // it all. The one open beside it is highlighted, as a list's selected
        // item is.
        "raymond:border-transparent raymond:bg-transparent raymond:px-1 raymond:py-1 raymond:shadow-none raymond:transition-none raymond:hover:translate-y-0 raymond:hover:bg-transparent raymond:hover:shadow-none raymond:aria-[current=true]:bg-primary raymond:aria-[current=true]:bg-none raymond:aria-[current=true]:text-primary-foreground raymond:aria-[current=true]:[--muted-foreground:var(--primary-foreground)] raymond:aria-[current=true]:[--foreground:var(--primary-foreground)]",
        className,
      )}
      {...props}
    />
  );
}

/** The place's name. */
function LinkCardTitle({ className, ...props }: React.ComponentProps<"span">) {
  // The card's state is read by its slot, never `group-…/link-card:`: Tailwind writes that
  // `.part:is(… *)`, from which Chromium cannot tell which elements the state styles, so the
  // same state toggled anywhere on a page restyled everything under it.
  return (
    <span
      data-slot="link-card-title"
      className={cn(
        "font-medium raymond:font-normal raymond:text-link raymond:underline raymond:[:where([data-slot=link-card])[aria-current=true]_&]:text-primary-foreground",
        className,
      )}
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
      data-slot="link-card-description"
      className={cn(
        "text-prose-sm text-muted-foreground raymond:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** A word above the title that says how the place relates to this one, with its arrow. */
function LinkCardLabel({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="link-card-label"
      className={cn(
        "flex items-center gap-1 text-prose-xs text-muted-foreground raymond:text-foreground [&_svg]:size-3.5 [&_svg]:shrink-0",
        className,
      )}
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
