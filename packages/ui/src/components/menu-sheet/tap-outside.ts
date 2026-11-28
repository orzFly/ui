import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

/** What Radix hands a layer's `onPointerDownOutside`. */
export type PointerDownOutsideEvent = CustomEvent<{
  originalEvent: PointerEvent;
}>;

/**
 * An `onPointerDownOutside` for a modal menu or select: a finger's or a pen's
 * press outside closes it with the click that ends the tap, where Radix
 * closes it on the press. Closed on the press, the surface gives the page
 * back its taps before the finger lifts, and the browser hit-tests the click
 * again, onto what was under the finger: a button, a link, another menu's
 * trigger. Still open at the click, the page takes no taps yet, and the click
 * goes to the root. A mouse's click goes where its press and release agree,
 * the root, so a mouse still closes it on the press. A touch that ends in no
 * click (a scroll, a long press) leaves it open.
 *
 * `active` is the surface being open and modal; `own` is the caller's
 * handler, which may `preventDefault()` to keep the surface open.
 */
export function useTapOutside(
  active: boolean,
  close: () => void,
  own?: (event: PointerDownOutsideEvent) => void,
): (event: PointerDownOutsideEvent) => void {
  const latest = useRef({ close, own });
  useLayoutEffect(() => {
    latest.current = { close, own };
  });
  const disarm = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!active) return;
    // Closed some other way meanwhile, a click still to come is no longer
    // this surface's.
    return () => disarm.current?.();
  }, [active]);
  return useCallback(
    (event: PointerDownOutsideEvent) => {
      latest.current.own?.(event);
      const press = event.detail.originalEvent;
      if (!active || event.defaultPrevented) return;
      if (press.pointerType !== "touch" && press.pointerType !== "pen") return;
      event.preventDefault();
      disarm.current?.();
      const owner = press.view?.document ?? document;
      const off = () => {
        owner.removeEventListener("click", onClick, true);
        owner.removeEventListener("pointerdown", off, true);
        if (disarm.current === off) disarm.current = null;
      };
      const onClick = () => {
        off();
        latest.current.close();
      };
      owner.addEventListener("click", onClick, true);
      // The next press comes before any click a later tap ends with.
      owner.addEventListener("pointerdown", off, true);
      disarm.current = off;
    },
    [active],
  );
}
