import "#base/dropdown-menu.css";
import "#look/dropdown-menu.css";
import { CheckIcon } from "lucide-react";
import type * as React from "react";
import { cls, partClass, slotOf } from "../../names/index.ts";

/**
 * The room a row keeps at its end for its `MarkPlace`, whether or not it is
 * marked: a class to give the row, a DropdownMenu row's or a menu row of
 * another component's.
 */
export const MARK_ROOM = cls("orz-dropdown-menu-mark-room");

/**
 * Where a row's mark stands: at its end, in the room `MARK_ROOM` keeps for
 * it. `slot` names it for the row it is in.
 */
export function MarkPlace({
  slot,
  children,
}: {
  slot: string;
  children?: React.ReactNode;
}) {
  return (
    <span
      className={partClass("dropdown-menu-mark-place")}
      data-slot={slotOf(slot)}
    >
      {children}
    </span>
  );
}

/** The mark of the one chosen of several: a check. */
export function ChoiceMark() {
  return <CheckIcon />;
}
