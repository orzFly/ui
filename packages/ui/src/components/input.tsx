import "#base/input.css";
import "#look/input.css";
import { clsx } from "clsx";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

function Input({
  className,
  type,
  flush = false,
  ...props
}: React.ComponentProps<"input"> & {
  /**
   * No frame and no inline padding, for a field whose row draws its edge
   * (a composer's To and Subject).
   */
  flush?: boolean;
}) {
  return (
    <input
      type={type}
      data-slot={slotOf("input")}
      data-flush={flush ? "" : undefined}
      className={clsx(partClass("input"), className)}
      {...props}
    />
  );
}

export { Input };
