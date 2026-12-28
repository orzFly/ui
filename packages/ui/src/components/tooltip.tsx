"use client";

import "#base/tooltip.css";
import "#look/tooltip.css";
import { clsx } from "clsx";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import * as React from "react";

import { otherDocument, tellRelease } from "../lib/other-window.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { useOverlayDirection } from "../lib/standing-direction.ts";
import { useStandingListeners } from "../lib/standing-listeners.ts";
import { partClass, slotOf } from "../names/index.ts";
import { useComposedRef } from "./overflow/util.ts";
import { KeyedFocusTrigger } from "./tooltip/pressed-focus.tsx";

/** How long the pointer rests on a trigger before its tooltip opens, in ms. */
const TOOLTIP_DELAY_MS = 200;

/**
 * How long after a tooltip closes the next trigger under the same provider
 * opens its own at once, in ms. While one is open the next always does.
 */
const TOOLTIP_SKIP_DELAY_MS = 300;

/** The nearest provider's `disableHoverableContent`; null outside any. */
const ProviderHoverContext = React.createContext<boolean | null>(null);

/** The tooltip's trigger, for the tooltip to be read as what it stands in is. */
const TriggerContext =
  React.createContext<React.RefObject<HTMLElement | null> | null>(null);

/** Whether this tooltip's content takes the pointer. */
const HoverableContext = React.createContext(false);

/**
 * A provider inside another, given none of the three of its own, adds
 * nothing: the parts that bring one so they work alone (a `Toolbar`, a
 * `Board`) then share the app's, and a tooltip opened beside the part lets
 * the next one inside it skip the delay, as one beside it would.
 */
