// An iPhone with its keyboard up, a script scrolling the page: `scrollY` says where the page is at once, and
// `visualViewport.pageTop` where it was for two frames more, some 25 ms (iOS 26.4 and 27.3, UI-780). Safari lays
// out what is `fixed`, and what is `sticky` and at its edge, by the second and measures it from the first. So for
// that long all that is pinned to the window is said to stand further down than it does, by the difference,
// and the page's own text where it is.
//
// The `scroll` event comes in between, and that is when Radix places a float again: against a button in a pinned
// bar, by 1351 px of a page scrolled from 1500 to 149. The numbers are right in the frame after, but no event
// says so, and the menu or the popover stayed out of the window until the next one.

import { windowOf } from "./other-window.ts";
import { isPinned } from "./pinned.ts";
import { isTouchWebKit } from "./platform.ts";

/** How much further down than it stands what is pinned to `view` is measured now: 0 but for those two frames. */
export function lateBy(view: Window): number {
  const { visualViewport: vv, scrollY } = view;
  if (vv == null || !isTouchWebKit()) return 0;
  const by = vv.pageTop - scrollY;
  // Not under a pixel, and not where one of them is no number.
  return Math.abs(by) >= 1 ? by : 0;
}

/** Where `el` stands, by `getBoundingClientRect`, and on an iPhone in those two frames too. */
export function steadyRect(el: Element): DOMRect {
  const rect = Element.prototype.getBoundingClientRect.call(el);
  const by = lateBy(windowOf(el));
  if (by === 0 || !isPinned(el)) return rect;
  return new DOMRect(rect.x, rect.y - by, rect.width, rect.height);
}

/**
 * The ref of whatever Radix places a float against. It asks the element itself where that is, and has no option
 * to ask otherwise. Only on an iPhone does the element answer for itself, as the browser does but for those two
 * frames; one that an app has answer for itself already is left alone.
 */
export function steady(el: Element | null): void {
  if (el === null || !isTouchWebKit()) return;
  if (Object.hasOwn(el, "getBoundingClientRect")) return;
  el.getBoundingClientRect = () => steadyRect(el);
}
