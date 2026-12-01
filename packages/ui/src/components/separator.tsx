"use client";

import { Separator as SeparatorPrimitive } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * What a separator parts, which decides how each style draws it. `group`
 * parts groups that space alone would not set apart: clusters of buttons in a
 * toolbar, sections of a page. `row` parts the rows of one group of controls,
 * a settings screen's switches and pickers.
 */
type SeparatorPurpose = "group" | "row";

const RULE =
  "shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch";

// Under raymond a rule is etched: a lit line beside the dark one. The
// period's dialogs part a group's rows by space alone, so a row's rule keeps
// its pixel and draws nothing.
const PURPOSE: Record<SeparatorPurpose, string> = {
  group:
    "raymond:data-horizontal:shadow-[0_1px_var(--3d-highlight)] raymond:data-vertical:shadow-[1px_0_var(--3d-highlight)]",
  row: "raymond:bg-transparent",
};

function Separator({
  purpose = "group",
  className,
  orientation = "horizontal",
  decorative = true,
  label,
  ...props
}: React.ComponentProps<typeof SeparatorPrimitive.Root> & {
  purpose?: SeparatorPurpose;
} & (
    | {
        orientation?: "horizontal";
        /** A word in the middle of the rule: the "or" between two ways in. */
        label?: React.ReactNode;
      }
    | { orientation: "vertical"; label?: never }
  )) {
  if (label != null) {
    const { asChild: _, ...rest } = props;
    // Each half is drawn as the whole rule is, so every style's line
    // carries over; the word between them is what a screen reader hears.
    const line = (
      <span
        data-slot="separator-line"
        data-orientation="horizontal"
        aria-hidden
        className={cn(RULE, PURPOSE[purpose], "min-w-4 flex-1")}
      />
    );
    return (
      <div
        data-slot="separator"
        data-purpose={purpose}
        data-label=""
        // Under raymond the word in the window text, as a group box's
        // caption.
        className={cn(
          "flex items-center gap-3 text-muted-foreground text-ui-sm raymond:gap-1.5 raymond:text-foreground",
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
      data-purpose={purpose}
      decorative={decorative}
      orientation={orientation}
      className={cn(RULE, PURPOSE[purpose], className)}
      {...props}
    />
  );
}

export { Separator, type SeparatorPurpose };
