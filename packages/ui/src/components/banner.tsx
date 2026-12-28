import "#base/banner.css";
import "#look/banner.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

/**
 * The bar across the top of a site or app that its pages scroll under (a
 * logo, the sections, search), in the shell's colour. Its place and its
 * height are the caller's (`sticky top-0 z-40 h-14 print:static`, or
 * padding: sticky on paper, it is printed over the page where the window was
 * scrolled to), and whatever sticks below it is offset by that height. The bar across the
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
