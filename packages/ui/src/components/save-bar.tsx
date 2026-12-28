import "#base/save-bar.css";
import "#look/save-bar.css";
import { clsx } from "clsx";
import * as React from "react";
import { useKeepClear } from "../lib/toast-clearance.ts";
import { partClass, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import { useComposedRef } from "./overflow/util.ts";

/**
 * The foot of a form that is saved by hand: what is unsaved, then Discard and Save. Save is the
 * form's submit button, so the bar goes inside the `<form>`; Discard calls `onDiscard`. While
 * nothing has changed (`dirty` false), or while a save is `pending`, both buttons are disabled.
 * `dirtyLabel` is a live region, read out when it appears.
 *
 * `sticky`, the default, draws the bar as the groove the fields' block ends in and holds it to the
 * foot of the box that scrolls, over the fields scrolled under it, with a fine pointer; under a
 * finger it stays under the last field, where the on-screen keyboard does not cover it. Laid out
 * in a column that fills the box (`flex min-h-full flex-col`), it sits at the box's foot while the
 * form is shorter. `sticky={false}` is the row of buttons at the end of a short form, with no
 * ground. The toasts keep off a sticky one. Its buttons are two Tab stops, as a dialog's footer's
 * are, and wrap when the row is too narrow for them.
 */
function SaveBar({
  dirty,
  onDiscard,
  pending = false,
  sticky = true,
  saveLabel = "Save",
  discardLabel = "Discard",
  dirtyLabel = "Unsaved changes",
  ref,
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
  const [bar, setBar] = React.useState<HTMLDivElement | null>(null);
  useKeepClear(sticky ? bar : null);
  return (
    <div
      ref={useComposedRef(ref, setBar)}
      data-slot={slotOf("save-bar")}
      data-sticky={sticky || undefined}
      className={clsx(partClass("save-bar"), className)}
      {...props}
    >
      {/* Mounted while empty, so it is a live region before the words arrive. */}
      <span
        role="status"
        data-slot={slotOf("save-bar-status")}
        className={partClass("save-bar-status")}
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
