import { Slot } from "radix-ui";
import * as React from "react";
import type { Direction } from "../../lib/direction.ts";
import { isElement } from "../../lib/other-window.ts";
import { steady } from "../../lib/steady-rect.ts";
import {
  arrowGroup,
  arrowsElsewhere,
  enterElsewhere,
} from "../arrow-group/elsewhere.ts";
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
      // Of a tooltip and a hover card, both placed against it.
      ref={useComposedRef(ref, watchFrom, steady)}
      onFocus={(event) => {
        onAnyFocus?.(event as React.FocusEvent<never>);
        if (pressedLast.get(event.currentTarget.ownerDocument) !== true)
          onFocus?.(event);
      }}
    />
  );
}

/**
 * The element of a group the arrow keys walk, given as the one child of Radix's own (`asChild`): the
 * group is a tab stop, and hands the focus a key brings it on to one of its items.
 *
 * A press in it may bring the group the focus as well, in Safari, whose buttons take none from a
 * mouse, and that one stays. Radix tells the two apart by a note it takes as the press comes up and
 * drops at the next focus. A press on the item that has the focus already brings none, though, and a
 * tab takes its own before the group has heard the press: the note stood until Tab came back, and left
 * the focus on the group, where the arrows do nothing (UI-609). Here it lasts no longer than the press.
 *
 * In another window it also moves the focus itself (`arrow-group/elsewhere.ts`).
 */
export function PressedGroup({
  asChild,
  ref,
  loop,
  picks,
  dir,
  onKeyDownCapture,
  onAnyMouseDown,
  onMouseDown: _note,
  onAnyFocus,
  onFocus,
  ...props
}: Omit<React.ComponentProps<typeof Slot.Root>, "dir"> & {
  asChild: boolean | undefined;
  /** The caller's own `onMouseDown`: Radix's, which takes the note, is left out. */
  onAnyMouseDown: React.MouseEventHandler<never> | undefined;
  /** The caller's own `onFocus`, for every focus. */
  onAnyFocus: React.FocusEventHandler<never> | undefined;
  /** Whether the arrows go round from its last item to its first, as Radix is told. */
  loop?: boolean;
  /** Whether an arrow chooses the item it goes to, as it does a radio. */
  picks?: boolean;
  /**
   * The direction the app gave the group (`useGivenDirection`), and so Radix. It is written on the
   * group in place of the one Radix hands down, which with none given is a guess, not the page's.
   */
  dir: Direction | undefined;
}) {
  const pressing = React.useRef(false);
  const Element = (asChild ? Slot.Root : "div") as typeof Slot.Root;
  return (
    <Element
      {...props}
      dir={dir}
      ref={useComposedRef(ref, arrowGroup)}
      onKeyDownCapture={(event) => {
        onKeyDownCapture?.(event);
        arrowsElsewhere(event, { loop, picks, told: dir });
      }}
      onMouseDown={(event) => {
        onAnyMouseDown?.(event as React.MouseEvent<never>);
        pressing.current = true;
        // The focus a press brings comes within its own task.
        setTimeout(() => {
          pressing.current = false;
        }, 0);
      }}
      onFocus={(event) => {
        onAnyFocus?.(event as React.FocusEvent<never>);
        const pressed = pressing.current;
        pressing.current = false;
        const onGroup = event.target === event.currentTarget;
        if (onGroup && (pressed || enterElsewhere(event.currentTarget))) return;
        onFocus?.(event);
      }}
    />
  );
}
