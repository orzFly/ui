import "#base/popover.css";
import "#look/popover.css";
import { clsx } from "clsx";
import { Popover as PopoverPrimitive } from "radix-ui";
import type * as React from "react";
import {
  createContext,
  type RefObject,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { roundedEdgePadding } from "../lib/collision-padding.ts";
import {
  focusWanted,
  NoteOpener,
  returnFocusFrom,
} from "../lib/focus-return.ts";
import { useOpenState } from "../lib/open-state.ts";
import {
  focusFirst,
  holdFocus,
  holdFocusIn,
  isElement,
  lockScroll,
  loopTab,
  otherDocument,
  releaseFocus,
} from "../lib/other-window.ts";
import { usePageHold } from "../lib/page-hold.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { useOverlayDirection } from "../lib/standing-direction.ts";
import { useStandingListeners } from "../lib/standing-listeners.ts";
import { steady } from "../lib/steady-rect.ts";
import { useKeepClear } from "../lib/toast-clearance.ts";
import { ToastRegionBranches } from "../lib/toast-region.ts";
import { partClass, slotOf } from "../names/index.ts";
import { MenuSheetEdge } from "./dialog/bar-edges.tsx";
import { SheetFormContext } from "./menu-sheet/form.ts";
import { FreeThisWindow } from "./menu-sheet/free-this-window.ts";
import { isLeftUnkept, useOpenLayer } from "./menu-sheet/open-layers.ts";
import { usePressOutside } from "./menu-sheet/press-outside.ts";
import { useMenuSheetRoom } from "./menu-sheet/room.ts";
import { sheetStyle } from "./menu-sheet/sheet-style.ts";
import { useComposedRef } from "./overflow/util.ts";
import { useOverKeyboard } from "./popover/over-keyboard.ts";

type InteractOutside = Parameters<
  NonNullable<
    React.ComponentProps<typeof PopoverPrimitive.Content>["onInteractOutside"]
  >
>[0];

/** What the root holds for its content, in another window above all. */
interface PopoverState {
  open: boolean;
  modal: boolean;
  setOpen: (open: boolean) => void;
  trigger: RefObject<HTMLElement | null>;
  /** What it is placed against, where that is an element of its own. */
  anchor: RefObject<HTMLElement | null>;
}
const PopoverOpen = createContext<PopoverState | null>(null);

function Popover({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  modal = false,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  useStandingListeners();
  const [open, setOpen] = useOpenState(openProp, defaultOpen, onOpenChange);
  const trigger = useRef<HTMLElement | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const state = useMemo(
    () => ({ open, modal, setOpen, trigger, anchor }),
    [open, modal, setOpen],
  );
  return (
    <PopoverOpen.Provider value={state}>
      <PopoverPrimitive.Root
        data-slot={slotOf("popover")}
        open={open}
        onOpenChange={setOpen}
        modal={modal}
        {...props}
      />
    </PopoverOpen.Provider>
  );
}

function PopoverTrigger({
  ref,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return (
    <PopoverPrimitive.Trigger
      ref={useComposedRef(ref, useContext(PopoverOpen)?.trigger, steady)}
      data-slot={slotOf("popover-trigger")}
      {...props}
    />
  );
}

function PopoverClose({
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Close>) {
  return (
    <PopoverPrimitive.Close data-slot={slotOf("popover-close")} {...props} />
  );
}

function PopoverAnchor({
  ref,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  // An element of the app's own, a toolbar's ⋯, or what it measures itself.
  useLayoutEffect(() => {
    const against = props.virtualRef?.current;
    if (isElement(against)) steady(against);
  });
  return (
    <PopoverPrimitive.Anchor
      ref={useComposedRef(ref, useContext(PopoverOpen)?.anchor, steady)}
      data-slot={slotOf("popover-anchor")}
      {...props}
    />
  );
}

/**
 * Under a `FilterMenu` opening on a phone it is that menu's sheet, laid out
 * as `DropdownMenuContent`'s is, at the sheet's own size whatever width
 * `className` gives the floating surface; a popover inside it is a popover
 * again.
 *
 * A dialog to a screen reader, which says its `aria-label` as it opens, and
 * "dialog" alone without one.
 */
function PopoverContent({
  ref,
  className,
  style,
  align = "start",
  sideOffset = 4,
  // Radix's sticky="partial" default keeps the surface glued to an anchor that
  // is leaving the viewport, and lets it follow the anchor out. See
  // DropdownMenuContent, which makes the same trade for the same reason.
  sticky = "always",
  collisionPadding = 8,
  avoidCollisions,
  onKeyDown,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onPointerDownCapture,
  onPointerDownOutside,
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
  const content = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useComposedRef(ref, setSurface, content);
  useMenuSheetRoom(surface, sheet);
  useKeepClear(surface);
  const state = useContext(PopoverOpen);
  const open = state?.open ?? false;
  const modal = state?.modal ?? false;
  useOverKeyboard(surface, open && !sheet, state?.anchor, state?.trigger);
  // Another window's, when the popover is portalled into one.
  const owner = otherDocument(container ?? fallback);
  // Until it has left the page, not until it is told to close: Radix keeps the
  // page off the pointer while a modal one fades or slides away, and a page let
  // go of first was styled anew as it set off, and again once it had gone.
  usePageHold(
    modal && (open || surface !== null),
    container ?? fallback,
    surface,
  );
  const close = () => state?.setOpen(false);
  const { layer, held } = useOpenLayer({
    owner,
    open,
    modal,
    surface: () => content.current,
    onEscapeKeyDown: props.onEscapeKeyDown,
    close,
  });
  // Radix's modal popover locks this window's scrolling alone, which
  // `FreeThisWindow` lets go of.
  useLayoutEffect(() => {
    if (owner !== null && open && modal) return lockScroll(owner);
  }, [owner, open, modal]);
  const interactOutside = (event: InteractOutside) => {
    onInteractOutside?.(event);
    // Mirrors the condition Radix's non-modal branch keeps for itself,
    // `event.defaultPrevented` check included, so the restore below can
    // stand aside in exactly the cases Radix would.
    if (!event.defaultPrevented) interactedOutside.current = true;
  };
  const pressedInside = usePressOutside({
    layer,
    open,
    trigger: state?.trigger ?? trigger,
    onPointerDownOutside,
    onInteractOutside: interactOutside,
    close,
  });
  const styled = sheet ? sheetStyle(style) : style;
  const dir = useOverlayDirection(
    open,
    () => state?.trigger.current ?? state?.anchor.current,
    container ?? fallback,
  );
  return (
    <PopoverPrimitive.Portal container={container ?? fallback}>
      <PopoverPrimitive.Content
        data-slot={slotOf("popover-content")}
        ref={surfaceRef}
        dir={dir}
        align={align}
        sideOffset={sideOffset}
        sticky={sticky}
        collisionPadding={roundedEdgePadding(collisionPadding)}
        avoidCollisions={sheet ? false : avoidCollisions}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (owner !== null || isLeftUnkept(layer)) loopTab(event);
        }}
        onPointerDownCapture={(event) => {
          onPointerDownCapture?.(event);
          pressedInside(event);
        }}
        onOpenAutoFocus={(event) => {
          onOpenAutoFocus?.(event);
          if (modal) holdFocus(event, () => isLeftUnkept(layer));
          if (owner !== null) {
            // Radix leaves the focus on the popover itself there: it asks this
            // document whether anything in it took the focus.
            if (!event.defaultPrevented) {
              event.preventDefault();
              const surface = event.currentTarget as HTMLElement;
              // Nor does it see a field that has it already.
              if (
                !surface.contains(surface.ownerDocument.activeElement) &&
                !focusWanted(surface)
              )
                focusFirst(surface);
            }
          } else if (
            !event.defaultPrevented &&
            focusWanted(event.currentTarget as HTMLElement)
          ) {
            // Else Radix goes on to the first control.
            event.preventDefault();
          }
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
        onPointerDownOutside={onPointerDownOutside}
        onInteractOutside={interactOutside}
        onCloseAutoFocus={(event) => {
          releaseFocus(event);
          onCloseAutoFocus?.(event);
          // Cleared before anything can return early, which is where Radix
          // clears its own: a close that bails out still ends this cycle, and
          // a flag surviving into the next one would make a later close stand
          // aside for an interaction that belonged to this one.
          const outside = interactedOutside.current;
          interactedOutside.current = false;
          if (event.defaultPrevented) return;
          // Radix never heard of that press in another window, nor of one it
          // missed here (`usePressOutside`), and would hand the focus back
          // over whatever it went to.
          if (outside && !modal) event.preventDefault();
          // Every popover here is non-modal, so a click outside reaches what
          // is under it and focus is already wherever the user just put it —
          // a text box, the next field. Radix deliberately skips its
          // restore then, and taking it over anyway would drag focus back to
          // the trigger and take a phone's keyboard down with it. Falling
          // through rather than preventDefault()ing hands that decision back:
          // Radix suppresses the restore, moving neither focus nor the page.
          if (outside) return;
          const element = trigger.current;
          if (element === null) {
            // Opened by `open` alone, or with an `autoFocus` in it, before
            // which Radix sends no event to find the trigger at. With nothing
            // noted either, fall through to Radix's own restore rather than
            // preventDefault() into a focusless document.
            if (returnFocusFrom(event.currentTarget as HTMLElement))
              event.preventDefault();
            return;
          }
          event.preventDefault();
          // Radix restores focus with a bare focus(), which lets the browser
          // scroll the trigger back into view — obeying the scroll-padding
          // useScrollInsets writes on <html>. Measured as a 300px jump on
          // Escape (T-388).
          element.focus({ preventScroll: true });
        }}
        className={clsx(partClass("popover-content"), className)}
        style={held ? { ...held, ...styled } : styled}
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
        <NoteOpener
          content={content}
          owner={owner}
          then={(surface) => {
            // What the last opening found, should this one find none.
            trigger.current = null;
            if (modal) holdFocusIn(surface, () => isLeftUnkept(layer));
          }}
        />
        <ToastRegionBranches />
        {owner !== null && modal && <FreeThisWindow locked />}
        {sheet && (
          <MenuSheetEdge
            open={open}
            surface={surface}
            into={container ?? fallback}
          />
        )}
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverAnchor, PopoverClose, PopoverContent, PopoverTrigger };
