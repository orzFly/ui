"use client";

import { Tooltip as TooltipPrimitive } from "radix-ui";
import * as React from "react";

import { otherDocument } from "../lib/other-window.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { cn } from "../lib/utils.ts";

/** How long the pointer rests on a trigger before its tooltip opens, in ms. */
const TOOLTIP_DELAY_MS = 200;

/**
 * How long after a tooltip closes the next trigger under the same provider
 * opens its own at once, in ms. While one is open the next always does.
 */
const TOOLTIP_SKIP_DELAY_MS = 300;

/** The nearest provider's `disableHoverableContent`; null outside any. */
const ProviderHoverContext = React.createContext<boolean | null>(null);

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
        data-slot="tooltip-provider"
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
  const container = usePortalContainer();
  const fromProvider = React.useContext(ProviderHoverContext);
  const disabled =
    disableHoverableContent ??
    (otherDocument(container) !== null || (fromProvider ?? true));
  return (
    <HoverableContext.Provider value={!disabled}>
      <TooltipPrimitive.Root
        data-slot="tooltip"
        disableHoverableContent={disabled}
        {...props}
      />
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
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return (
    <TooltipPrimitive.Trigger
      {...(asChild ? {} : { "data-slot": "tooltip-trigger" })}
      asChild={asChild}
      {...props}
    />
  );
}

function TooltipContent({
  className,
  sideOffset = 2,
  children,
  container,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content> & {
  /**
   * Where the tooltip is portalled. Default: the portal container of the theme root it is opened
   * in (`usePortalContainer`), else `document.body`; an element in fullscreen needs its own.
   */
  container?: React.ComponentProps<typeof TooltipPrimitive.Portal>["container"];
}) {
  const fallback = usePortalContainer();
  const hoverable = React.useContext(HoverableContext);
  return (
    <TooltipPrimitive.Portal container={container ?? fallback}>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        data-hoverable={hoverable || undefined}
        sideOffset={sideOffset}
        className={cn(
          // Under raymond a tooltip is in the info colours, framed in its
          // text colour, with no arrow (hidden rather than undisplayed: Radix
          // writes the arrow's display inline).
          //
          // One that takes no pointer outweighs the `pointer-events: auto`
          // Radix writes inline on it while a modal dialog holds the pointer
          // off the page; styles.css takes the pointer from the wrapper
          // Radix places it in.
          "not-data-hoverable:pointer-events-none! z-50 inline-flex w-fit max-w-xs origin-(--radix-tooltip-content-transform-origin) items-center gap-1.5 rounded-[min(var(--radius-overlay),8px)] bg-foreground px-3 py-1.5 text-ui-sm text-background duration-(--duration-overlay) transition-none has-data-[slot=kbd]:pr-1.5 data-[side=bottom]:slide-in-from-top-overlay data-[side=left]:slide-in-from-right-overlay data-[side=right]:slide-in-from-left-overlay data-[side=top]:slide-in-from-bottom-overlay **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-[min(var(--radius-chip),6px)] data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-(--overlay-zoom) data-open:animate-in data-open:fade-in-0 data-open:zoom-in-(--overlay-zoom) data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-(--overlay-zoom) raymond:border raymond:border-(--info-foreground) raymond:bg-(--info) raymond:px-1 raymond:py-px raymond:text-(--info-foreground) raymond:shadow-none",
          className,
        )}
        {...props}
      >
        {children}
        {/* 2px overlap into the content box prevents subpixel hairline gaps at fractional DPRs (1.25x, 1.5x, 1.75x) on all four sides. */}
        <TooltipPrimitive.Arrow asChild width={10} height={7}>
          <svg
            aria-hidden="true"
            width={10}
            height={7}
            viewBox="0 0 10 7"
            className="block -translate-y-0.5 fill-foreground raymond:invisible"
          >
            <path d="M0 0 H10 V2 L5 7 L0 2 Z" />
          </svg>
        </TooltipPrimitive.Arrow>
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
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
