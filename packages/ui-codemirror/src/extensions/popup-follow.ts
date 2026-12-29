import { repositionTooltips, ViewPlugin } from "@codemirror/view";
import {
  followViewport,
  VIEWPORT_CHROME_EVENT,
} from "@orz/ui/hooks/viewport-chrome";
import { lateBy } from "@orz/ui/lib/steady-rect";
import { popupsOf } from "./parked-tooltip.ts";

/**
 * Places an open popup again as a keyboard, or a bar that rides it, moves. CodeMirror does for a
 * scroll and for a window's new size. An iPhone scrolls the page to the letter typed and says where
 * its viewport is some 400 ms later, when the bars move, onto a list placed clear of where they were
 * (UI-750). Scrolled by a script, the page has what is pinned to the window measured elsewhere for two frames,
 * and CodeMirror, which measures for the scroll, takes an editor in a pinned bar to be out of the window and puts
 * its popup away, for as long as nothing has it measure again. It is asked to when the numbers are right (UI-780). With no popup open nothing is listened to.
 */
export const popupFollow = ViewPlugin.define((view) => {
  let stop: (() => void) | null = null;
  const place = () => repositionTooltips(view);
  const follow = () => {
    const isOpen = popupsOf(view).length > 0;
    if (isOpen === (stop !== null)) return;
    if (!isOpen) {
      stop?.();
      return;
    }
    const page = view.dom.ownerDocument.defaultView ?? window;
    const letGo = followViewport(page, place);
    window.addEventListener(VIEWPORT_CHROME_EVENT, place);
    let frame = 0;
    const settle = () => {
      const isLate = lateBy(page) !== 0;
      frame = isLate ? page.requestAnimationFrame(settle) : 0;
      // The measure first finds the editor in the window, where a popup is placed at all.
      if (!isLate) view.requestMeasure({ read: () => {}, write: place });
    };
    const scrolled = () => {
      if (frame === 0 && lateBy(page) !== 0) settle();
    };
    page.addEventListener("scroll", scrolled, { passive: true });
    stop = () => {
      letGo();
      window.removeEventListener(VIEWPORT_CHROME_EVENT, place);
      page.removeEventListener("scroll", scrolled);
      page.cancelAnimationFrame(frame);
      stop = null;
    };
  };
  follow();
  return { update: follow, destroy: () => stop?.() };
});
