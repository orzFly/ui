"use client";

import "#base/sonner.css";
import "#look/sonner.css";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { DismissableLayer } from "radix-ui/internal";
import { useEffect, useState } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { mayBeTyping } from "../lib/keyboard.ts";
import { isElement, isNode } from "../lib/other-window.ts";
import { keepToastsClear } from "../lib/toast-clearance.ts";
import { addToastRegion } from "../lib/toast-region.ts";
import { partClass, slotOf } from "../names/index.ts";
import { useTheme } from "../theme/index.ts";

/** sonner's own gaps from the edge, 24px and 16px under 600px wide, plus the safe area. */
function safeOffset(gap: string) {
  return {
    top: `calc(${gap} + env(safe-area-inset-top))`,
    right: `calc(${gap} + env(safe-area-inset-right))`,
    bottom: `calc(${gap} + env(safe-area-inset-bottom))`,
    left: `calc(${gap} + env(safe-area-inset-left))`,
  };
}

const offset = safeOffset("24px");
const mobileOffset = safeOffset("16px");

/**
 * What a toast draws over sonner's own stylesheet, which sonner inserts
 * outside any layer, so it beats every layer of a look and an app's
 * utilities alike, and which writes a toast's shadow and its edge itself, in
 * focus too: only an inline style draws over those. The overlay's shadow is
 * the line round a toast, as round every overlay, so its border is the
 * transparent one a contrast theme draws. Before it stand the four empty
 * layers Tailwind's shadow utilities stack before every shadow, so it
 * computes as each other overlay's; the look sets one of them while the toast
 * has the focus.
 */
const TOAST_STYLE: React.CSSProperties = {
  boxShadow:
    "0 0 #0000, 0 0 #0000, 0 0 #0000, var(--orz-sonner-ring, 0 0 #0000), var(--orz-shadow-overlay)",
  borderColor: "transparent",
};

/**
 * Hands the focus back to where it came from when the toasts let go of it
 * without moving it anywhere: on Escape, or when the toast holding it leaves,
 * as its action makes it. sonner returns it when it moves on to another
 * element, and only then.
 */
function useFocusReturn(region: HTMLElement | null) {
  useEffect(() => {
    if (region === null) return;
    const owner = region.ownerDocument;
    let origin: HTMLElement | null = null;
    const back = () => {
      const target = origin;
      origin = null;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
    const onFocusIn = (event: FocusEvent) => {
      const from = event.relatedTarget;
      if (isElement(from) && !region.contains(from)) origin = from;
    };
    const onFocusOut = (event: FocusEvent) => {
      // A focusout to nothing is the window losing the focus, or the
      // focused toast leaving; either way the return is still owed.
      const to = event.relatedTarget;
      if (isNode(to) && !region.contains(to)) origin = null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !region.contains(owner.activeElement))
        return;
      // Ahead of any overlay's own Escape, which listens in the document's
      // capture phase: a cancelled one closes nothing. The focus moves once
      // the key is done, after sonner has collapsed the stack, which it does
      // only while the focus is still in it.
      event.preventDefault();
      setTimeout(back, 0);
    };
    const observer = new MutationObserver(() => {
      const active = owner.activeElement;
      if (origin !== null && (active === null || active === owner.body)) back();
    });
    const view = owner.defaultView ?? window;
    region.addEventListener("focusin", onFocusIn);
    region.addEventListener("focusout", onFocusOut);
    view.addEventListener("keydown", onKeyDown, true);
    observer.observe(region, { childList: true, subtree: true });
    return () => {
      region.removeEventListener("focusin", onFocusIn);
      region.removeEventListener("focusout", onFocusOut);
      view.removeEventListener("keydown", onKeyDown, true);
      observer.disconnect();
    };
  }, [region]);
}

/** What takes the focus for itself as it is pressed: a field of an app's own toast, a label of one, a player. */
const TAKES_FOCUS =
  "input, select, textarea, label, iframe, audio, video, embed, object";

