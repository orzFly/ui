import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * A key to press, as a keycap: the `/` hint in a search box, a row of a shortcuts list. Write
 * the key as it is printed on the keyboard (`Esc`, `⇧`, `E`).
 */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-[min(var(--radius-control),4px)] border bg-muted px-1 font-mono text-ui-xs text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
