import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * The bar across the top of a site or app that its pages scroll under (a
 * logo, the sections, search), ruled off along its foot. Its place and its
 * height are the caller's (`sticky top-0 z-40 h-14`, or padding), and
 * whatever sticks below it is offset by that height. The deep bar across the
 * top of a whole window is a `Masthead`. With `asChild` it is the caller's
 * element.
 */
function Banner({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="banner"
      className={cn(
        "bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 border-b",
        className,
      )}
      {...props}
    />
  );
}

export { Banner };
