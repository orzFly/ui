import "#base/banner.css";
import "#look/banner.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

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
      data-slot={slotOf("banner")}
      className={clsx(partClass("banner"), className)}
      {...props}
    />
  );
}

export { Banner };
