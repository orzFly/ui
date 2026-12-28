import type * as React from "react";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  focusWanted,
  isStaying,
  onceKeysAreUp,
  rememberOpener,
  returnFocusFrom,
  returnToOpener,
} from "../../lib/focus-return.ts";
import {
  focusFirst,
  holdFocus,
  loopTab,
  releaseFocus,
} from "../../lib/other-window.ts";
import { isLeftUnkept, type OpenLayer } from "../menu-sheet/open-layers.ts";
import type { Content, DialogState } from "./elsewhere.tsx";

/** What was done with the focus as the dialog began to close, until it has left the page. */
interface HandedBack {
  /** The caller's handler sent it where it is, and nothing here is to move it. */
  byCaller: boolean;
  /** Keeps the page from a screen reader again, for a dialog that opens again before it has gone. */
  hide: () => void;
}

/**
 * Lets a screen reader at `el` again. Radix hides the page around an open dialog from one, and shows
 * it only once the dialog has left. A focus that came back before that was one Firefox told it of no
 * sooner. Returned is what hides `el` again, as far as something still wants it so.
 */
function show(el: Element | null): () => void {
  const hidden: Element[] = [];
  for (let at = el; at !== null; at = at.parentElement) {
    if (!at.hasAttribute("data-aria-hidden")) continue;
    if (at.getAttribute("aria-hidden") !== "true") continue;
    at.removeAttribute("aria-hidden");
    hidden.push(at);
  }
  return () => {
    for (const each of hidden)
      if (each.hasAttribute("data-aria-hidden"))
        each.setAttribute("aria-hidden", "true");
  };
}

/**
 * Whether something outside `surface` has the focus, and is to keep it: what the reader pressed, or
 * another overlay, unless that is closing with this one.
 */
function isElsewhere(surface: HTMLElement): boolean {
  const { activeElement, body } = surface.ownerDocument;
  return (
    activeElement !== null &&
    activeElement !== body &&
    !surface.contains(activeElement) &&
    isStaying(activeElement)
  );
}

/** Calls `handler` with an event as Radix's autofocus events are, whose `currentTarget` is `surface`. */
function tell(
  surface: HTMLElement,
  type: string,
  handler: (event: Event) => void,
): Event {
  const event = new CustomEvent(type, { bubbles: false, cancelable: true });
  surface.addEventListener(type, handler, { once: true });
  surface.dispatchEvent(event);
  return event;
}

/**
 * The content's handlers for the focus, around the caller's own: where it goes as the dialog opens and
 * closes, and what Radix does with it in this window alone, and there only until a layer opens in another.
 *
 * Radix hands it back once the dialog has left the page. Until then it was on `<body>`, where the press
 * on the scrim had put it, or in a dialog that was going (UI-685). It is handed back as the dialog begins
 * to close here, and again as it leaves, should the focus have been lost in between: with a row that the
 * dialog deleted, say. The caller's `onCloseAutoFocus` is called once for both, at the first.
 */
export function useFocusHandlers(
  layer: OpenLayer,
  state: DialogState | null,
  content: React.RefObject<HTMLElement | null>,
  own: Pick<Content, "onKeyDown" | "onOpenAutoFocus" | "onCloseAutoFocus">,
): Required<typeof own> {
  const { owner } = layer;
  const open = state?.open ?? false;
  const handedBack = useRef<HandedBack | null>(null);

  const opening = (event: Event) => {
    // Before the caller's handler, which may move the focus inside to
    // pick the first one: the opener is read from where the focus is.
    rememberOpener(event);
    own.onOpenAutoFocus?.(event);
    holdFocus(event, () => isLeftUnkept(layer));
  };
  const closing = (event: Event) => {
    releaseFocus(event);
    own.onCloseAutoFocus?.(event);
  };
  /** As it begins to close, still on the page. */
  const handBack = (surface: HTMLElement) => {
    let hide = () => {};
    const before = (to: Element) => {
      const [one, other] = [hide, show(to)];
      hide = () => {
        one();
        other();
      };
    };
    // Ahead of a dialog around this one, in another window: a focus on what is still hidden is one
    // that left it, which it takes back.
    const over = new AbortController();
    surface.ownerDocument.addEventListener(
      "focusin",
      (event) => before(event.target as Element),
      { capture: true, signal: over.signal },
    );
    const event = tell(surface, "dialog.closeAutoFocus", closing);
    over.abort();
    const byCaller = event.defaultPrevented;
    if (
      !byCaller &&
      !isElsewhere(surface) &&
      !returnFocusFrom(surface, { keep: true, before })
    ) {
      const trigger = state?.trigger.current;
      if (trigger && isStaying(trigger)) {
        before(trigger);
        trigger.focus({ preventScroll: true });
      }
    }
    handedBack.current = { byCaller, hide };
  };
  /** Opened again before it had gone: Radix, whose content never left, does nothing of it. */
  const takeBack = (surface: HTMLElement) => {
    handedBack.current?.hide();
    handedBack.current = null;
    const event = tell(surface, "dialog.openAutoFocus", opening);
    if (!event.defaultPrevented && !focusWanted(surface)) focusFirst(surface);
  };

  const latest = useRef({ handBack, takeBack });
  useLayoutEffect(() => {
    latest.current = { handBack, takeBack };
  });
  const was = useRef(false);
  // After Radix's own effects, inside this one's: its trap would pull the focus back in.
  useEffect(() => {
    const surface = content.current;
    const turned = was.current !== open;
    was.current = open;
    if (!turned || !surface?.isConnected) return;
    if (!open)
      return onceKeysAreUp(surface.ownerDocument, () => {
        if (surface.isConnected) latest.current.handBack(surface);
      });
    if (handedBack.current !== null) latest.current.takeBack(surface);
  }, [open, content]);

  return {
    onKeyDown: (event) => {
      own.onKeyDown?.(event);
      if (owner !== null || isLeftUnkept(layer)) loopTab(event);
    },
    onOpenAutoFocus: (event) => {
      handedBack.current = null;
      opening(event);
      if (event.defaultPrevented) return;
      const surface = event.currentTarget as HTMLElement;
      if (owner === null) {
        // Else Radix goes on to the first control.
        if (focusWanted(surface)) event.preventDefault();
        return;
      }
      // Radix finds no candidate there to take the focus, by asking this
      // document whether one did, and leaves it on the dialog itself.
      event.preventDefault();
      // Nor does it see a field that has it already.
      if (
        !surface.contains(surface.ownerDocument.activeElement) &&
        !focusWanted(surface)
      )
        focusFirst(surface);
    },
    // Radix's, once it has left the page.
    onCloseAutoFocus: (event) => {
      const surface = event.currentTarget as HTMLElement;
      const earlier = handedBack.current;
      handedBack.current = null;
      if (earlier === null) closing(event);
      else if (earlier.byCaller) event.preventDefault();
      if (isElsewhere(surface)) event.preventDefault();
      returnToOpener(event);
    },
  };
}

/**
 * For the scrim: a press on it leaves the focus in the dialog, on the dialog itself, rather than on
 * nothing (UI-685). A field in it is left all the same, and says so, as it did. On one that is closing
 * it leaves the focus where it was handed back to.
 */
export function pressOnScrim(
  event: React.MouseEvent,
  state: DialogState | null,
  content: React.RefObject<HTMLElement | null>,
): void {
  event.preventDefault();
  if (state?.open) content.current?.focus({ preventScroll: true });
}
