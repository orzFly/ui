import "#base/toggle.css";
import "#look/toggle.css";
import { clsx } from "clsx";
import { Toggle as TogglePrimitive } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

/**
 * One of a set of filters or tags, each on or off on its own, that acts the moment it is pressed:
 * a notebook's tags narrowing its notes. `pressed` with `onPressedChange` controls it,
 * `defaultPressed` leaves it to itself. Put a run of them in a `fieldset` named with
 * `aria-label`. Its look is in `css/toggle.css`.
 */
function Toggle({
  className,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root>) {
  return (
    <TogglePrimitive.Root
      data-slot={slotOf("toggle")}
      className={clsx(partClass("toggle"), className)}
      {...props}
    />
  );
}

export { Toggle };
