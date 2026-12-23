import "#base/textarea.css";
import "#look/textarea.css";
import { clsx } from "clsx";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot={slotOf("textarea")}
      className={clsx(partClass("textarea"), className)}
      {...props}
    />
  );
}

export { Textarea };
