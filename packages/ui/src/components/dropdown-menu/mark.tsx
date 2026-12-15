import { CheckIcon } from "lucide-react";
import type * as React from "react";

/** The padding a row keeps for its `MarkPlace`, whether or not it is marked. */
export const MARK_ROOM = "pr-8";

/**
 * Where a row's mark stands: at its end, in the room `MARK_ROOM` keeps for
 * it.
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
      className="pointer-events-none absolute right-2 flex items-center justify-center"
      data-slot={slot}
    >
      {children}
    </span>
  );
}

/** The mark of the one chosen of several: a check. */
export function ChoiceMark() {
  return <CheckIcon />;
}
