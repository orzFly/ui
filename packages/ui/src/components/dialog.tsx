import "#base/dialog.css";
import "#look/dialog.css";
import { clsx } from "clsx";
import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as React from "react";
import { useEffect, useMemo, useRef } from "react";
import { rememberOpener, returnToOpener } from "../lib/focus-return.ts";
import { useOpenState } from "../lib/open-state.ts";
import {
  focusFirst,
  holdFocus,
  lockScroll,
  loopTab,
  otherDocument,
  releaseFocus,
  useHeldStyle,
} from "../lib/other-window.ts";
import { usePageHold } from "../lib/page-hold.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { useStandingListeners } from "../lib/standing-listeners.ts";
import { useKeepClear } from "../lib/toast-clearance.ts";
import { ToastRegionBranches } from "../lib/toast-region.ts";
import { partClass, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import { ModuleMarker } from "./card.tsx";
import { useComposedRef } from "./overflow/util.ts";
import {
  CommandTooltip,
  TITLE_KEEP_CHARS,
  Toolbar,
  ToolbarFocusable,
  ToolbarItem,
  ToolbarItemText,
  ToolbarOverflow,
} from "./toolbar.tsx";

/** Room left in `delta`'s direction, by the axis the gesture is mostly on. */
function hasScrollRoom(node: Element, horizontal: boolean, delta: number) {
  const style = getComputedStyle(node);
  const overflow = horizontal ? style.overflowX : style.overflowY;
  if (overflow === "visible" || overflow === "hidden" || overflow === "clip")
    return false;
  const travel = horizontal
    ? node.scrollWidth - node.clientWidth
    : node.scrollHeight - node.clientHeight;
  if (travel < 1) return false;
  // A right-to-left box counts scrollLeft down from 0, so the gesture and the
  // position have to pass through the same flip. Correcting only the position
  // asks the question backwards: every branch answers for the other direction.
  const factor = horizontal && style.direction === "rtl" ? -1 : 1;
  const position = factor * (horizontal ? node.scrollLeft : node.scrollTop);
  return factor * delta > 0 ? travel - position >= 1 : position >= 1;
}

/**
 * The modal scroll lock decides whether a gesture would overscroll by walking
 * up from `event.target`, and an open shadow root retargets that to its host —
 * so a scroller *inside* the shadow tree is invisible to it and every gesture
 * over one is cancelled. Scrollers above the host are visible, which is why a
 * dialog's own body already scrolls while a code diff rendered in a shadow root
 * does not (T-450).
 *
 * Measured on Chromium 153: over such a diff all ten wheels were cancelled and
 * `scrollLeft` never left 0, while a plain `overflow-x: scroll` div added to
 * the same dialog scrolled normally. Room to move is required, in this
 * gesture's own direction, so a scroller at its end still reaches the lock and
 * the page behind the dialog stays where it was.
 */
function releaseShadowScroll(
  event: React.SyntheticEvent<HTMLElement>,
  horizontal: boolean,
  delta: number,
) {
  const target = event.nativeEvent.target;
  const path = event.nativeEvent.composedPath();
  if (path[0] === target) return;
  if (delta === 0) return;
  for (const node of path) {
    // From the host upwards the lock reads the same nodes this loop would.
    if (node === target) return;
    if (node instanceof Element && hasScrollRoom(node, horizontal, delta)) {
      // The lock listens on the document; leaving before the event gets there
      // is what lets the browser scroll this container as it normally would.
      event.stopPropagation();
      return;
    }
  }
}

function releaseShadowWheel(event: React.WheelEvent<HTMLElement>) {
  const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
  releaseShadowScroll(
    event,
    horizontal,
    horizontal ? event.deltaX : event.deltaY,
  );
}

/**
 * The same release for a finger (T-471): one `shouldPrevent` is registered for
 * `wheel` and `touchmove` alike, so a drag reaches the identical dead end.
 *
 * A touchmove carries no delta, and the lock derives one by subtracting the
 * live touch from where the gesture started — not from the previous move. This
 * subtracts the same pair, because the two answers have to match: a
 * move-to-move delta is a few noisy pixels, and a drag it puts on one axis is a
 * drag the lock is judging on the other.
 */
function releaseShadowDrag(
  event: React.TouchEvent<HTMLElement>,
  origin: { x: number; y: number } | null,
) {
  // A second finger is the lock's pinch-zoom case, which it answers before it
  // ever asks about scrollers, so this one leaves too. With the one finger
  // left, `touches[0]` is the same point the lock reads out of
  // `changedTouches`.
  if (origin === null || event.touches.length !== 1) return;
  const touch = event.touches[0];
  const deltaX = origin.x - touch.clientX;
  const deltaY = origin.y - touch.clientY;
  const horizontal = Math.abs(deltaX) > Math.abs(deltaY);
  releaseShadowScroll(event, horizontal, horizontal ? deltaX : deltaY);
}

const DialogOpen = React.createContext<{
  open: boolean;
  modal: boolean;
  setOpen: (open: boolean) => void;
} | null>(null);

function Dialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  modal = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  useStandingListeners();
  // Held here for the content too: a dialog in another window draws its own
  // scrim (UI-232), which has to close in the same render as the content to
  // fade out with it.
  const [open, setOpen] = useOpenState(openProp, defaultOpen, onOpenChange);
  const state = useMemo(
    () => ({ open, modal, setOpen }),
    [open, modal, setOpen],
  );
  return (
    <DialogOpen.Provider value={state}>
      <DialogPrimitive.Root
        data-slot={slotOf("dialog")}
        open={open}
        onOpenChange={setOpen}
        modal={modal}
        {...props}
      />
    </DialogOpen.Provider>
  );
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return (
    <DialogPrimitive.Trigger data-slot={slotOf("dialog-trigger")} {...props} />
  );
}

