import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { inPassedOver } from "./open-layers.ts";

/** Where Radix's scroll lock, react-remove-scroll, counts the locks on this window's page. */
const COUNT = "data-scroll-locked";
const counted = () => Number(document.body.getAttribute(COUNT)) || 0;
function count(locks: number) {
  if (locks > 0) document.body.setAttribute(COUNT, String(locks));
  else document.body.removeAttribute(COUNT);
}

/**
 * Keeps the lock from holding back a turn of the wheel or a finger's move here, while no layer of this
 * window's own locks it, or in one that does and that this lock came over: the last lock alone judges,
 * and to it all here is outside. The page behind that one is held still by its style (UI-661).
 * It listens on the document, cancels whatever comes from outside its layer, as
 * all in this window does, and asks first whether the event can be. Told that it cannot on the root,
 * the last step before, it lets go, and no part of the page finds its own events changed.
 */
function letScroll(event: Event) {
  if (counted() === 0 || inPassedOver(event.target))
    Object.defineProperty(event, "cancelable", { value: false });
}

/**
 * Leaves this window scrolling while a select or a modal popover is open in another, in whose content it
 * stands. Radix locks the scrolling of the global `document`, whichever window the layer is in, and has
 * no switch for it (UI-654); the layer's own window is held by `lockScroll`.
 *
 * Only the layer's share is taken back, by the count the lock itself goes by, so a dialog open in this
 * window as well keeps its page still, whichever of the two opens or closes first.
 *
 * `locked` is whether the content it comes with is the open one: a select keeps its options in a
 * content that is not drawn while it is closed, and locks nothing by it.
 */
export function FreeThisWindow({ locked }: { locked: boolean }): null {
  // As it came: the lock stands until the content is gone, through its closing motion.
  const [held] = useState(locked);
  const freed = useRef<AbortController | null>(null);
  // After the lock's own effect, which is around it.
  useEffect(() => {
    if (!held) return;
    count(counted() - 1);
    freed.current = new AbortController();
    const options = { passive: true, signal: freed.current.signal };
    for (const type of ["wheel", "touchmove"])
      document.documentElement.addEventListener(type, letScroll, options);
  }, [held]);
  // And before that one's cleanup, which takes one off the count, and stops at none.
  useLayoutEffect(
    () => () => {
      if (freed.current === null) return;
      if (counted() > 0) count(counted() + 1);
      freed.current.abort();
      freed.current = null;
    },
    [],
  );
  return null;
}
