import { type RefObject, useLayoutEffect } from "react";

/** How far past the trigger, in CSS pixels, its press may slip: as far as Radix's Select lets one. */
const SLIP = 10;

/**
 * Keeps the press that opened a menu from choosing in it. Radix opens on the
 * press, and a row takes a release whose press began elsewhere for a choice,
 * so that a press on the trigger can be dragged to a row. But a menu may open
 * over its own trigger: a phone's sheet, from a bar along the foot of the
 * screen. The mouse that never moved then lets go over a row, and a plain
 * click on the trigger would choose it. Let go where the trigger is, the press
 * was a click, and the menu stays open. A menu opened by a right click has its
 * trigger where that landed, an empty box.
 *
 * Only the first release after the opening is judged, and none once another
 * press has begun.
 */
export function useOpeningPress(
  open: boolean,
  surface: HTMLElement | null,
  trigger: RefObject<Element | null> | undefined,
): void {
  useLayoutEffect(() => {
    if (!open || surface === null) return;
    const owner = surface.ownerDocument;
    const over = new AbortController();
    const options = { capture: true, signal: over.signal };
    owner.addEventListener("pointerdown", () => over.abort(), options);
    owner.addEventListener(
      "pointerup",
      (event) => {
        over.abort();
        const box = trigger?.current?.getBoundingClientRect();
        if (
          box !== undefined &&
          event.clientX >= box.left - SLIP &&
          event.clientX <= box.right + SLIP &&
          event.clientY >= box.top - SLIP &&
          event.clientY <= box.bottom + SLIP
        ) {
          // Radix's row leaves a release that is already handled alone.
          event.preventDefault();
        }
      },
      options,
    );
    return () => over.abort();
  }, [open, surface, trigger]);
}
