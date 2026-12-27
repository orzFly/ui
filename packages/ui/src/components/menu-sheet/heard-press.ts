import type { RefObject } from "react";
import { windowOf } from "../../lib/other-window.ts";

/**
 * The `onOpenChange` Radix is handed for a menu or a select: `setOpen`, but for a press on the trigger,
 * `press`, which opens it only once everything up to the window has heard it.
 *
 * Radix opens both on the press itself, and a dialog around the trigger was then drawn anew before the
 * press had come as far as the document. The dialog's layer notes a press inside it as it sets out, and
 * strikes the note as it reaches the document, by a listener that being drawn anew under a menu takes
 * off and puts up again. So the note stood, and the next press, on the scrim, was taken to be inside:
 * it did nothing, and only the one after closed the dialog (UI-651). Radix 1.10.1 has the fault too.
 */
export function onceHeard(
  press: RefObject<PointerEvent | null>,
  setOpen: (open: boolean) => void,
): (open: boolean) => void {
  return (open) => {
    const opening = open ? press.current : null;
    // A key opened it, or the press is long over.
    if (opening === null || opening.eventPhase === Event.NONE) {
      setOpen(open);
      return;
    }
    const view = windowOf(opening.target as Node | null);
    const heard = () => {
      clearTimeout(stopped);
      view.removeEventListener("pointerdown", heard);
      setOpen(true);
    };
    // Where something around the trigger stops the press, it never comes to the window.
    const stopped = setTimeout(heard);
    view.addEventListener("pointerdown", heard);
  };
}
