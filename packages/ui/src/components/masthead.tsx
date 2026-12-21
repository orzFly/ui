import "#base/masthead.css";
import "#look/masthead.css";
import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";
import { cls } from "../names/index.ts";

/**
 * The deep bar across the top of a window: the app's or the site's name, its sections, search,
 * the account. One per window, in the page's root, usually its first child; its place and its
 * height are the caller's (`sticky top-0 z-40 h-14`, or padding). It runs the window's width and
 * the page meets its foot with no edge. What it holds is drawn on the bar's colour. With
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
      data-slot="masthead"
      className={cn(
        // Opaque: a page scrolling under a translucent bar would tint it,
        // and what stands on it is worked out from the bar's colour alone
        // (theme.css, `on-masthead`). Its children take that colour rather
        // than the bar itself, which keeps the page's tokens for
        // `off-masthead` to restore.
        cls("orz-masthead"),
        "bg-masthead text-masthead-foreground transition-colors duration-200 ease-out motion-reduce:transition-none masthead-band *:on-masthead",
        className,
      )}
      {...props}
    />
  );
}

export { Masthead };
