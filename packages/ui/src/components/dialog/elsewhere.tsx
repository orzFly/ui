import type { Dialog } from "radix-ui";
import type * as React from "react";
import { useEffect, useMemo, useRef } from "react";
import { rememberOpener, returnToOpener } from "../../lib/focus-return.ts";
import {
  focusFirst,
  holdFocus,
  lockScroll,
  loopTab,
  releaseFocus,
} from "../../lib/other-window.ts";
import { usePressOutside } from "../menu-sheet/press-outside.ts";

/**
 * What a dialog and a sheet do alike, in this window and, in place of Radix, in another window's
 * document (`other-window.ts`). They share it: a sheet that had only the first half of it closed on
 * no press of its scrim there, and let the focus and the scrolling go (UI-640).
 */

type Content = React.ComponentProps<typeof Dialog.Content>;
type PressOutside = Parameters<NonNullable<Content["onPointerDownOutside"]>>[0];

/** What the root holds for its content, which draws a scrim that has to close with it. */
export interface DialogState {
  open: boolean;
  modal: boolean;
  setOpen: (open: boolean) => void;
  trigger: React.RefObject<HTMLButtonElement | null>;
}

export function useDialogState(
  open: boolean,
  modal: boolean,
  setOpen: (open: boolean) => void,
): DialogState {
  const trigger = useRef<HTMLButtonElement | null>(null);
  return useMemo(
    () => ({ open, modal, setOpen, trigger }),
    [open, modal, setOpen],
  );
}

/**
 * The scrim of a modal dialog in another window's document (UI-232), in place of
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
export function OtherWindowScrim({
  owner,
  state,
  content,
  onPointerDownOutside,
  onInteractOutside,
  ...props
}: Omit<React.ComponentProps<"div">, "content"> &
  Pick<Content, "onPointerDownOutside" | "onInteractOutside"> & {
    owner: Document;
    state: DialogState;
    content: React.RefObject<HTMLElement | null>;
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

  const close = (press: PointerEvent, scrim: HTMLElement) => {
    // One event for both handlers, dispatched on the scrim as Radix
    // dispatches its own, so `target` and `detail` read the same.
    const view = scrim.ownerDocument.defaultView ?? window;
    const outside: PressOutside = new view.CustomEvent(
      "dismissableLayer.pointerDownOutside",
      { cancelable: true, detail: { originalEvent: press } },
    );
    const handle = (event: Event) => {
      const asked = event as PressOutside;
      onPointerDownOutside?.(asked);
      // Radix's modal content leaves a right click alone, and a
      // control-click, which opens the context menu on macOS.
      if (press.button === 2 || (press.button === 0 && press.ctrlKey))
        asked.preventDefault();
      onInteractOutside?.(asked);
    };
    scrim.addEventListener(outside.type, handle, { once: true });
    scrim.dispatchEvent(outside);
    if (!outside.defaultPrevented) state.setOpen(false);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a pointer's way out of the dialog; Escape is the keyboard's, and Radix's scrim carries no role either
    <div
      {...props}
      data-state={state.open ? "open" : "closed"}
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
        else close(event.nativeEvent, event.currentTarget);
      }}
      onClick={(event) => {
        const press = pressed.current;
        pressed.current = null;
        if (press !== null) close(press, event.currentTarget);
      }}
    />
  );
}

/**
 * For the content of one that is not modal, which has no scrim: closes it on a press outside it in
 * another window, `owner`. Returned are its handlers, around the caller's own.
 */
export function useOutside(
  owner: Document | null,
  state: DialogState | null,
  content: React.RefObject<HTMLElement | null>,
  own: Pick<
    Content,
    "onPointerDownCapture" | "onPointerDownOutside" | "onInteractOutside"
  >,
): typeof own {
  const none = useRef<HTMLElement | null>(null);
  const pressedInside = usePressOutside({
    owner: state?.modal === false ? owner : null,
    open: state?.open ?? false,
    content,
    trigger: state?.trigger ?? none,
    onPointerDownOutside: own.onPointerDownOutside,
    onInteractOutside: own.onInteractOutside,
    close: () => state?.setOpen(false),
  });
  return {
    ...own,
    onPointerDownCapture: (event) => {
      own.onPointerDownCapture?.(event);
      pressedInside();
    },
  };
}

/**
 * The content's handlers for the focus, around the caller's own: where it goes as the dialog opens and
 * closes, and, with `owner` another window's document, what Radix does with it in this one alone.
 */
export function focusHandlers(
  owner: Document | null,
  own: Pick<Content, "onKeyDown" | "onOpenAutoFocus" | "onCloseAutoFocus">,
): Required<typeof own> {
  return {
    onKeyDown: (event) => {
      own.onKeyDown?.(event);
      if (owner !== null) loopTab(event);
    },
    onOpenAutoFocus: (event) => {
      // Before the caller's handler, which may move the focus inside to
      // pick the first one: the opener is read from where the focus is.
      rememberOpener(event);
      own.onOpenAutoFocus?.(event);
      if (owner === null) return;
      holdFocus(event);
      // Radix finds no candidate there to take the focus, by asking this
      // document whether one did, and leaves it on the dialog itself.
      if (event.defaultPrevented) return;
      event.preventDefault();
      focusFirst(event.currentTarget as HTMLElement);
    },
    onCloseAutoFocus: (event) => {
      releaseFocus(event);
      own.onCloseAutoFocus?.(event);
      returnToOpener(event);
    },
  };
}
