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
      // the view's primary action.
      // Under raymond a toolbar button that latches on its own, as
      // WordPad's bold and italic: flat until the pointer raises it by a
      // pixel, and while on sunk by a pixel over the face dithered with its
      // highlight, as SegmentedControl's pressed mode is; all in the window
      // text, square. On touch a chip keeps the rest of the touch spacing
      // above and below it, so the lines of a set that wraps stand that far
      // apart, and is at least that wide, so a short tag beside another
      // shares no tap.
      className={cn(
        "relative inline-flex h-control-xs items-center justify-center gap-1 rounded-chip border border-key-edge bg-key px-2 text-ui-sm shadow-raised outline-none transition-colors hover:bg-key-hover focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 aria-pressed:border-key-held-edge aria-pressed:bg-key-held aria-pressed:text-foreground aria-pressed:shadow-pressed touch:hit-area touch:my-hit-xs touch:min-w-touch [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
        "raymond:rounded-none raymond:border-transparent raymond:bg-transparent raymond:shadow-none raymond:text-foreground raymond:transition-none raymond:[--focus-offset:-3px] raymond:hover:bg-transparent raymond:not-aria-pressed:hover:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_-1px_var(--3d-shadow)] raymond:aria-pressed:border-transparent raymond:aria-pressed:bg-(--3d-highlight) raymond:aria-pressed:bg-[conic-gradient(var(--3d-face)_25%,transparent_0_50%,var(--3d-face)_0_75%,transparent_0)] raymond:aria-pressed:bg-size-[2px_2px] raymond:aria-pressed:text-foreground raymond:aria-pressed:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:disabled:opacity-100 raymond:disabled:text-(--3d-shadow) raymond:disabled:[text-shadow:1px_1px_var(--3d-highlight)]",
        className,
      )}
      {...props}
    />
  );
}

export { Toggle };
