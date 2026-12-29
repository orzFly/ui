import { repositionTooltips, ViewPlugin } from "@codemirror/view";
import {
  followViewport,
  VIEWPORT_CHROME_EVENT,
} from "@orz/ui/hooks/viewport-chrome";
import { popupsOf } from "./parked-tooltip.ts";

/**
 * Places an open popup again as a keyboard, or a bar that rides it, moves. CodeMirror does for a
 * scroll and for a window's new size. An iPhone scrolls the page to the letter typed and says where
 * its viewport is some 400 ms later, when the bars move, onto a list placed clear of where they were
 * (UI-750). With no popup open nothing is listened to.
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
    const letGo = followViewport(
      view.dom.ownerDocument.defaultView ?? window,
      place,
    );
    window.addEventListener(VIEWPORT_CHROME_EVENT, place);
    stop = () => {
      letGo();
      window.removeEventListener(VIEWPORT_CHROME_EVENT, place);
      stop = null;
    };
  };
  follow();
  return { update: follow, destroy: () => stop?.() };
});
