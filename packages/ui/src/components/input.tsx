import type * as React from "react";

import { cn } from "../lib/utils.ts";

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
      data-slot="input"
      className={cn(
        "h-control w-full min-w-0 rounded-control border border-input bg-field px-2.5 py-1 text-base shadow-sunken transition-colors outline-none file:inline-flex file:h-control-xs file:border-0 file:bg-transparent file:text-ui file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:focus-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/10 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive md:text-ui dark:disabled:bg-input/40 touch:h-field-touch touch:text-base",
        flush && "border-0 bg-transparent px-0 shadow-none dark:bg-transparent",
        // A browser draws a clear button of its own for `type="search"`, in
        // its own colours and, in Chromium, only while the field is focused.
        // Hiding it is the library's to say once, here, so nobody writing
        // `<Input type="search">` is left with it; `display: none` is the
        // recipe every engine honours (UI-483). A field that draws one in its
        // place is `SearchInput`.
        type === "search" && "[&::-webkit-search-cancel-button]:hidden",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
