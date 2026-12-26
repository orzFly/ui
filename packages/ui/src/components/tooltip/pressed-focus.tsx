import { Slot } from "radix-ui";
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
 * The element of a trigger whose overlay Radix opens on any focus, given as the one child of Radix's
 * own (`asChild`), which keeps the overlay shut for a focus a press brought: a menu picked from by a
 * finger or a mouse hands its button the focus back, and what that opened stayed, with nothing on
 * the button to close it by leaving (UI-606).
 *
 * Radix's handler is kept from the event, never the event from Radix by a `preventDefault`: the
 * parts around the trigger, and the trigger's own when it is one of a set, read that as theirs to
 * skip too. A group then never heard the focus its press brought, and took the next one, Tab's, for
 * it, leaving the focus on itself.
 *
 * `:focus-visible` cannot say what brought it. A menu's trigger keeps a mouse's press from taking
 * the focus, so the script that moves it from there is, to the browser, moving it for a keyboard.
 */
export function KeyedFocusTrigger({
  as,
  asChild,
  ref,
  onAnyFocus,
  onFocus,
  ...props
}: Omit<React.ComponentProps<typeof Slot.Root>, "onFocus"> & {
  /** What it is without `asChild`: the element Radix's trigger draws. */
  as: "a" | "button";
  asChild: boolean | undefined;
  /** The caller's own `onFocus`, for every focus. */
  onAnyFocus: React.FocusEventHandler<never> | undefined;
  /** Radix's, which opens the overlay: handed down by its trigger, never given here. */
  onFocus?: React.FocusEventHandler<HTMLElement>;
}) {
  const Element = (asChild ? Slot.Root : as) as typeof Slot.Root;
  return (
    <Element
      {...props}
      ref={useComposedRef(ref, watchFrom)}
      onFocus={(event) => {
        onAnyFocus?.(event as React.FocusEvent<never>);
        if (pressedLast.get(event.currentTarget.ownerDocument) !== true)
          onFocus?.(event);
      }}
    />
  );
}
