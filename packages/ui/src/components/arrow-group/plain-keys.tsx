import { Slot } from "radix-ui";
import type * as React from "react";
import { isShortcut } from "../../lib/keyboard.ts";

const ALWAYS = new Set(["Enter", " ", "Tab"]);

/**
 * The element of a part Radix moves by the arrow keys, given as the one child of Radix's own (`asChild`).
 * A key pressed with Alt, Ctrl or ⌘ held is the browser's or the app's (`isShortcut`), and a slider, a
 * menu and a list of Radix's take an arrow, Home and End whatever is held.
 *
 * Radix's handler is kept from the event, as `KeyedFocusTrigger` keeps it: prevented, the key would go
 * back no page, and stopped, an app that listens for it would not hear it.
 *
 * `ALWAYS` go to Radix whatever is held: the browser has Enter and Space press a button of its own so,
 * and Safari walks the page by ⌥ and Tab, which an open menu keeps in as it does Tab.
 */
export function PlainKeys({
  as,
  asChild,
  takes,
  onAnyKeyDown,
  onKeyDown,
  ...props
}: React.ComponentProps<typeof Slot.Root> & {
  /** What it is without `asChild`: the element Radix's part draws. */
  as: "button" | "div" | "span";
  asChild?: boolean;
  /** Whether a key is the part's all the same. */
  takes?: (event: React.KeyboardEvent) => boolean;
  /** The caller's own `onKeyDown`, for every key. */
  onAnyKeyDown: React.KeyboardEventHandler<never> | undefined;
  /** Radix's, handed down by its part, never given here. */
  onKeyDown?: React.KeyboardEventHandler<HTMLElement>;
}) {
  const Element = (asChild ? Slot.Root : as) as typeof Slot.Root;
  return (
    <Element
      {...props}
      onKeyDown={(event) => {
        onAnyKeyDown?.(event as React.KeyboardEvent<never>);
        if (!isShortcut(event) || ALWAYS.has(event.key) || takes?.(event))
          onKeyDown?.(event);
      }}
    />
  );
}
