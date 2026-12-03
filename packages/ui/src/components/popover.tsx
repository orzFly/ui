import { Popover as PopoverPrimitive } from "radix-ui";
import type * as React from "react";
import { useContext, useRef, useState } from "react";
import { roundedEdgePadding } from "../lib/collision-padding.ts";
import { isElement } from "../lib/other-window.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { ToastRegionBranches } from "../lib/toast-region.ts";
import { cn } from "../lib/utils.ts";
import { MENU_SHEET } from "./menu-sheet/classes.ts";
import { SheetFormContext } from "./menu-sheet/form.ts";
import { useMenuSheetRoom } from "./menu-sheet/room.ts";
import { useComposedRef } from "./overflow/util.ts";

// The viewport term alone let a surface taller than the room on its chosen
// side run off the screen past that side's edge. The Radix variable bounds it
// to that room; min() keeps both terms for the reason DropdownMenuContent
// gives. The width is capped the same way: shift pins a surface wider than
// the viewport to the left padding, and the rest ran off the right
// (ThemeMenu's w-80 at 320px, UI-54).
const FLOATING_POPOVER =
  "z-50 max-h-[min(calc(100dvh-1rem),var(--radix-popover-content-available-height,100dvh))] max-w-[min(calc(100dvw-1rem),var(--radix-popover-content-available-width,100dvw))] w-72 origin-(--radix-popover-content-transform-origin) overflow-y-auto rounded-overlay border bg-popover p-1 text-popover-foreground shadow-overlay duration-(--duration-overlay) transition-none outline-none data-[side=bottom]:slide-in-from-top-overlay data-[side=left]:slide-in-from-right-overlay data-[side=right]:slide-in-from-left-overlay data-[side=top]:slide-in-from-bottom-overlay data-open:animate-in data-open:fade-in-0 data-open:zoom-in-(--overlay-zoom) data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-(--overlay-zoom) raymond:border-0";

// A part inside that paints the ground it sits on (bg-background, a code
// block) paints the popover's, as it does a card's, floating or a sheet.
const POPOVER_GROUND = "[--background:var(--popover)]";

function Popover({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverClose({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Close>) {
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />;
}

function PopoverAnchor({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />;
}

/**
 * Under a `FilterMenu` opening on a phone it is that menu's sheet, laid out
 * as `DropdownMenuContent`'s is; a popover inside it is a popover again.
 */
function PopoverContent({
  ref,
  className,
  align = "start",
  sideOffset = 4,
  // Radix's sticky="partial" default keeps the surface glued to an anchor that
  // is leaving the viewport, and lets it follow the anchor out. See
  // DropdownMenuContent, which makes the same trade for the same reason.
  sticky = "always",
  collisionPadding = 8,
  avoidCollisions,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onInteractOutside,
  container,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content> &
  Pick<React.ComponentProps<typeof PopoverPrimitive.Portal>, "container">) {
  const fallback = usePortalContainer();
  const trigger = useRef<HTMLElement | null>(null);
  const interactedOutside = useRef(false);
  const sheet = useContext(SheetFormContext);
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const surfaceRef = useComposedRef(ref, setSurface);
  useMenuSheetRoom(surface, sheet);
  return (
    <PopoverPrimitive.Portal container={container ?? fallback}>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        ref={surfaceRef}
        align={align}
        sideOffset={sideOffset}
        sticky={sticky}
        collisionPadding={roundedEdgePadding(collisionPadding)}
        avoidCollisions={sheet ? false : avoidCollisions}
        onOpenAutoFocus={(event) => {
          onOpenAutoFocus?.(event);
          // The trigger has to be found now, while the popover is open: unlike
          // a menu, a popover's content carries no pointer back to it, and the
          // trigger's aria-controls — the only link there is — is dropped the
          // moment it closes, which is when the restore needs it.
          // In its own document, another window's for a popover there.
          const content = event.currentTarget;
          trigger.current =
            isElement(content) && content.id !== ""
              ? (([
                  ...content.ownerDocument.querySelectorAll("[aria-controls]"),
                ].find(
                  (element) =>
                    element.getAttribute("aria-controls") === content.id,
                ) as HTMLElement | undefined) ?? null)
              : null;
        }}
        onInteractOutside={(event) => {
          onInteractOutside?.(event);
          // Mirrors the condition Radix's non-modal branch keeps for itself,
          // `event.defaultPrevented` check included, so the restore below can
          // stand aside in exactly the cases Radix would.
          if (!event.defaultPrevented) interactedOutside.current = true;
        }}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event);
          // Cleared before anything can return early, which is where Radix
          // clears its own: a close that bails out still ends this cycle, and
          // a flag surviving into the next one would make a later close stand
          // aside for an interaction that belonged to this one.
          const outside = interactedOutside.current;
          interactedOutside.current = false;
          if (event.defaultPrevented) return;
          // Every popover here is non-modal, so a click outside reaches what
          // is under it and focus is already wherever the user just put it —
          // a text box, the next field. Radix deliberately skips its
          // restore then, and taking it over anyway would drag focus back to
          // the trigger and take a phone's keyboard down with it. Falling
          // through rather than preventDefault()ing hands that decision back:
          // Radix suppresses the restore, moving neither focus nor the page.
          if (outside) return;
          const element = trigger.current;
          // Without a trigger to hand the focus to, fall through to Radix's
          // own restore rather than preventDefault() into a focusless document.
          if (element === null) return;
          event.preventDefault();
          // Radix restores focus with a bare focus(), which lets the browser
          // scroll the trigger back into view — obeying the scroll-padding
          // useScrollInsets writes on <html>. Measured as a 300px jump on
          // Escape (T-388).
          element.focus({ preventScroll: true });
        }}
        className={
          sheet
            ? cn(className, MENU_SHEET, POPOVER_GROUND)
            : cn(FLOATING_POPOVER, POPOVER_GROUND, className)
        }
        {...props}
        {...(sheet && { "data-form": "sheet", "aria-modal": true })}
      >
        {sheet ? (
          <SheetFormContext.Provider value={false}>
            {props.children}
          </SheetFormContext.Provider>
        ) : (
          props.children
        )}
        <ToastRegionBranches />
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverAnchor, PopoverClose, PopoverContent, PopoverTrigger };
