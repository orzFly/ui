"use client";

import "#base/separator.css";
import "#look/separator.css";
import { clsx } from "clsx";
import { Separator as SeparatorPrimitive } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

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
        data-slot={slotOf("separator-line")}
        aria-hidden
        className={partClass("separator-line")}
      />
    );
    return (
      <div
        data-slot={slotOf("separator")}
        data-label=""
        className={clsx(
          partClass("separator", { orientation: "horizontal" }),
          className,
        )}
        {...rest}
      >
        {line}
        <span data-slot={slotOf("separator-label")}>{label}</span>
        {line}
      </div>
    );
  }
  return (
    <SeparatorPrimitive.Root
      data-slot={slotOf("separator")}
      decorative={decorative}
      orientation={orientation}
      className={clsx(partClass("separator", { orientation }), className)}
      {...props}
    />
  );
}

export { Separator };