function DialogPortal({
  container,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  const fallback = usePortalContainer();
  return (
    <DialogPrimitive.Portal
      data-slot={slotOf("dialog-portal")}
      container={container ?? fallback}
      {...props}
    />
  );
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return (
    <DialogPrimitive.Close data-slot={slotOf("dialog-close")} {...props} />
  );
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot={slotOf("dialog-overlay")}
      className={clsx(partClass("dialog-overlay"), className)}
      {...props}
    />
  );
}

type PointerDownOutside = Parameters<
  NonNullable<
    React.ComponentProps<typeof DialogPrimitive.Content>["onPointerDownOutside"]
  >
>[0];

/**
 * The scrim of a dialog in another window's document (UI-232), in place of
 * Radix's: its scroll lock holds this window's document, and it judges a
 * press outside by `instanceof Node` against this realm's `Node`, which no
 * node of another window is, so a press on it never closed the dialog.
 *
 * The press is kept from reaching that document, so a Radix that judges it
 * correctly cannot close the dialog a second time.
 *
 * With a select's list or a menu open over the dialog the press is theirs, and
 * closes them alone, as in this window (UI-631): `content` is off the pointer
 * then, and a press on it comes to the scrim too. Asked as the press sets out,
 * on the window, since on its way here it closes them.
 */
function OtherWindowOverlay({
  owner,
  open,
  content,
  onPress,
  ...props
}: Omit<React.ComponentProps<"div">, "content"> & {
  owner: Document;
  open: boolean;
  content: React.RefObject<HTMLElement | null>;
  onPress: (press: PointerEvent, scrim: HTMLElement) => void;
}) {
  const pressed = useRef<PointerEvent | null>(null);
  const covered = useRef(false);
  useEffect(() => {
    const view = owner.defaultView;
    const ask = () => {
      covered.current = content.current?.style.pointerEvents === "none";
    };
    view?.addEventListener("pointerdown", ask, true);
    return () => view?.removeEventListener("pointerdown", ask, true);
  }, [owner, content]);
  // For as long as the scrim is drawn, its closing fade included, as
  // Radix's lock is.
  useEffect(() => lockScroll(owner), [owner]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a pointer's way out of the dialog; Escape is the keyboard's, and Radix's scrim carries no role either
    <div
      {...props}
      data-slot={slotOf("dialog-overlay")}
      data-state={open ? "open" : "closed"}
      className={partClass("dialog-overlay")}
      // The page beneath takes no pointer while a modal is open, and the
      // scrim would inherit that; Radix's turns it back on the same way.
      style={{ pointerEvents: "auto" }}
      onPointerDown={(event) => {
        event.nativeEvent.stopPropagation();
        pressed.current = null;
        if (covered.current) return;
        // As Radix's: a primary press closes on its click, any other button
        // at once.
        if (event.button === 0) pressed.current = event.nativeEvent;
        else onPress(event.nativeEvent, event.currentTarget);
      }}
      onClick={(event) => {
        const press = pressed.current;
        pressed.current = null;
        if (press !== null) onPress(press, event.currentTarget);
      }}
    />
  );
}

