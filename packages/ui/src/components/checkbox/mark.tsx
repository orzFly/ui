import "#base/checkbox.css";
import "#look/checkbox.css";
import { clsx } from "clsx";
import { CheckIcon, MinusIcon } from "lucide-react";
import type * as React from "react";

import { partClass, slotOf } from "../../names/index.ts";

/** The classes of what is inside a box while it is checked or partly checked. */
export const CHECKBOX_INDICATOR = partClass("checkbox-indicator");

/** The check and the dash a box's indicator holds; its `data-state` shows one. */
export function CheckboxIcons(): React.ReactElement {
  return (
    <>
      <CheckIcon
        data-slot={slotOf("checkbox-check-icon")}
        className={partClass("checkbox-check-icon")}
      />
      <MinusIcon
        data-slot={slotOf("checkbox-indeterminate-icon")}
        className={partClass("checkbox-indeterminate-icon")}
      />
    </>
  );
}

/**
 * A checkbox drawn and not operated: the look of a `Checkbox` in `state`, for
 * a row that is picked as a whole. Hidden from a screen reader, which hears
 * the state from the row. A disabled row already fades whatever it holds, as
 * a disabled Checkbox fades.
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
      data-slot={slotOf("checkbox-mark")}
      data-state={state}
      className={clsx(partClass("checkbox-mark"), className)}
    >
      {state !== "unchecked" && (
        <span
          data-slot={slotOf("checkbox-indicator")}
          data-state={state}
          className={CHECKBOX_INDICATOR}
        >
          <CheckboxIcons />
        </span>
      )}
    </span>
  );
}
