"use client";

import { Separator as SeparatorPrimitive } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

const RULE =
  "shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch";

function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  label,
  ...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root> &
  (
    | {
        orientation?: "horizontal";
        /** A word in the middle of the rule: the "or" between two ways in. */
        label?: React.ReactNode;
      }
    | { orientation: "vertical"; label?: never }
  )) {
  if (label != null) {
    const { asChild: _, ...rest } = props;
    // Each half is drawn as the whole rule is; the word between them is what
    // a screen reader hears.
    const line = (
      <span
        data-slot="separator-line"
        data-orientation="horizontal"
        aria-hidden
        className={cn(RULE, "min-w-4 flex-1")}
      />
    );
    return (
      <div
        data-slot="separator"
        data-label=""
        className={cn(
          "flex items-center gap-3 text-muted-foreground text-ui-sm",
          className,
        )}
        {...rest}
      >
        {line}
        <span data-slot="separator-label">{label}</span>
        {line}
      </div>
    );
  }
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(RULE, className)}
      {...props}
    />
  );
}

export { Separator };
