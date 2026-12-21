import { CheckIcon, MinusIcon } from "lucide-react";
import type * as React from "react";

import { cn } from "../../lib/utils.ts";

// Inline-level, as Radix expects: inside a form it adds a hidden input after
// the box and pulls it back by its own width, which lands on the box only
// when the two share a line. After a block-level box the input drops to the
// line below, out of a table cell and into the table's scroll.
/** A `Checkbox`'s box. */
export const CHECKBOX_BOX =
  "peer relative inline-flex size-4 shrink-0 cursor-pointer align-middle items-center justify-center rounded-[min(var(--radius-control),4px)] border border-input bg-field shadow-sunken transition-colors outline-none focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground touch:hit-area";

/** What is inside the box while it is checked or partly checked. */
export const CHECKBOX_INDICATOR =
  "group grid place-content-center text-current [&>svg]:size-3.5";

/**
 * A `CheckboxMark` leading a row, a `FilterMenu` row under multiple selection
 * or a `DropdownMenuCheckboxItem`. On the highlight's fill the empty box's
 * input-coloured edge falls under 3:1 in most palettes; the row's text colour
 * holds it.
 */
// The mark reads its row by the row's slot, never `group-…/option:`: Tailwind writes that
// `.part:is(… *)`, from which Chromium cannot tell which elements a state styles, so the same
// state toggled anywhere on a page restyled everything under it.
export const ROW_MARK =
  "[:where([data-slot=filter-menu-row],[data-slot=dropdown-menu-checkbox-item])[data-highlighted]_&]:data-[state=unchecked]:border-accent-foreground";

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
        // into the rows beside it. A disabled row already fades whatever it
        // holds, as a disabled Checkbox fades.
        "pointer-events-none",
        className,
      )}
    >
      {state !== "unchecked" && (
        <span
          data-slot="checkbox-indicator"
          data-state={state}
          className={CHECKBOX_INDICATOR}
        >
          <CheckIcon
            data-slot="checkbox-check-icon"
            className="[:where(.group)[data-state=indeterminate]_&]:hidden"
          />
          <MinusIcon
            data-slot="checkbox-indeterminate-icon"
            className="hidden [:where(.group)[data-state=indeterminate]_&]:block"
          />
        </span>
      )}
    </span>
  );
}
