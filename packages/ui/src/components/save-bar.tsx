import type * as React from "react";

import { cn } from "../lib/utils.ts";
import { Button } from "./button.tsx";

/**
 * The foot of a form that is saved by hand: what is unsaved, then Discard and Save. Save is the
 * form's submit button, so the bar goes inside the `<form>`; Discard calls `onDiscard`. While
 * nothing has changed (`dirty` false), or while a save is `pending`, both buttons are disabled.
 * `dirtyLabel` is a live region, read out when it appears.
 *
 * `sticky`, the default, gives the bar a ground and a rule above it and holds it to the foot of
 * the box that scrolls, over the fields scrolled under it, with a fine pointer; under a finger it
 * stays under the last field, where the on-screen keyboard does not cover it. Laid out in a column
 * that fills the box (`flex min-h-full flex-col`), it sits at the box's foot while the form is
 * shorter. `sticky={false}` is the row of buttons at the end of a short form, with no ground or
 * rule. Its buttons are two Tab stops, as a dialog's footer's are, and wrap when the row is too
 * narrow for them.
 */
function SaveBar({
  dirty,
  onDiscard,
  pending = false,
  sticky = true,
  saveLabel = "Save",
  discardLabel = "Discard",
  dirtyLabel = "Unsaved changes",
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /** Whether the form holds changes not saved yet. */
  dirty: boolean;
  onDiscard: () => void;
  pending?: boolean;
  sticky?: boolean;
  saveLabel?: React.ReactNode;
  discardLabel?: React.ReactNode;
  dirtyLabel?: React.ReactNode;
}) {
  return (
    <div
      data-slot="save-bar"
      data-sticky={sticky || undefined}
      className={cn(
        "flex flex-wrap items-center justify-end gap-2",
        // Under raymond the buttons stand on the window's face under an
        // etched line, as a property sheet's OK, Cancel and Apply do.
        sticky &&
          "sticky bottom-0 z-10 mt-auto border-t bg-background px-3 py-2 touch:static raymond:border-transparent raymond:bg-(--3d-face) raymond:px-2 raymond:py-1.5 raymond:shadow-[inset_0_1px_var(--3d-shadow),inset_0_2px_var(--3d-highlight)]",
        className,
      )}
      {...props}
    >
      {/* Mounted while empty, so it is a live region before the words arrive. */}
      <span
        role="status"
        data-slot="save-bar-status"
        className="me-auto text-muted-foreground text-ui-sm raymond:text-foreground"
      >
        {dirty ? dirtyLabel : null}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!dirty || pending}
        onClick={onDiscard}
      >
        {discardLabel}
      </Button>
      <Button type="submit" size="sm" disabled={!dirty || pending}>
        {saveLabel}
      </Button>
    </div>
  );
}

export { SaveBar };
