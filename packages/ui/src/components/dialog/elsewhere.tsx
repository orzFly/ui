import type { Dialog } from "radix-ui";
import type * as React from "react";
import { useEffect, useMemo, useRef } from "react";
import { lockScroll } from "../../lib/other-window.ts";
import { type OpenLayer, useOpenLayer } from "../menu-sheet/open-layers.ts";
import { tellOutside, usePressOutside } from "../menu-sheet/press-outside.ts";
import { pressOnScrim } from "./hand-back.ts";

/**
 * What a dialog and a sheet do alike, in this window and, in place of Radix, in another window's
 * document (`other-window.ts`). They share it: a sheet that had only the first half of it closed on
 * no press of its scrim there, and let the focus and the scrolling go (UI-640).
 */

export type Content = React.ComponentProps<typeof Dialog.Content>;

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
      onMouseDown={(event) => pressOnScrim(event, state, content)}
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
    | "onPointerDownCapture"
    | "onPointerDownOutside"
    | "onFocusOutside"
    | "onInteractOutside"
  >,
): typeof own {
  const modal = state?.modal ?? false;
  /** The focus is handed back while the dialog goes, which is no one's leaving it. */
  const isHandBack = (event: { detail: { originalEvent: Event } }) =>
    state?.open !== true && event.detail.originalEvent.type === "focusin";
  const pressedInside = usePressOutside({
    layer,
    open: state?.open === true && !(modal && layer.owner !== null),
    trigger: state?.trigger,
    ...(modal ? ofModal(own) : own),
    close: () => state?.setOpen(false),
  });
  return {
    ...own,
    onFocusOutside: (event) => {
      if (isHandBack(event)) event.preventDefault();
      else own.onFocusOutside?.(event);
    },
    onInteractOutside: (event) => {
      if (!isHandBack(event)) own.onInteractOutside?.(event);
    },
    onPointerDownCapture: (event) => {
      own.onPointerDownCapture?.(event);
      pressedInside(event);
    },
  };
}
