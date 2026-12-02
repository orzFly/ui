import { Avatar as AvatarPrimitive } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

function Avatar({
  className,
  size = "default",
  shape = "circle",
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Root> & {
  size?: "default" | "sm" | "lg";
  /** Square for marks that are not a person; people stay round. */
  shape?: "circle" | "square";
}) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      data-size={size}
      data-shape={shape}
      // ARIA allows no name on a role-less span, and a reader that drops it
      // reads the initials instead. As an image the initials and the badge
      // are presentational, so the name is read on its own. An unnamed
      // avatar keeps no role: a nameless image is worse than its initials.
      // One drawn as another element (`asChild`, a link) keeps that
      // element's role, which the name then labels.
      role={
        !props.asChild && (props["aria-label"] || props["aria-labelledby"])
          ? "img"
          : undefined
      }
      className={cn(
        "group/avatar relative flex size-8 shrink-0 select-none after:absolute after:inset-0 after:border after:border-border after:mix-blend-darken data-[size=lg]:size-10 data-[size=sm]:size-6 dark:after:mix-blend-lighten",
        "data-[shape=circle]:rounded-full data-[shape=circle]:after:rounded-full data-[shape=square]:rounded-item data-[shape=square]:after:rounded-item raymond:rounded-none raymond:after:rounded-none raymond:after:border-0 raymond:after:mix-blend-normal raymond:after:shadow-sunken raymond:data-[size=sm]:size-4",
        className,
      )}
      {...props}
    />
  );
}

function AvatarImage({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Image>) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn(
        "aspect-square size-full rounded-[inherit] object-cover",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The share of the box's width the letters may take: three of the widest
 * capitals (`WWW`) fit, inside a circle as well.
 */
const FIT_WIDTH = 0.84;

/**
 * A ref that scales the glyph down until it is at most FIT_WIDTH of its
 * parent's width. A ref rather than an effect: Radix mounts the fallback's
 * contents only once it decides to show them, which can be renders after
 * AvatarFallback's own mount. The first ResizeObserver report is the first
 * measure, so a page of avatars forces no layout each; the glyph's own size
 * changes when a web font lands, which measures again. `scale` leaves the
 * layout box alone, so setting it reports nothing back.
 */
function fitWidth(glyph: HTMLElement | null) {
  const box = glyph?.parentElement;
  if (!glyph || !box || typeof ResizeObserver === "undefined") return;
  let glyphWidth = 0;
  let boxWidth = 0;
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target === glyph) glyphWidth = entry.contentRect.width;
      else boxWidth = entry.contentRect.width;
    }
    const room = boxWidth * FIT_WIDTH;
    glyph.style.scale = glyphWidth > room ? String(room / glyphWidth) : "";
  });
  observer.observe(glyph);
  observer.observe(box);
  return () => observer.disconnect();
}

function AvatarFallback({
  className,
  children,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Fallback>) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        // Out of flow, as the glyph inside it is: a block in flow here puts
        // a line break into what a selection across the avatar copies, as
        // from a mention inline in a sentence.
        // Under raymond the letter is the face's dark shadow, which a
        // selected row's highlight text does not reach.
        // In a group, the part the next avatar covers is end padding: the
        // fill still runs under it, but fitWidth measures only what shows.
        "absolute inset-0 @container-size rounded-[inherit] bg-muted pr-(--avatar-covered,0px) text-ui text-muted-foreground group-data-[size=sm]/avatar:text-ui-sm raymond:text-(--3d-dark-shadow) raymond:group-data-[size=sm]/avatar:text-[9px] raymond:group-data-[size=sm]/avatar:leading-none",
        className,
      )}
      {...props}
    >
      {/* The fallback's text size is the most the letters take. A box too
          short for it brings them down to 9/16 of its height, the largest
          share any size draws them at (raymond's 16px small one), so every
          size keeps its type in every style. Centred by translation rather
          than by flex or text-align, which would start a glyph wider than
          the box at an edge. Its 50% is of the padding box, so it takes off
          half of what a group covers to centre in what shows. */}
      <span
        ref={fitWidth}
        data-slot="avatar-fallback-glyph"
        className="absolute top-1/2 left-[calc(50%-var(--avatar-covered,0px)/2)] -translate-1/2 text-[length:min(1em,56.25cqh)] whitespace-nowrap"
      >
        {children}
      </span>
    </AvatarPrimitive.Fallback>
  );
}

function AvatarBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="avatar-badge"
      className={cn(
        "absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground bg-blend-color ring-2 ring-background select-none",
        "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
        "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
        "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
        className,
      )}
      {...props}
    />
  );
}

function AvatarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        // An avatar loses the overlap and the next one's 2px ring
        // (`ring-2`); its fallback keeps its letters out of that part.
        // Raymond's sunken tiles sit 2px apart instead, as Win98 lays
        // icons: overlapping squares clip letters at every size, and its
        // 16px small one has none to spare.
        "group/avatar-group flex [--avatar-group-overlap:--spacing(1)] -space-x-(--avatar-group-overlap) *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background *:data-[slot=avatar]:not-last:[--avatar-covered:calc(var(--avatar-group-overlap)+2px)] raymond:[--avatar-group-overlap:--spacing(-0.5)] raymond:*:data-[slot=avatar]:ring-(--3d-face)",
        className,
      )}
      {...props}
    />
  );
}

function AvatarGroupCount({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group-count"
      className={cn(
        "relative flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-ui text-muted-foreground ring-2 ring-background group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3",
        // Holding no image, it takes its bevel on the box itself.
        "raymond:rounded-none raymond:text-(--3d-dark-shadow) raymond:shadow-sunken raymond:ring-(--3d-face) raymond:group-has-data-[size=sm]/avatar-group:size-4 raymond:group-has-data-[size=sm]/avatar-group:text-[9px] raymond:group-has-data-[size=sm]/avatar-group:leading-none",
        className,
      )}
      {...props}
    />
  );
}

export {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
};
