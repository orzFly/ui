import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * The title of a group of controls on a form or a settings screen, above the rows it names.
 * `asChild` renders the heading element the page's outline needs (`h3`). A group that wants a
 * frame of its own is a `Card` instead.
 */
function GroupHeading({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot="group-heading"
      className={cn("text-ui-sm font-medium text-muted-foreground", className)}
      {...props}
    />
  );
}

/** A line under a `GroupHeading` that says what the group is for. */
function GroupDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="group-description"
      className={cn("text-ui text-muted-foreground", className)}
      {...props}
    />
  );
}

export { GroupDescription, GroupHeading };
