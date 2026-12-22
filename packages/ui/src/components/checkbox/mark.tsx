import "#base/checkbox.css";
import "#look/checkbox.css";
import { clsx } from "clsx";
import { CheckIcon, MinusIcon } from "lucide-react";
import type * as React from "react";

import { partClass } from "../../names/index.ts";

// Rows not in the contract yet (a FilterMenu's, a tree's, through ROW_ICONS) size every icon in
// them with utilities, and a menu's, a select's, a nav list's, a toggle's and a tab's with a rule
// in orz.context: either beats the icons' own size in checkbox.base.css by its layer. The
// indicator sizes its icons as the utility it was, which outweighs ROW_ICONS's. It can go once
// the icons' size beats every container's svg rule, not merely once the containers join.
const HELD_ICON_SIZE = "[&>svg]:size-3.5";

/** The classes of what is inside a box while it is checked or partly checked. */
export const CHECKBOX_INDICATOR = clsx(
  partClass("checkbox-indicator"),
  HELD_ICON_SIZE,
);

/** The check and the dash a box's indicator holds; its `data-state` shows one. */
export function CheckboxIcons(): React.ReactElement {
  return (
    <>
      <CheckIcon
        data-slot="checkbox-check-icon"
        className={partClass("checkbox-check-icon")}
      />
      <MinusIcon
        data-slot="checkbox-indeterminate-icon"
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
      data-slot="checkbox-mark"
      data-state={state}
      className={clsx(partClass("checkbox-mark"), className)}
    >
      {state !== "unchecked" && (
        <span
          data-slot="checkbox-indicator"
          data-state={state}
          className={CHECKBOX_INDICATOR}
        >
          <CheckboxIcons />
        </span>
      )}
    </span>
  );
}
