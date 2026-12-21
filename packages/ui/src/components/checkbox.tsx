import { CheckIcon, MinusIcon } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";
import { CHECKBOX_BOX, CHECKBOX_INDICATOR } from "./checkbox/mark.tsx";

/**
 * Picks an item, or agrees to something, for an action that runs later.
 * `checked="indeterminate"` marks the parent of a partly checked list.
 */
function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(CHECKBOX_BOX, className)}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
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
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

/**
 * A row's checkbox in its icon's own cell. The icon stands for "not selected" and gives way to
 * the box while it is checked or partly checked, while `revealed` (the pointer on the row, say),
 * while it has the keyboard's focus, and on touch once an ancestor marked `data-selecting` holds
 * a selection. Hidden, the box still takes a press and the focus, so a tap or a click on the
 * icon selects. Without an `icon` the cell stays empty until then.
 */
function SelectSlot({
  icon,
  revealed = false,
  className,
  ...props
}: React.ComponentProps<typeof Checkbox> & {
  icon?: React.ReactNode;
  revealed?: boolean;
}) {
  // Its parts read its states as `[:where([data-slot=select-slot])…_&]:`, never
  // `group-…/select-slot:`: Tailwind writes that `.part:is(… *)`, from which Chromium cannot
  // tell which elements a state styles, so the same state toggled anywhere on a page restyled
  // everything under it.
  return (
    <span
      data-slot="select-slot"
      data-revealed={revealed ? "" : undefined}
      className="group/select-slot inline-grid size-4 shrink-0 place-items-center *:[grid-area:1/1]"
    >
      {icon !== undefined && (
        <span
          aria-hidden
          data-slot="select-slot-icon"
          className="inline-grid place-items-center [:where([data-slot=select-slot])[data-revealed]_&]:opacity-0 [:where([data-slot=select-slot]):has(:focus-visible)_&]:opacity-0 [:where([data-slot=select-slot]):has([data-state=checked])_&]:opacity-0 [:where([data-slot=select-slot]):has([data-state=indeterminate])_&]:opacity-0 touch:in-data-selecting:opacity-0"
        >
          {icon}
        </span>
      )}
      {/* Faded rather than hidden: a hidden box would take neither the focus nor a press.
          Faded on a span of its own rather than on the box: a disabled box sets its own
          opacity under a pseudo-class, which outranks a bare opacity-0 and would draw the box
          over the icon. Out here the two opacities multiply, so the box hides, and once shown
          keeps a disabled Checkbox's. */}
      <span
        data-slot="select-slot-box"
        className="inline-grid place-items-center opacity-0 [:where([data-slot=select-slot])[data-revealed]_&]:opacity-100 [:where([data-slot=select-slot]):has(:focus-visible)_&]:opacity-100 [:where([data-slot=select-slot]):has([data-state=checked])_&]:opacity-100 [:where([data-slot=select-slot]):has([data-state=indeterminate])_&]:opacity-100 touch:in-data-selecting:opacity-100"
      >
        <Checkbox className={className} {...props} />
      </span>
    </span>
  );
}

export { Checkbox, SelectSlot };
