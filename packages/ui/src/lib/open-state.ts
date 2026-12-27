import { useCallback, useState } from "react";

/**
 * Whether an overlay is open, and what opens and closes it, controlled or not. Kept by the library's
 * own root and handed to Radix as controlled, because Radix keeps the state to its own parts, and
 * the overlay's content has to know it too.
 */
export function useOpenState(
  openProp: boolean | undefined,
  defaultOpen: boolean,
  onOpenChange: ((open: boolean) => void) | undefined,
): [open: boolean, setOpen: (next: boolean) => void] {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );
  return [openProp ?? uncontrolled, setOpen];
}