function DialogContent({
  ref,
  className,
  style,
  children,
  showCloseButton = true,
  onWheel,
  onTouchStart,
  onTouchMove,
  onKeyDown,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onPointerDownOutside,
  onInteractOutside,
  container,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  /**
   * The element the dialog is portalled into: by default the portal
   * container of the theme root it is opened in (`usePortalContainer`), else
   * `document.body`. In another window's document (Picture-in-Picture),
   * given here or by the portal container, the dialog keeps the focus,
   * closes on its scrim and locks scrolling there, as it does here.
   */
  container?: React.ComponentProps<typeof DialogPrimitive.Portal>["container"];
  showCloseButton?: boolean;
}) {
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  // The container it is portalled into, given or from the context: either
  // may be another window's.
  const fallback = usePortalContainer();
  const owner = otherDocument(container ?? fallback);
  const state = React.useContext(DialogOpen);
  const content = useRef<HTMLDivElement | null>(null);
  const contentRef = useComposedRef(ref, content);
  const held = useHeldStyle(owner, state?.open ?? false);
  usePageHold(
    state?.open === true && state.modal,
    container ?? fallback,
    "scrim",
  );
  return (
    <DialogPortal container={container}>
      {owner !== null && state !== null ? (
        <OtherWindowOverlay
          owner={owner}
          open={state.open}
          content={content}
          onPress={(press, scrim) => {
            // One event for both handlers, dispatched on the scrim as Radix
            // dispatches its own, so `target` and `detail` read the same.
            const view = scrim.ownerDocument.defaultView ?? window;
            const outside: PointerDownOutside = new view.CustomEvent(
              "dismissableLayer.pointerDownOutside",
              { cancelable: true, detail: { originalEvent: press } },
            );
            const handle = (event: Event) => {
              const pressed = event as PointerDownOutside;
              onPointerDownOutside?.(pressed);
              // Radix's modal content leaves a right click alone, and a
              // control-click, which opens the context menu on macOS.
              if (press.button === 2 || (press.button === 0 && press.ctrlKey))
                pressed.preventDefault();
              onInteractOutside?.(pressed);
            };
            scrim.addEventListener(outside.type, handle, { once: true });
            scrim.dispatchEvent(outside);
            if (!outside.defaultPrevented) state.setOpen(false);
          }}
        />
      ) : (
        <DialogOverlay />
      )}
      <DialogPrimitive.Content
        ref={contentRef}
        data-slot={slotOf("dialog-content")}
        className={clsx(partClass("dialog-content"), className)}
        style={held ? { ...held, ...style } : style}
        onWheel={(event) => {
          onWheel?.(event);
          if (!event.isPropagationStopped()) releaseShadowWheel(event);
        }}
        onTouchStart={(event) => {
          onTouchStart?.(event);
          // Rebaselined by a single finger, and never cleared by the others:
          // the lock's `scrollTouchStart` keeps judging across an extra finger,
          // so dropping the origin there left the rest of that gesture with
          // nothing to subtract and no release at all — one finger down, a
          // second tapped and lifted, and the drag it was in the middle of went
          // back to being cancelled until every finger came up (T-490). While
          // the extra finger is down the pinch-zoom branch in
          // `releaseShadowDrag` is what stands the release down.
          if (event.touches.length === 1)
            dragOrigin.current = {
              x: event.touches[0].clientX,
              y: event.touches[0].clientY,
            };
        }}
        onTouchMove={(event) => {
          onTouchMove?.(event);
          if (!event.isPropagationStopped())
            releaseShadowDrag(event, dragOrigin.current);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (owner !== null) loopTab(event);
        }}
        onOpenAutoFocus={(event) => {
          // Before the caller's handler, which may move the focus inside to
          // pick the first one: the opener is read from where the focus is.
          rememberOpener(event);
          onOpenAutoFocus?.(event);
          if (owner === null) return;
          holdFocus(event);
          // Radix finds no candidate there to take the focus, by asking this
          // document whether one did, and leaves it on the dialog itself.
          if (event.defaultPrevented) return;
          event.preventDefault();
          focusFirst(event.currentTarget as HTMLElement);
        }}
        onCloseAutoFocus={(event) => {
          releaseFocus(event);
          onCloseAutoFocus?.(event);
          returnToOpener(event);
        }}
        onPointerDownOutside={onPointerDownOutside}
        onInteractOutside={onInteractOutside}
        {...props}
      >
        {children}
        <ToastRegionBranches />
        {showCloseButton && (
          <DialogCloseButton className={partClass("dialog-close")} />
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

/**
 * The X on its own, for a dialog whose title bar is a row of controls: laid
 * out as the row's last item it shares their centre and right edge, which
 * the corner-pinned one cannot know. Pass `showCloseButton={false}` to that
 * dialog's content. In a `DialogTitleBar` it never goes into the ⋯ menu,
 * which stands before it.
 */
function DialogCloseButton(props: React.ComponentProps<typeof Button>) {
  const inBar = React.useContext(InTitleBar);
  if (!inBar) return <CloseButton {...props} />;
  return (
    <>
      {/* The X is the row's last control, so the ⋯ stands before it. */}
      <ToolbarOverflow />
      <ToolbarItem>
        <ToolbarFocusable>
          <CommandTooltip enabled text="Close">
            <CloseButton {...props} />
          </CommandTooltip>
        </ToolbarFocusable>
      </ToolbarItem>
    </>
  );
}

function CloseButton({
  className,
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <DialogPrimitive.Close data-slot={slotOf("dialog-close")} asChild>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close"
        className={className}
        {...props}
      >
        <XIcon />
      </Button>
    </DialogPrimitive.Close>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("dialog-header")}
      className={clsx(partClass("dialog-header"), className)}
      {...props}
    />
  );
}

/** The part between the header and the footer that scrolls on a short screen. */
function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("dialog-body")}
      className={clsx(partClass("dialog-body"), className)}
      {...props}
    />
  );
}

