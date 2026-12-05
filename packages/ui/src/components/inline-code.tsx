import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * A name or a value from code inside a sentence: a prop, a token, a command's flag. It lays a thin
 * coat of ink over whatever it sits on, and its words follow the line's.
 */
function InlineCode({ className, ...props }: React.ComponentProps<"code">) {
  return (
    <code
      data-slot="inline-code"
      // The chip is the ink laid thin over the ground, so it steps a card, a
      // tint and a selected row alike and keeps their hue; the words are the
      // line's own colour with a little ink, so what the theme holds to
      // 4.5:1 on the ground still holds on the chip. Under raymond the
      // fixed-width face alone, as a help topic sets code, with no chip
      // around it and the line's own words.
      className={cn(
        "rounded-[min(var(--radius-chip),4px)] bg-code px-1 py-0.5 font-mono text-[0.875em] text-code-ink raymond:bg-transparent raymond:px-0 raymond:text-inherit",
        className,
      )}
      {...props}
    />
  );
}

export { InlineCode };
