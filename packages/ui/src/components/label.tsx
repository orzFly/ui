import "#base/label.css";
import "#look/label.css";
import { clsx } from "clsx";
import { Label as LabelPrimitive } from "radix-ui";
import type * as React from "react";

import { partClass } from "../names/index.ts";

function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={clsx(partClass("label"), className)}
      {...props}
    />
  );
}

export { Label };
