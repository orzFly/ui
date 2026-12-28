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
import {
  isLeftUnkept,
  type OpenLayer,
  useOpenLayer,
} from "../menu-sheet/open-layers.ts";
import { tellOutside, usePressOutside } from "../menu-sheet/press-outside.ts";

/**
 * What a dialog and a sheet do alike, in this window and, in place of Radix, in another window's
 * document (`other-window.ts`). They share it: a sheet that had only the first half of it closed on
 * no press of its scrim there, and let the focus and the scrolling go (UI-640).
 */

type Content = React.ComponentProps<typeof Dialog.Content>;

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

/** Lists the dialog among the layers that are open; see `useOpenLayer`. */
export function useDialogLayer(
  owner: Document | null,
  state: DialogState | null,
  content: React.RefObject<HTMLElement | null>,
  onEscapeKeyDown: Content["onEscapeKeyDown"],
) {
  return useOpenLayer({
    owner,
    open: state?.open ?? false,
    modal: state?.modal ?? false,
    surface: () => content.current,
    onEscapeKeyDown,
    close: () => state?.setOpen(false),
  });
}

/**
 * A modal dialog's handlers for a press outside it, around the caller's: Radix's leaves a right click
 * alone, and a control-click, which opens the context menu on macOS.
 */
const ofModal = ({
  onPointerDownOutside,
  onInteractOutside,
}: Pick<Content, "onPointerDownOutside" | "onInteractOutside">): Pick<
  Content,
  "onPointerDownOutside" | "onInteractOutside"
> => ({
  onPointerDownOutside: (event) => {
    onPointerDownOutside?.(event);
    const { button, ctrlKey } = event.detail.originalEvent;
    if (button === 2 || (button === 0 && ctrlKey)) event.preventDefault();
  },
  onInteractOutside,
});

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

  const close = (press: PointerEvent) => {
    const own = ofModal({ onPointerDownOutside, onInteractOutside });
    if (tellOutside(press, own)) state.setOpen(false);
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
        else close(event.nativeEvent);
      }}
      onClick={() => {
        const press = pressed.current;
        pressed.current = null;
        if (press !== null) close(press);
      }}
    />
  );
}

/**
 * For the content: closes it on a press outside it that Radix takes no notice of, except where the
 * scrim above does. Returned are its handlers, around the caller's own.
 */
export function useOutside(
  layer: OpenLayer,
  state: DialogState | null,
  own: Pick<
    Content,
    "onPointerDownCapture" | "onPointerDownOutside" | "onInteractOutside"
  >,
): typeof own {
  const modal = state?.modal ?? false;
  const pressedInside = usePressOutside({
    layer,
    open: state?.open === true && !(modal && layer.owner !== null),
    trigger: state?.trigger,
    ...(modal ? ofModal(own) : own),
    close: () => state?.setOpen(false),
  });
  return {
    ...own,
    onPointerDownCapture: (event) => {
      own.onPointerDownCapture?.(event);
      pressedInside(event);
    },
  };
}

/**
 * The content's handlers for the focus, around the caller's own: where it goes as the dialog opens and
 * closes, and what Radix does with it in this window alone, and there only until a layer opens in another.
 */
export function focusHandlers(
  layer: OpenLayer,
  own: Pick<Content, "onKeyDown" | "onOpenAutoFocus" | "onCloseAutoFocus">,
): Required<typeof own> {
  const { owner } = layer;
  return {
    onKeyDown: (event) => {
      own.onKeyDown?.(event);
      if (owner !== null || isLeftUnkept(layer)) loopTab(event);
    },
    onOpenAutoFocus: (event) => {
      // Before the caller's handler, which may move the focus inside to
      // pick the first one: the opener is read from where the focus is.
      rememberOpener(event);
      own.onOpenAutoFocus?.(event);
      holdFocus(event, () => isLeftUnkept(layer));
      if (owner === null) return;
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
