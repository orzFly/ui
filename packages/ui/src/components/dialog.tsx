import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rememberOpener, returnToOpener } from "../lib/focus-return.ts";
import {
  focusFirst,
  holdFocus,
  lockScroll,
  loopTab,
  otherDocument,
  releaseFocus,
} from "../lib/other-window.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { ToastRegionBranches } from "../lib/toast-region.ts";
import { cn } from "../lib/utils.ts";
import { Button } from "./button.tsx";
import { ModuleMarker } from "./card.tsx";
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
  setOpen: (open: boolean) => void;
} | null>(null);

function Dialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  // Held here, and handed to Radix as controlled, because Radix keeps the
  // state to its own parts: a dialog in another window draws its own scrim
  // (UI-232), which has to close in the same render as the content to fade
  // out with it.
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;
  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );
  const state = useMemo(() => ({ open, setOpen }), [open, setOpen]);
  return (
    <DialogOpen.Provider value={state}>
      <DialogPrimitive.Root
        data-slot="dialog"
        open={open}
        onOpenChange={setOpen}
        {...props}
      />
    </DialogOpen.Provider>
  );
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({
  container,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  const fallback = usePortalContainer();
  return (
    <DialogPrimitive.Portal
      data-slot="dialog-portal"
      container={container ?? fallback}
      {...props}
    />
  );
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

// Under raymond a modal window neither dims nor blurs what it covers.
const overlayClasses =
  "fixed inset-0 isolate z-50 bg-scrim duration-(--duration-overlay) supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 raymond:backdrop-blur-none";

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(overlayClasses, className)}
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
 */
function OtherWindowOverlay({
  owner,
  open,
  onPress,
  ...props
}: React.ComponentProps<"div"> & {
  owner: Document;
  open: boolean;
  onPress: (press: PointerEvent, scrim: HTMLElement) => void;
}) {
  const pressed = useRef<PointerEvent | null>(null);
  // For as long as the scrim is drawn, its closing fade included, as
  // Radix's lock is.
  useEffect(() => lockScroll(owner), [owner]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a pointer's way out of the dialog; Escape is the keyboard's, and Radix's scrim carries no role either
    <div
      {...props}
      data-slot="dialog-overlay"
      data-state={open ? "open" : "closed"}
      className={overlayClasses}
      // The page beneath takes no pointer while a modal is open, and the
      // scrim would inherit that; Radix's turns it back on the same way.
      style={{ pointerEvents: "auto" }}
      onPointerDown={(event) => {
        event.nativeEvent.stopPropagation();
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
  className,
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
   * `document.body`. In another window's document (Picture-in-Picture) the
   * dialog keeps the focus, closes on its scrim and locks scrolling there, as
   * it does here.
   */
  container?: React.ComponentProps<typeof DialogPrimitive.Portal>["container"];
  showCloseButton?: boolean;
}) {
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  const owner = otherDocument(container);
  const state = React.useContext(DialogOpen);
  return (
    <DialogPortal container={container}>
      {owner !== null && state !== null ? (
        <OtherWindowOverlay
          owner={owner}
          open={state.open}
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
        data-slot="dialog-content"
        className={cn(
          // A flex column, not a grid: an auto grid row never shrinks below
          // its content, so a capped grid has no room to give back. Here a
          // DialogBody shrinks and scrolls while the title bar and footer stay
          // put; a dialog without one, or too short even for those, scrolls
          // whole, so its footer is still reached. Every other child keeps its
          // height, or a part drawn at a fixed one (a Skeleton, an image's
          // box) would be the one to give. Clipped across: the corner X's
          // touch hit area reaches past the frame, and as a scroller the
          // content would otherwise scroll sideways by that much.
          // The duration is for the open/close keyframes, but it is also a
          // transition-duration over the initial `transition-property: all`,
          // so without transition-none anything that resizes the dialog while
          // open (a viewer growing with its zoom) eased, reduced motion or
          // not. Popover, menu, select and hover card carry it for the same
          // reason. Under raymond the muted text colour is kept aside for a
          // search field in the title bar, which takes the caption's over it.
          // A part inside that paints the ground it sits on (bg-background, a
          // code block) paints the dialog's, as it does a card's.
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-x-hidden overflow-y-auto rounded-surface bg-popover p-4 text-ui [--background:var(--popover)] text-popover-foreground shadow-overlay ring-1 ring-border duration-(--duration-overlay) transition-none outline-none raymond:ring-0 raymond:[--field-muted-foreground:var(--muted-foreground)] sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-(--overlay-zoom) data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-(--overlay-zoom) [&>:not([data-slot=dialog-body])]:shrink-0",
          className,
        )}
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
          // Under raymond the corner X is the title bar's close box, a small
          // raised button; held, it sinks as a push button does. On touch it
          // sits far enough in for its hit area to end at the frame, which
          // clips it: down by the rest of the hit area, and in by its own
          // margin, the room an icon button keeps beside it. Under raymond
          // the title bar grows to the touch spacing to keep it there, the X
          // at its middle (the bar's 3px inset, half the bar, less half the
          // 14px box), and the room is what the 16px box leaves of it.
          <DialogCloseButton className="absolute top-1.5 right-2 touch:top-hit-sm touch:right-0 raymond:top-[5px] raymond:right-[5px] raymond:touch:top-[calc(var(--spacing-touch)/2-4px)] raymond:touch:right-0 raymond:touch:[--hit-room:calc((var(--spacing-touch)-16px)/2)] raymond:h-3.5 raymond:w-4 raymond:min-w-0 raymond:bg-(--3d-face) raymond:shadow-raised raymond:hover:shadow-raised raymond:focus-visible:shadow-[inset_-1px_-1px_var(--3d-dark-shadow),inset_1px_1px_var(--3d-highlight),inset_-2px_-2px_var(--3d-shadow),inset_2px_2px_var(--3d-light)] raymond:[--focus-offset:-3px] raymond:[--muted:var(--3d-face)] raymond:active:shadow-pressed" />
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
    <DialogPrimitive.Close data-slot="dialog-close" asChild>
      <Button
        variant="ghost"
        size="icon-sm"
        // Under raymond the close box's X. Its size names the icons Button
        // sizes, as Button's own rule does, which a bare [&_svg] loses to.
        className={cn(
          "raymond:[&_svg:not([class*='size-'])]:size-2.5 raymond:[&_svg]:stroke-3",
          className,
        )}
        {...props}
      >
        <XIcon />
        <span className="sr-only">Close</span>
      </Button>
    </DialogPrimitive.Close>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-3 raymond:gap-2", className)}
      {...props}
    />
  );
}

/** The part between the header and the footer that scrolls on a short screen. */
function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        // Out to the dialog's edges, so the scrollbar sits on the frame, and
        // into its gaps above and below, so a focus ring drawn round a field
        // at the body's first or last line is not clipped on any side; the
        // padding puts the content back where it was. A sliver of body
        // scrolls nothing usefully, so below a few lines the dialog scrolls
        // whole instead; calc-size() keeps a shorter body at its own height,
        // and a browser without it lets the body shrink as far as it must.
        "-mx-4 -my-1 min-h-[calc-size(max-content,min(size,4rem))] overflow-y-auto px-4 py-1",
        className,
      )}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        // Under raymond the buttons sit on the dialog's face, under no rule.
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-surface border-t bg-muted/50 p-4 sm:flex-row sm:justify-end raymond:border-t-transparent raymond:bg-transparent",
        // Straight after a header with nothing to show under its title (no
        // description, or one only a screen reader reads), the dialog's gap
        // would hold nothing, a blank band between the title's rule and the
        // footer's. The footer closes it, and the title's rule is the one
        // between them.
        "[[data-slot=dialog-header]:not(:has(>:not([data-slot=dialog-title],.sr-only)))+&]:-mt-4 [[data-slot=dialog-header]:not(:has(>:not([data-slot=dialog-title],.sr-only)))+&]:border-t-0",
        className,
      )}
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

// A title inside a DialogTitleBar leaves the caption to the bar.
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
        data-slot="dialog-title-bar"
        // Its commands rest in quiet ink beside a title in ink, as a card
        // header's do, and step their keys from the dialog they stand on
        // rather than from the card colour.
        // Under raymond the whole row is the caption, as DialogTitle alone
        // is, and its icon buttons the small raised caption boxes. On touch
        // the caption is the touch spacing tall, and each box keeps beside it
        // what its 16px leave of that, as the corner X does.
        className={cn(
          "-mx-4 -mt-4 flex items-center gap-1 border-b border-border/60 px-4 py-1.5 text-muted-foreground [--card:var(--background)]",
          "raymond:mx-[calc(var(--spacing)*-4+3px)] raymond:mt-[calc(var(--spacing)*-4+3px)] raymond:min-h-4.5 raymond:touch:min-h-touch raymond:border-b-0 raymond:bg-[linear-gradient(to_right,var(--caption),color-mix(in_oklab,var(--caption),var(--caption-gradient))_60%,var(--caption-gradient))] raymond:py-0 raymond:pr-0.5 raymond:pl-[3px] raymond:font-bold raymond:text-(--caption-foreground) raymond:in-[[data-slot=dialog-content]:not(:focus-within)]:bg-[linear-gradient(to_right,var(--caption-inactive),var(--caption-inactive-gradient))] raymond:in-[[data-slot=dialog-content]:not(:focus-within)]:text-(--caption-inactive-foreground) raymond:[--muted-foreground:currentColor] raymond:[&_[data-slot=module-marker]]:bg-transparent raymond:[&_[data-slot=module-marker]]:text-current raymond:gap-0.5",
          "raymond:[&_button[data-size^=icon]]:h-3.5 raymond:[&_button[data-size^=icon]]:w-4 raymond:[&_button[data-size^=icon]]:min-w-0 raymond:touch:[&_button[data-size^=icon]]:[--hit-room:calc((var(--spacing-touch)-16px)/2)] raymond:[&_button[data-size^=icon]]:bg-(--3d-face) raymond:[&_button[data-size^=icon]]:text-foreground raymond:[&_button[data-size^=icon]]:shadow-raised raymond:[&_button[data-size^=icon]:active]:shadow-pressed raymond:[&_button[data-size^=icon][aria-pressed=true]]:shadow-pressed raymond:[&_button[data-size^=icon]:hover]:bg-(--3d-face) raymond:[&_button[data-size^=icon]:hover]:shadow-raised raymond:[&_button[data-size^=icon]:focus-visible]:shadow-[inset_-1px_-1px_var(--3d-dark-shadow),inset_1px_1px_var(--3d-highlight),inset_-2px_-2px_var(--3d-shadow),inset_2px_2px_var(--3d-light)] raymond:[&_button[data-size^=icon]]:[--focus-offset:-3px] raymond:[&_button[data-size^=icon]_svg]:size-2.5 raymond:[&_button[data-size^=icon]_svg]:stroke-3",
          // Its buttons with words are raised boxes of the same height, the
          // window text on the face: the caption's white over the light end
          // of its gradient reads at about 2:1. One held on sinks.
          "raymond:[&_button:not([data-size^=icon])]:h-3.5 raymond:[&_button:not([data-size^=icon])]:min-h-0 raymond:[&_button:not([data-size^=icon])]:px-1 raymond:[&_button:not([data-size^=icon])]:bg-(--3d-face) raymond:[&_button:not([data-size^=icon])]:text-foreground raymond:[&_button:not([data-size^=icon])]:font-normal raymond:[&_button:not([data-size^=icon])]:shadow-raised raymond:[&_button:not([data-size^=icon])]:[--muted-foreground:var(--foreground)] raymond:[&_button:not([data-size^=icon]):hover]:bg-(--3d-face) raymond:[&_button:not([data-size^=icon]):hover]:shadow-raised raymond:[&_button:not([data-size^=icon]):active]:shadow-pressed raymond:[&_button:not([data-size^=icon])[aria-pressed=true]]:shadow-pressed raymond:[&_button:not([data-size^=icon]):focus-visible]:shadow-[inset_-1px_-1px_var(--3d-dark-shadow),inset_1px_1px_var(--3d-highlight),inset_-2px_-2px_var(--3d-shadow),inset_2px_2px_var(--3d-light)] raymond:[&_button:not([data-size^=icon])]:[--focus-offset:-3px] raymond:[&_button:not([data-size^=icon])_svg]:size-3",
          // A search field in it is a field on the window colour, lettered
          // and greyed as any field is, not in the caption's white.
          "raymond:[&_[data-slot=toolbar-search-field]]:font-normal raymond:[&_[data-slot=toolbar-search-field]]:text-foreground raymond:[&_[data-slot=toolbar-search-field]]:[--muted-foreground:var(--field-muted-foreground)]",
          className,
        )}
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
      data-slot="dialog-title"
      className={cn(
        "font-heading text-title leading-none font-medium flex items-center gap-2",
        inBar && "min-w-0 text-foreground raymond:font-bold",
        // Under raymond the title is the window's title bar: it spans the
        // top in the caption gradient, three pixels in from the frame, grey
        // while the dialog does not hold the focus; quiet text in it and the
        // module marker take the caption's text colour, on no tile.
        !inBar &&
          "-mx-4 -mt-4 border-b border-border/60 px-4 py-2.5 pr-10 raymond:mx-[calc(var(--spacing)*-4+3px)] raymond:mt-[calc(var(--spacing)*-4+3px)] raymond:min-h-4.5 raymond:touch:min-h-touch raymond:border-b-0 raymond:bg-[linear-gradient(to_right,var(--caption),color-mix(in_oklab,var(--caption),var(--caption-gradient))_60%,var(--caption-gradient))] raymond:py-0 raymond:pr-0.5 raymond:pl-[3px] raymond:font-bold raymond:text-(--caption-foreground) raymond:in-[[data-slot=dialog-content]:not(:focus-within)]:bg-[linear-gradient(to_right,var(--caption-inactive),var(--caption-inactive-gradient))] raymond:in-[[data-slot=dialog-content]:not(:focus-within)]:text-(--caption-inactive-foreground) raymond:[--muted-foreground:currentColor] raymond:[&>[data-slot=module-marker]]:bg-transparent raymond:[&>[data-slot=module-marker]]:text-current",
        className,
      )}
      {...props}
    >
      <ModuleMarker icon={icon} />
      {inBar ? (
        // Cut short on a line one font size tall, which would clip its
        // descenders: the padding widens the clip, the margin gives the
        // height back.
        <ToolbarItemText className="-my-1 py-1">{children}</ToolbarItemText>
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
      data-slot="dialog-description"
      className={cn(
        // Under raymond in the window text, as a message box's.
        "text-ui text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground raymond:text-foreground",
        className,
      )}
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
