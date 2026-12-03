"use client";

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
import { isElement, isNode } from "../lib/other-window.ts";
import { addToastRegion } from "../lib/toast-region.ts";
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

/**
 * Over an open overlay as anywhere else: a toast takes the pointer and its
 * action runs, a press on it closes no menu or dialog, and the hotkey
 * (Alt+T) takes the focus to the toasts and back past the overlay's trap.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { colorScheme } = useTheme();
  const [region, setRegion] = useState<HTMLElement | null>(null);
  useEffect(
    () => (region === null ? undefined : addToastRegion(region)),
    [region],
  );
  useFocusReturn(region);

  return (
    // A branch of every Radix layer: a press or the focus in it is not
    // outside one.
    <DismissableLayer.Branch asChild ref={setRegion}>
      <Sonner
        theme={colorScheme}
        className="toaster group"
        offset={offset}
        mobileOffset={mobileOffset}
        icons={{
          success: <CircleCheckIcon className="size-4" />,
          info: <InfoIcon className="size-4" />,
          warning: <TriangleAlertIcon className="size-4" />,
          error: <OctagonXIcon className="size-4" />,
          loading: <Loader2Icon className="size-4 animate-spin" />,
        }}
        style={
          {
            "--normal-bg": "var(--popover)",
            "--normal-text": "var(--popover-foreground)",
            "--normal-border": "var(--border)",
            "--border-radius": "var(--radius-overlay)",
            // A modal overlay turns the pointer off on <body>, which the
            // toasts would inherit: drawn over its scrim, they let a press
            // through to it, and the press closes the overlay.
            pointerEvents: "auto",
          } as React.CSSProperties
        }
        toastOptions={{
          // Under raymond a toast is the period's info balloon, info yellow in
          // a black frame, and its action a push button with the default
          // button's frame. On touch the action keeps sonner's 24px and takes
          // the touch spacing as its hit area, as a Button does. Its colour is
          // the ground it hands down, as a popover's is.
          classNames: {
            toast:
              "cn-toast rounded-overlay! border! border-border! shadow-overlay! [--background:var(--popover)] raymond:[--background:var(--info)] raymond:font-(family-name:--font-ui)! raymond:gap-2! raymond:text-ui! raymond:rounded-none! raymond:border! raymond:border-(--info-foreground)! raymond:bg-(--info)! raymond:px-2! raymond:py-1.5! raymond:text-(--info-foreground)! raymond:shadow-none!",
            actionButton:
              "touch:relative touch:hit-area raymond:rounded-none! raymond:bg-(--3d-face)! raymond:text-foreground! raymond:shadow-[inset_0_0_0_1px_var(--foreground),inset_-2px_-2px_var(--3d-dark-shadow),inset_2px_2px_var(--3d-highlight),inset_-3px_-3px_var(--3d-shadow),inset_3px_3px_var(--3d-light)]! raymond:active:shadow-pressed!",
          },
        }}
        {...props}
      />
    </DismissableLayer.Branch>
  );
};

export { Toaster };
