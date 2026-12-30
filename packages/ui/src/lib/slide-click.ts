import { isTouchWebKit } from "./platform.ts";

/**
 * How long after the finger has left Safari may still send the click. To a button it came within 5 ms. For what
 * is no control, a link or a row, WebKit waits to see whether the page changes under the finger first, and for
 * a timer of the page's up to 400 ms (ContentChangeObserver.cpp; read there, not measured).
 */
const LATE_MS = 1000;

const guarded = new WeakSet<Window>();

/**
 * Drops the click Safari on an iPhone or an iPad sends after a finger has scrolled (UI-795). A short slide that
 * begins within some 8 pixels of a scroller's lower or right edge is taken for a tap as well as a scroll, and
 * whatever the finger came down on is pressed, a Save under it for one (iOS 26.4 and 27.3).
 *
 * It goes by the press and not by the time. A finger's scroll takes the pointer away from the page
 * (`pointercancel`), and a tap ends in a `pointerup`: a press that was taken away has no click to give, until
 * the next one begins. Then `mousedown` is dropped too, by which the focus would go and a keyboard with it.
 * What comes of no finger is let through however soon: a key, a screen reader and a script press with a `detail`
 * of 0.
 *
 * On the window, ahead of everything the app and React listen with, once for each. None of the kinds it adds is
 * one that WebKit restyles the page for (standing-listeners.ts): it counts neither `pointercancel` nor a mouse's.
 */
export function dropSlideClicks(view: Window = window): void {
  if (!isTouchWebKit() || guarded.has(view)) return;
  guarded.add(view);
  /** Whether the last press was taken for a scroll, and when it was last heard of. */
  let isSlide = false;
  let heard = 0;
  const passive = { capture: true, passive: true };
  for (const type of ["pointerdown", "pointerup", "pointercancel"])
    view.addEventListener(
      type,
      () => {
        isSlide = type === "pointercancel";
        heard = performance.now();
      },
      passive,
    );
  for (const type of ["touchend", "touchcancel"])
    view.addEventListener(type, () => (heard = performance.now()), passive);
  for (const type of ["mousedown", "mouseup", "click"] as const)
    view.addEventListener(
      type,
      (event) => {
        if (!isSlide || event.detail === 0) return;
        if (performance.now() - heard > LATE_MS) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true,
    );
}
