import "#base/checkbox.css";
import "#look/checkbox.css";
import { clsx } from "clsx";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";
import { CHECKBOX_INDICATOR, CheckboxIcons } from "./checkbox/mark.tsx";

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
      data-slot={slotOf("checkbox")}
      // `peer`: a Label after it reads a disabled box by it.
      className={clsx(partClass("checkbox"), "peer", className)}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot={slotOf("checkbox-indicator")}
        className={CHECKBOX_INDICATOR}
      >
        <CheckboxIcons />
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
  return (
    <span
      data-slot={slotOf("select-slot")}
      data-revealed={revealed ? "" : undefined}
      className={partClass("select-slot")}
    >
      {icon !== undefined && (
        <span
          aria-hidden
          data-slot={slotOf("select-slot-icon")}
          className={partClass("select-slot-icon")}
        >
          {icon}
        </span>
      )}
      {/* The box fades on a span of its own rather than on itself, where a disabled box's own
          opacity would win and draw it over the icon (css/checkbox.css). */}
      <span
        data-slot={slotOf("select-slot-box")}
        className={partClass("select-slot-box")}
      >
        <Checkbox className={className} {...props} />
      </span>
    </span>
  );
}

export { Checkbox, SelectSlot };
