import "#base/hover-card.css";
import "#look/hover-card.css";
import { clsx } from "clsx";
import { HoverCard as HoverCardPrimitive } from "radix-ui";
import * as React from "react";
import { roundedEdgePadding } from "../lib/collision-padding.ts";
import { tellRelease } from "../lib/other-window.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { useOverlayDirection } from "../lib/standing-direction.ts";
import { useStandingListeners } from "../lib/standing-listeners.ts";
import { partClass, slotOf } from "../names/index.ts";
import { useComposedRef } from "./overflow/util.ts";
import { KeyedFocusTrigger } from "./tooltip/pressed-focus.tsx";

/** The card's trigger, for the card to be read as what it stands in is. */
const TriggerContext =
  React.createContext<React.RefObject<HTMLElement | null> | null>(null);

function HoverCard({
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Root>) {
  useStandingListeners();
  return (
    <TriggerContext.Provider value={React.useRef<HTMLElement>(null)}>
      <HoverCardPrimitive.Root data-slot={slotOf("hover-card")} {...props} />
    </TriggerContext.Provider>
  );
}

function HoverCardTrigger({
  asChild,
  onFocus,
  onTouchStart,
  children,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Trigger>) {
  return (
    <HoverCardPrimitive.Trigger
      data-slot={slotOf("hover-card-trigger")}
      {...props}
      asChild
    >
      <TriggerElement
        asChild={asChild}
        onAnyFocus={onFocus}
        onAnyTouchStart={onTouchStart}
      >
        {children}
      </TriggerElement>
    </HoverCardPrimitive.Trigger>
  );
}

/**
 * The trigger's element, without Radix's `onTouchStart`: that one refuses the touch, so that no focus
 * comes of it to open the card, which React's listener, a passive one, never could. All it did was
 * have the browser log an error at every tap (UI-611). A press's focus opens no card as it is.
 */
function TriggerElement({
  ref,
  onTouchStart: _refusal,
  onAnyTouchStart,
  ...props
}: Omit<React.ComponentProps<typeof KeyedFocusTrigger>, "as"> & {
  /** The caller's own `onTouchStart`. */
  onAnyTouchStart: React.TouchEventHandler<never> | undefined;
}) {
  return (
    <KeyedFocusTrigger
      {...props}
      as="a"
      ref={useComposedRef(ref, React.useContext(TriggerContext) ?? undefined)}
      onTouchStart={onAnyTouchStart as React.TouchEventHandler<HTMLElement>}
    />
  );
}

function HoverCardContent({
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.Content>) {
  return (
    <HoverCardPrimitive.Portal container={usePortalContainer()}>
      <HoverCardSurface {...props} />
    </HoverCardPrimitive.Portal>
  );
}

/** The card itself, on the page only while it is open. */
function HoverCardSurface({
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
  const trigger = React.useContext(TriggerContext);
  const dir = useOverlayDirection(
    true,
    () => trigger?.current,
    usePortalContainer(),
  );
  return (
    <HoverCardPrimitive.Content
      data-slot={slotOf("hover-card-content")}
      dir={dir}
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
  );
}

export { HoverCard, HoverCardContent, HoverCardTrigger };
