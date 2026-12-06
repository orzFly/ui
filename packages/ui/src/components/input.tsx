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
   * (a composer's To and Subject). A style that frames every field keeps
   * its frame, and the padding inside it.
   */
  flush?: boolean;
}) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // Under raymond a field is always sunken on the window colour, a
        // flush one included, its focus rectangle inside the bevel; an
        // invalid one draws no ring, the message beside it says so; a
        // disabled one keeps its bevel on the face, its text grey; a file
        // field's button is a push button.
        "h-control w-full min-w-0 rounded-control border border-input bg-field px-2.5 py-1 text-base shadow-sunken transition-colors outline-none file:inline-flex file:h-control-xs file:border-0 file:bg-transparent file:text-ui file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:focus-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/10 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive md:text-ui dark:disabled:bg-input/40 touch:h-field-touch touch:text-base raymond:border-transparent raymond:bg-(--window) raymond:bg-clip-padding raymond:shadow-sunken raymond:[--focus-offset:-4px] raymond:aria-invalid:ring-0 raymond:disabled:bg-(--3d-face) raymond:disabled:text-(--3d-shadow) raymond:disabled:opacity-100 raymond:file:mr-1.5 raymond:file:bg-(--3d-face) raymond:file:px-1.5 raymond:file:shadow-raised raymond:file:font-normal",
        flush &&
          "border-0 bg-transparent px-0 shadow-none dark:bg-transparent raymond:my-0.5 raymond:bg-(--window) raymond:px-1",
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
