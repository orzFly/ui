import "#base/masthead.css";
import "#look/masthead.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

/**
 * The bar across the top of a window, in the shell's colour, the sidebar's: the app's or the site's
 * name, its sections, search, the account. One per window, in the page's root, usually its first
 * child; its place and its height are the caller's (`sticky top-0 z-40 h-14 print:static`, or
 * padding: sticky on paper, it is printed over the page where the window was scrolled to). It runs
 * the window's width and the page meets its foot with no edge. What it holds is drawn as it is on the page. With
 * `asChild` it is the caller's element.
 */
function Masthead({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot={slotOf("masthead")}
      className={clsx(partClass("masthead"), className)}
      {...props}
    />
  );
}

export { Masthead };
