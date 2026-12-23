import "#base/group-heading.css";
import "#look/group-heading.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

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
      data-slot={slotOf("group-heading")}
      className={clsx(partClass("group-heading"), className)}
      {...props}
    />
  );
}

/** A line under a `GroupHeading` that says what the group is for. */
function GroupDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot={slotOf("group-description")}
      className={clsx(partClass("group-description"), className)}
      {...props}
    />
  );
}

export { GroupDescription, GroupHeading };