function DialogFooter({
  ref,
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  const [footer, setFooter] = React.useState<HTMLDivElement | null>(null);
  useKeepClear(footer);
  return (
    <div
      ref={useComposedRef(ref, setFooter)}
      data-slot={slotOf("dialog-footer")}
      className={clsx(partClass("dialog-footer"), className)}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

// A title inside a DialogTitleBar keeps no room for the corner X.
const InTitleBar = React.createContext(false);

/**
 * A title row, a `Toolbar` of its own look: the `DialogTitle` and the
 * controls that act on the dialog's subject beside it, ending with a
 * `DialogCloseButton` (pass `showCloseButton={false}` to the content). What
 * does not fit goes into a ⋯ before the X, by the toolbar's rules; the title
 * keeps its first `TITLE_KEEP_CHARS` characters, and the X always stays.
 * Name it with `aria-label`.
 */
function DialogTitleBar({
  className,
  size = "sm",
  ...props
}: Omit<
  React.ComponentProps<typeof Toolbar>,
  "pane" | "fit" | "edge" | "frame"
>) {
  return (
    <InTitleBar.Provider value={true}>
      <Toolbar
        pane={false}
        size={size}
        data-slot={slotOf("dialog-title-bar")}
        className={clsx(partClass("dialog-title-bar"), className)}
        {...props}
      />
    </InTitleBar.Provider>
  );
}

/** The title, after the module marker. */
function DialogTitle({
  className,
  icon,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title> & {
  /** The module marker's icon; omitted, the title has none. */
  icon?: React.ReactNode;
}) {
  const inBar = React.useContext(InTitleBar);
  const title = (
    <DialogPrimitive.Title
      data-slot={slotOf("dialog-title")}
      data-in-bar={inBar ? "" : undefined}
      className={clsx(partClass("dialog-title"), className)}
      {...props}
    >
      <ModuleMarker icon={icon} />
      {inBar ? (
        <ToolbarItemText className={partClass("dialog-title-text")}>
          {children}
        </ToolbarItemText>
      ) : (
        children
      )}
    </DialogPrimitive.Title>
  );
  if (!inBar) return title;
  return (
    <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
      {title}
    </ToolbarItem>
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot={slotOf("dialog-description")}
      className={clsx(partClass("dialog-description"), className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTitleBar,
  DialogTrigger,
};
