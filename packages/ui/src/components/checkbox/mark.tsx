import { CheckIcon, MinusIcon } from "lucide-react";
import type * as React from "react";

import { cn } from "../../lib/utils.ts";

// Under raymond a sunken well on the window colour, the mark in the window's
// own text colour rather than --foreground, which a highlighted row turns
// white around it: 13px, grey while held down or disabled. The check and the
// partial dash are both 7px pixel images: an icon that small antialiases into
// a grey blur beside the hard-edged check.
// Inline-level, as Radix expects: inside a form it adds a hidden input after
// the box and pulls it back by its own width, which lands on the box only
// when the two share a line. After a block-level box the input drops to the
// line below, out of a table cell and into the table's scroll.
/** A `Checkbox`'s box. */
export const CHECKBOX_BOX =
  "peer relative inline-flex size-4 shrink-0 cursor-pointer align-middle items-center justify-center rounded-[min(var(--radius-control),4px)] border border-input bg-field shadow-sunken transition-colors outline-none focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground touch:hit-area raymond:size-3.25 raymond:border-0 raymond:bg-(--window) raymond:active:bg-(--3d-face) raymond:disabled:bg-(--3d-face) raymond:disabled:opacity-100 raymond:[--input:transparent] raymond:[--primary-foreground:var(--popover-foreground)] raymond:[--primary:var(--window)]";

/** What is inside the box while it is checked or partly checked. */
export const CHECKBOX_INDICATOR =
  "group grid place-content-center text-current [&>svg]:size-3.5 raymond:size-1.75 raymond:[&>svg]:hidden raymond:bg-no-repeat raymond:data-[state=checked]:bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%277%27%20height=%277%27%3E%3Cpath%20d=%27M6%200h1v3H6v1H5v1H4v1H3v1H2V6H1V5H0V2h1v1h1v1h1V3h1V2h1V1h1z%27/%3E%3C/svg%3E')] raymond:data-[state=indeterminate]:bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%277%27%20height=%277%27%3E%3Cpath%20d=%27M1%203h5v2H1z%27/%3E%3C/svg%3E')]";

/**
 * A `CheckboxMark` leading a row, a `FilterMenu` row under multiple selection
 * or a `DropdownMenuCheckboxItem`. Under raymond the box is 13px, and 3px of
 * margin give it an icon's 16px, so an icon row's icon stands in its column
 * and the names line up. On the highlight's fill the empty box's
 * input-coloured edge falls under 3:1 in most palettes; the row's text colour
 * holds it.
 */
// The mark reads its row by the row's slot, never `group-…/option:`: Tailwind writes that
// `.part:is(… *)`, from which Chromium cannot tell which elements a state styles, so the same
// state toggled anywhere on a page restyled everything under it. Tailwind's `data-disabled` is
// shadcn's, `[data-disabled]` but `="false"` and of no weight, and its reading here is the same.
export const ROW_MARK =
  "raymond:mr-0.5 raymond:ml-px [:where([data-slot=filter-menu-row],[data-slot=dropdown-menu-checkbox-item])[data-highlighted]_&]:data-[state=unchecked]:border-accent-foreground";

/**
 * A checkbox drawn and not operated: the look of a `Checkbox` in `state`, for
 * a row that is picked as a whole. Hidden from a screen reader, which hears
 * the state from the row.
 */
export function CheckboxMark({
  state,
  className,
}: {
  state: "checked" | "indeterminate" | "unchecked";
  className?: string;
}): React.ReactElement {
  return (
    <span
      aria-hidden
      data-slot="checkbox-mark"
      data-state={state}
      className={cn(
        CHECKBOX_BOX,
        // The row takes the press; `touch:hit-area` reaches past the box and
        // into the rows beside it.
        "pointer-events-none",
        // A disabled row already fades whatever it holds, as a disabled
        // Checkbox fades; under raymond the box greys as Checkbox's does.
        "raymond:[:where(:is([data-slot=filter-menu-row],[data-slot=dropdown-menu-checkbox-item])[data-disabled]:not([data-disabled=false]))_&]:bg-(--3d-face)",
        className,
      )}
    >
      {state !== "unchecked" && (
        <span data-state={state} className={CHECKBOX_INDICATOR}>
          <CheckIcon className="[:where(.group)[data-state=indeterminate]_&]:hidden" />
          <MinusIcon className="hidden [:where(.group)[data-state=indeterminate]_&]:block" />
        </span>
      )}
    </span>
  );
}
