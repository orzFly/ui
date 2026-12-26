import "#base/text-link.css";
import "#look/text-link.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

/**
 * A link inside a sentence, in the primary's ink over a faint line, which gives way to a key round the
 * words under the pointer. `asChild` renders a router's link.
 * A link that stands on its own line with a description is a `LinkCard`; one that acts rather than
 * goes somewhere is a `Button`.
 */
function TextLink({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"a"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot={slotOf("text-link")}
      className={clsx(partClass("text-link"), className)}
      {...props}
    />
  );
}

export { TextLink };
