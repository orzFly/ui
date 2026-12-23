import "#base/inline-code.css";
import "#look/inline-code.css";
import { clsx } from "clsx";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

/**
 * A name or a value from code inside a sentence: a prop, a token, a command's flag. It lays a thin
 * coat of ink over whatever it sits on, and its words follow the line's.
 */
function InlineCode({ className, ...props }: React.ComponentProps<"code">) {
  return (
    <code
      data-slot={slotOf("inline-code")}
      className={clsx(partClass("inline-code"), className)}
      {...props}
    />
  );
}

export { InlineCode };