function TooltipProvider({
  delayDuration,
  skipDelayDuration,
  disableHoverableContent,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  const outer = React.useContext(ProviderHoverContext);
  if (
    outer !== null &&
    delayDuration === undefined &&
    skipDelayDuration === undefined &&
    disableHoverableContent === undefined
  )
    return children;
  const disabled = disableHoverableContent ?? true;
  return (
    <ProviderHoverContext.Provider value={disabled}>
      <TooltipPrimitive.Provider
        data-slot={slotOf("tooltip-provider")}
        delayDuration={delayDuration ?? TOOLTIP_DELAY_MS}
        skipDelayDuration={skipDelayDuration ?? TOOLTIP_SKIP_DELAY_MS}
        disableHoverableContent={disabled}
        {...props}
      >
        {children}
      </TooltipPrimitive.Provider>
    </ProviderHoverContext.Provider>
  );
}

/**
 * Its content takes no pointer and it closes as the pointer leaves the
 * trigger, so a tooltip drawn over the next button never stands in the way
 * of a click on it (UI-518). `disableHoverableContent={false}`, here or on the
 * provider, gives content the pointer is meant to reach the pointer back, and
 * keeps it open while the pointer crosses to it.
 *
 * In another window (a Picture-in-Picture window, a frame: the portal
 * container's document is not this one), it closes as the pointer leaves
 * whatever the provider says. Radix follows a pointer leaving for the content
 * on this window's document alone: there it never heard it arrive or leave,
 * so the tooltip stayed open, and while it waited no other trigger under its
 * provider opened on a hover (UI-475).
 */
function Tooltip({
  disableHoverableContent,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  useStandingListeners();
  const container = usePortalContainer();
  const fromProvider = React.useContext(ProviderHoverContext);
  const disabled =
    disableHoverableContent ??
    (otherDocument(container) !== null || (fromProvider ?? true));
  return (
    <HoverableContext.Provider value={!disabled}>
      <TriggerContext.Provider value={React.useRef<HTMLElement>(null)}>
        <TooltipPrimitive.Root
          data-slot={slotOf("tooltip")}
          disableHoverableContent={disabled}
          {...props}
        />
      </TriggerContext.Provider>
    </HoverableContext.Provider>
  );
}

/**
 * With `asChild` the element keeps the slot it, or a trigger around this one,
 * gives itself: a tooltip names no part, and its slot, handed down as a prop,
 * would win over one the element's own component sets beneath it (a
 * `DialogCloseButton`'s `dialog-close`).
 */
function TooltipTrigger({
  asChild,
  onFocus,
  onBlur,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return (
    <TooltipPrimitive.Trigger
      {...(asChild ? {} : { "data-slot": slotOf("tooltip-trigger") })}
      {...props}
      asChild
    >
      <TriggerElement asChild={asChild} onAnyFocus={onFocus} onAnyBlur={onBlur}>
        {children}
      </TriggerElement>
    </TooltipPrimitive.Trigger>
  );
}

/**
 * The trigger's element, which in another window hears for Radix what it
 * listens for in this one alone: a press lifting, and a scroll that moves
 * the trigger, which closes the tooltip (UI-607).
 */
function TriggerElement({
  ref,
  onAnyBlur,
  onBlur,
  onPointerDown,
  ...props
}: Omit<React.ComponentProps<typeof KeyedFocusTrigger>, "as"> & {
  /** The caller's own `onBlur`. */
  onAnyBlur: React.FocusEventHandler<never> | undefined;
  /** Radix's, which does no more than close the tooltip: handed down by its trigger. */
  onBlur?: React.FocusEventHandler<HTMLElement>;
  "data-state"?: string;
}) {
  const own = React.useRef<HTMLElement>(null);
  const latest = React.useRef(onBlur);
  React.useLayoutEffect(() => {
    latest.current = onBlur;
  });
  const open = props["data-state"] !== "closed";
  React.useEffect(() => {
    const trigger = own.current;
    const view = otherDocument(trigger)?.defaultView;
    if (!open || trigger === null || !view) return;
    const scrolled = (event: Event) => {
      if ((event.target as Node | null)?.contains(trigger))
        latest.current?.(event as unknown as React.FocusEvent<HTMLElement>);
    };
    view.addEventListener("scroll", scrolled, { capture: true });
    return () =>
      view.removeEventListener("scroll", scrolled, { capture: true });
  }, [open]);
  return (
    <KeyedFocusTrigger
      {...props}
      as="button"
      ref={useComposedRef(
        ref,
        own,
        React.useContext(TriggerContext) ?? undefined,
      )}
      onPointerDown={(event: React.PointerEvent<HTMLElement>) => {
        onPointerDown?.(event);
        tellRelease(event);
      }}
      onBlur={(event: React.FocusEvent<HTMLElement>) => {
        onAnyBlur?.(event as React.FocusEvent<never>);
        onBlur?.(event);
      }}
    />
  );
}

function TooltipContent({
  container,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content> & {
  /**
   * Where the tooltip is portalled. Default: the portal container of the theme root it is opened
   * in (`usePortalContainer`), else `document.body`; an element in fullscreen needs its own.
   */
  container?: TooltipContainer;
}) {
  const fallback = usePortalContainer();
  return (
    <TooltipPrimitive.Portal container={container ?? fallback}>
      <TooltipSurface into={container ?? fallback} {...props} />
    </TooltipPrimitive.Portal>
  );
}

type TooltipContainer = React.ComponentProps<
  typeof TooltipPrimitive.Portal
>["container"];

/** The tooltip itself, on the page only while it is open. */
function TooltipSurface({
  into,
  className,
  style,
  sideOffset = 2,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content> & {
  into: TooltipContainer;
}) {
  const hoverable = React.useContext(HoverableContext);
  const trigger = React.useContext(TriggerContext);
  const dir = useOverlayDirection(true, () => trigger?.current, into);
  return (
    <TooltipPrimitive.Content
      data-slot={slotOf("tooltip-content")}
      data-hoverable={hoverable || undefined}
      dir={dir}
      sideOffset={sideOffset}
      className={clsx(partClass("tooltip-content"), className)}
      // One that takes no pointer takes it inline, which outweighs the
      // `pointer-events: auto` Radix writes inline on it while a modal
      // dialog holds the pointer off the page: Radix lays this style over
      // its own, and no look may be !important. Its base takes
      // the pointer from the wrapper Radix places it in.
      style={hoverable ? style : { pointerEvents: "none", ...style }}
      {...props}
    >
      {children}
      <TooltipPrimitive.Arrow asChild width={10} height={7}>
        <svg
          data-slot={slotOf("tooltip-arrow")}
          aria-hidden="true"
          width={10}
          height={7}
          viewBox="0 0 10 7"
          className={partClass("tooltip-arrow")}
        >
          <path d="M0 0 H10 V2 L5 7 L0 2 Z" />
        </svg>
      </TooltipPrimitive.Arrow>
    </TooltipPrimitive.Content>
  );
}

export {
  TOOLTIP_DELAY_MS,
  TOOLTIP_SKIP_DELAY_MS,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
};
