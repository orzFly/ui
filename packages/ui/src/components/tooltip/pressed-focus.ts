import type * as React from "react";
import { isElement } from "../../lib/other-window.ts";
import { useComposedRef } from "../overflow/util.ts";

// Per document, whether the reader's last act there was a press rather than a key.
const pressedLast = new WeakMap<Document, boolean>();

const MODIFIERS = ["Shift", "Control", "Alt", "Meta"];

/**
 * A key typed into a field says nothing about how the reader gets around: on a phone it comes
 * from the on-screen keyboard, whose Enter sends a dialog's form and closes it.
 */
function typed(event: KeyboardEvent): boolean {
  const { target, key } = event;
  return (
    isElement(target) &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA"].includes(target.tagName)) &&
    !/^(Tab|Escape|Arrow)/.test(key)
  );
}

function watch(owner: Document): void {
  if (pressedLast.has(owner)) return;
  pressedLast.set(owner, false);
  const options = { capture: true, passive: true };
  owner.addEventListener(
    "pointerdown",
    () => pressedLast.set(owner, true),
    options,
  );
  owner.addEventListener(
    "keydown",
    (event) => {
      if (MODIFIERS.includes(event.key) || typed(event)) return;
      pressedLast.set(owner, false);
    },
    options,
  );
}

// An app may mount its first trigger in an overlay a press opened, so this window's presses are
// heard from the first import on. Another window's are from its first trigger on.
if (typeof document !== "undefined") watch(document);

const watchFrom = (trigger: HTMLElement | null) => {
  if (trigger !== null) watch(trigger.ownerDocument);
};

/**
 * The `ref` and `onFocus` of a trigger whose overlay Radix opens on any focus, which keep it shut
 * for one a press brought: a menu picked from by a finger or a mouse hands its button the focus
 * back, and what that opened stayed, with nothing on the button to close it by leaving (UI-606).
 *
 * `:focus-visible` cannot say it. A menu's trigger keeps a mouse's press from taking the focus, so
 * the script that moves it from there is, to the browser, moving it for a keyboard.
 */
export function useNoOpenOnPressedFocus<T extends HTMLElement>(
  ref: React.Ref<T> | undefined,
  onFocus: React.FocusEventHandler<T> | undefined,
): { ref: React.RefCallback<T>; onFocus: React.FocusEventHandler<T> } {
  return {
    ref: useComposedRef<T>(ref, watchFrom),
    onFocus: (event) => {
      onFocus?.(event);
      // Radix opens nothing for an event its caller prevented; a focus has no default to lose.
      if (pressedLast.get(event.currentTarget.ownerDocument) === true)
        event.preventDefault();
    },
  };
}
