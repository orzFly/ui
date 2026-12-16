import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";
import { INTENT_COLOUR, type SurfaceIntent } from "./intent.ts";

// A card in an intent is drawn as a frame in one is: its rule in the status
// colour, its body on a wash of it handed down as the ground, its header and
// footer the colour's tint ruled off in that edge, and the title, the marker
// and any quiet ink there in the colour's ink, which holds 4.5:1 on the tint
// where the grey does not in every palette (test/intent-contrast.test.ts).
// Its footer keeps to the card's foot, so a card a grid row stretches shows
// no wash below the footer's tint. Its parts are drawn from here, by their
// slots, as the card already places them.
const INTENT_LOOK =
  "border-intent-edge bg-intent-wash [--background:color-mix(in_oklab,var(--intent)_var(--share-wash),var(--card))] *:data-[slot=card-header]:border-intent-edge *:data-[slot=card-header]:bg-intent-tint *:data-[slot=card-header]:[--muted-foreground:oklch(from_color-mix(in_oklab,var(--intent),var(--foreground)_35%)_clamp(var(--tint-ink-least),l,var(--tint-ink-most))_c_h)] *:data-[slot=card-footer]:border-intent-edge *:data-[slot=card-footer]:mt-auto *:data-[slot=card-footer]:bg-intent-tint *:data-[slot=card-footer]:[--muted-foreground:oklch(from_color-mix(in_oklab,var(--intent),var(--foreground)_35%)_clamp(var(--tint-ink-least),l,var(--tint-ink-most))_c_h)] **:data-[slot=card-title]:text-intent-ink";

function Card({
  className,
  size = "default",
  intent,
  ...props
}: React.ComponentProps<"div"> & {
  size?: "default" | "sm";
  /**
   * How the module stands: `success` finished as it should, `warning` wants
   * the reader before it can go on, `danger` failed. Its edge, header and footer take the status
   * colour and its body a wash of it; the title takes the colour's ink and
   * must say the status, which the colour alone does not.
   */
  intent?: SurfaceIntent;
}) {
  return (
    <div
      data-slot="card"
      data-size={size}
      data-intent={intent}
      className={cn(
        // Clipped, not hidden: a hidden overflow makes the card a scroll
        // container, whose least height in a flex column or an auto grid
        // track is 0, so each card of a stack in a scroller was squashed to
        // its padding. Its least width stays 0, as it was, so the card still
        // narrows to its column and clips a wider child. A part inside that
        // paints the ground it sits on (bg-background) paints the card's.
        // A pane tab set as the card's content is its head and body: the strip its top row,
        // the panel running to its foot. It stands flat, square, in its hairline: nothing
        // floats but an overlay.
        "group/card flex min-w-0 flex-col gap-(--card-spacing) overflow-clip rounded-surface bg-card py-(--card-spacing) text-ui text-card-foreground [--background:var(--card)] border [--card-spacing:--spacing(3)] [--card-header-h:var(--spacing-row)] has-[>[data-slot=card-header]]:pt-0 has-data-[slot=card-footer]:pb-0 has-[>[data-slot=tabs][data-variant=pane]]:py-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(2)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-surface *:[img:last-child]:rounded-b-surface",
        intent && [INTENT_COLOUR[intent], INTENT_LOOK],
        className,
      )}
      {...props}
    />
  );
}

/**
 * A region of modules, tiled: the cards it holds, link cards and a contact
 * sheet's frames among them, meet on a hairline, with no gap between them and
 * none round the region, which runs to the edges of the box it fills. One
 * column unless `className` sets the columns and spans. A `ModuleGrid` inside
 * another is a stack of its own cards on the same seams; what is not a card,
 * a title line, stands on the ground between them. Room a short stack leaves
 * under its cards is ground, not a box.
 */
function ModuleGrid({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"div"> & {
  /** Renders the child element (a `main`, a `section`) as the grid. */
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="module-grid"
      className={cn(
        // Each card, a link card or a contact sheet's frame among them, draws
        // its own seam round itself, a pixel from its neighbour's, so the two
        // fall on one line; in a status colour it keeps its own edge inside
        // the seam.
        "grid min-w-0 content-start gap-px *:min-w-0 [&>[data-slot=card]]:shadow-seam [&>[data-slot=card]:not([data-intent])]:border-0 [&>[data-slot=link-card][data-variant=card]]:border-0 [&>[data-slot=link-card][data-variant=card]]:shadow-seam [&>[data-slot=frame]]:rounded-none [&>[data-slot=frame]:not([data-intent])]:border-0 [&>[data-slot=frame]]:shadow-seam",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The mark that heads a module, in a card's header, a viewer's toolbar or an
 * overlay's title: the module's icon. With no icon it draws nothing.
 */
function ModuleMarker({
  icon,
  className,
  ...props
}: React.ComponentProps<"span"> & {
  /** An icon, sized by the marker; omitted, there is no marker. */
  icon?: React.ReactNode;
}) {
  if (icon === undefined || icon === null || typeof icon === "boolean")
    return null;
  return (
    <span
      data-slot="module-marker"
      aria-hidden="true"
      className={cn(
        "inline-grid size-4 shrink-0 place-items-center text-muted-foreground [&_svg]:size-3.5",
        className,
      )}
      {...props}
    >
      {icon}
    </span>
  );
}

/**
 * The card's header, ruled off from the content: the module marker, then the
 * title and the action. It is at least `--card-header-h` tall, which the
 * `Card` sets to a row: a taller header is set there, on the card.
 */
function CardHeader({
  className,
  icon,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  /** The module marker's icon; omitted, the header has none. */
  icon?: React.ReactNode;
}) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        // On touch a header that holds a target, an action or a link, is at
        // least the touch spacing tall, so the card, which clips, leaves its
        // hit area whole and the content under it stands clear; an icon
        // button's own margin leaves the room at the end.
        "group/card-header @container/card-header flex min-h-[var(--card-header-h,var(--spacing-row))] flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-border/60 px-(--card-spacing) py-0.5 text-ui-sm touch:has-[a[href],button]:min-h-[max(var(--card-header-h,var(--spacing-row)),var(--spacing-touch))]",
        className,
      )}
      {...props}
    >
      <ModuleMarker icon={icon} />
      {children}
    </div>
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "font-heading text-ui-sm font-semibold text-card-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn("ml-auto flex items-center gap-1", className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-(--card-spacing)", className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        // On touch it is the touch spacing tall, as a header that holds a
        // target is.
        "flex items-center rounded-b-surface border-t border-border/60 px-(--card-spacing) py-2 touch:min-h-touch",
        className,
      )}
      {...props}
    />
  );
}

export {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  ModuleGrid,
  ModuleMarker,
};
