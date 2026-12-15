import { Switch as SwitchPrimitive } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * Turns a setting on or off, taking effect the moment it flips.
 */
function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        // Off, a field, as an input and a box to tick are, the knob a key
        // standing in it; on, the primary itself, edge and all, as a box
        // ticked is.
        "peer relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-control border border-input transition-all outline-none focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50 shadow-sunken data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=unchecked]:bg-field touch:hit-area",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        // Inset 2px (border and gap) inside the track, so its corner is the
        // track's less 2px and the two curves stay concentric.
        className="pointer-events-none block size-4 rounded-[max(0px,calc(var(--radius-control)-2px))] border border-key-edge bg-key shadow-raised [filter:drop-shadow(var(--shadow-lift))] ring-0 transition-transform data-[state=checked]:translate-x-[calc(100%+1px)] data-[state=unchecked]:translate-x-px"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
