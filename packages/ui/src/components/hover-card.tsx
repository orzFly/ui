import "#base/hover-card.css";
import "#look/hover-card.css";
import { clsx } from "clsx";
import { HoverCard as HoverCardPrimitive } from "radix-ui";
import type * as React from "react";
import { roundedEdgePadding } from "../lib/collision-padding.ts";
import { tellRelease } from "../lib/other-window.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { partClass, slotOf } from "../names/index.ts";
import { KeyedFocusTrigger } from "./tooltip/pressed-focus.tsx";

function HoverCard({
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Root>) {
  return (
    <HoverCardPrimitive.Root data-slot={slotOf("hover-card")} {...props} />
  );
}

function HoverCardTrigger({
  asChild,
  onFocus,
  children,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Trigger>) {
  return (
    <HoverCardPrimitive.Trigger
      data-slot={slotOf("hover-card-trigger")}
      {...props}
      asChild
    >
      <KeyedFocusTrigger as="a" asChild={asChild} onAnyFocus={onFocus}>
        {children}
      </KeyedFocusTrigger>
    </HoverCardPrimitive.Trigger>
  );
}

function HoverCardContent({
  className,
  align = "start",
  sideOffset = 4,
  // As PopoverContent and DropdownMenuContent do. Without it the available
  // width runs to the viewport's own edge, which a 448px card then sits flush
  // against on a narrow screen.
  collisionPadding = 8,
  onPointerDown,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Content>) {
  return (
    <HoverCardPrimitive.Portal container={usePortalContainer()}>
      <HoverCardPrimitive.Content
        data-slot={slotOf("hover-card-content")}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={roundedEdgePadding(collisionPadding)}
        className={clsx(partClass("hover-card-content"), className)}
        onPointerDown={(event) => {
          onPointerDown?.(event);
          tellRelease(event);
        }}
        {...props}
      />
    </HoverCardPrimitive.Portal>
  );
}

export { HoverCard, HoverCardContent, HoverCardTrigger };
