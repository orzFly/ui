import "#base/switch.css";
import "#look/switch.css";
import { clsx } from "clsx";
import { Switch as SwitchPrimitive } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

/**
 * Turns a setting on or off, taking effect the moment it flips.
 */
function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot={slotOf("switch")}
      // `peer`: a Label after it reads a disabled switch by it.
      className={clsx(partClass("switch"), "peer", className)}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot={slotOf("switch-thumb")}
        className={partClass("switch-thumb")}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