/**
 * Leaves the focus in the field that is typed in while a finger presses what is in the toasts, so that the
 * phone's keyboard stays (UI-796). A press took it to the toast, as WebKit looks for the first element round
 * a button that takes the focus and Chrome gives it to the button, and the keyboard went. Given back once
 * the toast had gone, it brought no keyboard on an iPhone, which has one come up for a finger only.
 *
 * A finger's press comes as a `mousedown` once it is lifted, and the click after it, and a pull on the toast
 * goes by the pointer: neither minds that the first is prevented. A mouse's press is as it was.
 */
function useTypingGoesOn(region: HTMLElement | null) {
  useEffect(() => {
    if (region === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    let isFinger = false;
    region.addEventListener(
      "pointerdown",
      ({ pointerType }) => {
        isFinger = pointerType === "touch" || pointerType === "pen";
      },
      { capture: true, passive: true, signal },
    );
    region.addEventListener(
      "mousedown",
      (event) => {
        const { ownerDocument: doc } = region;
        if (!isFinger || !mayBeTyping(doc)) return;
        if (region.contains(doc.activeElement)) return;
        const [target] = event.composedPath();
        const isOwn =
          isElement(target) &&
          (target.closest(TAKES_FOCUS) !== null ||
            (target as HTMLElement).isContentEditable);
        if (!isOwn) event.preventDefault();
      },
      { capture: true, signal },
    );
    return () => controller.abort();
  }, [region]);
}

/**
 * Over an open overlay as anywhere else: a toast takes the pointer and its
 * action runs, a press on it closes no menu or dialog, and the hotkey
 * (Alt+T) takes the focus to the toasts and back past the overlay's trap.
 * They stand clear of the rows of a menu or a list and of a dialog's or a
 * sheet's buttons, moving up while one is open under them.
 *
 * A finger on one leaves the focus in the field that is typed in, and the
 * keyboard up. Over that keyboard they stand clear of the line that is typed on
 * too. Where it leaves less than 200px of the window, as on its side, a toast is
 * one line, its title and its buttons; its description is still read out. One
 * an app draws itself (`toast.custom`) is marked `data-one-line` for as long,
 * for the app to lay out as one.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { colorScheme } = useTheme();
  const [region, setRegion] = useState<HTMLElement | null>(null);
  useEffect(
    () => (region === null ? undefined : addToastRegion(region)),
    [region],
  );
  useEffect(
    () => (region === null ? undefined : keepToastsClear(region)),
    [region],
  );
  useFocusReturn(region);
  useTypingGoesOn(region);

  return (
    // A branch of every Radix layer: a press or the focus in it is not
    // outside one.
    <DismissableLayer.Branch asChild ref={setRegion}>
      <Sonner
        theme={colorScheme}
        offset={offset}
        mobileOffset={mobileOffset}
        icons={{
          success: (
            <CircleCheckIcon
              data-slot={slotOf("sonner-icon")}
              className={partClass("sonner-icon")}
            />
          ),
          info: (
            <InfoIcon
              data-slot={slotOf("sonner-icon")}
              className={partClass("sonner-icon")}
            />
          ),
          warning: (
            <TriangleAlertIcon
              data-slot={slotOf("sonner-icon")}
              className={partClass("sonner-icon")}
            />
          ),
          error: (
            <OctagonXIcon
              data-slot={slotOf("sonner-icon")}
              className={partClass("sonner-icon")}
            />
          ),
          loading: (
            <Loader2Icon
              data-slot={slotOf("sonner-loading-icon")}
              className={partClass("sonner-loading-icon")}
            />
          ),
        }}
        style={
          {
            "--normal-bg": "var(--orz-popover)",
            "--normal-text": "var(--orz-popover-foreground)",
            "--normal-border": "var(--orz-border)",
            "--border-radius": "var(--orz-radius-overlay)",
            // A modal overlay turns the pointer off on <body>, which the
            // toasts would inherit: drawn over its scrim, they let a press
            // through to it, and the press closes the overlay.
            pointerEvents: "auto",
          } as React.CSSProperties
        }
        toastOptions={{
          style: TOAST_STYLE,
          classNames: {
            toast: partClass("sonner-toast"),
            actionButton: partClass("sonner-toast-action"),
          },
        }}
        {...props}
      />
    </DismissableLayer.Branch>
  );
};

export { Toaster };
