import { Toggle as TogglePrimitive } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * One of a set of filters or tags, each on or off on its own, that acts the moment it is pressed:
 * a notebook's tags narrowing its notes. `pressed` with `onPressedChange` controls it,
 * `defaultPressed` leaves it to itself. Put a run of them in a `fieldset` named with
 * `aria-label`.
 */
function Toggle({
  className,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      // A key at rest, as a button is; while on, held down as a held button
      // is, its edge darkened, and grey: the primary's tint would read as
      // the view's primary action. On touch a chip keeps the rest of the
      // touch spacing above and below it, so the lines of a set that wraps
      // stand that far apart, and is at least that wide, so a short tag
      // beside another shares no tap.
      className={cn(
        "relative inline-flex h-control-xs items-center justify-center gap-1 rounded-chip border border-key-edge bg-key px-2 text-ui-sm shadow-raised outline-none transition-colors hover:bg-key-hover active:bg-key-held active:shadow-pressed focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 aria-pressed:border-key-held-edge aria-pressed:bg-key-held aria-pressed:text-foreground aria-pressed:shadow-pressed touch:hit-area touch:my-hit-xs touch:min-w-touch [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
        className,
      )}
      {...props}
    />
  );
}

export { Toggle };
