import "#base/avatar.css";
import "#look/avatar.css";
import { clsx } from "clsx";
import { Avatar as AvatarPrimitive } from "radix-ui";
import type * as React from "react";

import type { PartState } from "../contract.ts";
import { partClass } from "../names/index.ts";

// The rows and controls not in the contract yet size every svg in them with utilities, which a
// look's rule loses to: until they join, a badge's icon keeps its size here as the important
// utility it beat them with (at the small size the look hides it).
const HELD_ICON = "[&>svg]:size-2!";

type AvatarPart = PartState<"avatar">;
export type AvatarSize = AvatarPart["size"];
export type AvatarShape = AvatarPart["shape"];

function Avatar({
  className,
  size = "default",
  shape = "circle",
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Root> & {
  size?: AvatarSize;
  /** Square for marks that are not a person; people stay round. */
  shape?: AvatarShape;
}) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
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
      className={clsx(partClass("avatar", { size, shape }), className)}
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
      className={clsx(partClass("avatar-image"), className)}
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
      className={clsx(partClass("avatar-fallback"), className)}
      {...props}
    >
      <span
        ref={fitWidth}
        data-slot="avatar-fallback-glyph"
        className={partClass("avatar-fallback-glyph")}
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
      className={clsx(partClass("avatar-badge"), HELD_ICON, className)}
      {...props}
    />
  );
}

function AvatarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group"
      className={clsx(partClass("avatar-group"), className)}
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
      className={clsx(partClass("avatar-group-count"), className)}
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
