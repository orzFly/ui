import { useLayoutEffect } from "react";
import { usePortalContainer } from "./portal-container.ts";

/**
 * The kinds of listener overlays put on the document and its window as they open, and take off as they
 * close: Radix's, page-hold.ts's and `Select`'s own. Each is passive where the browser would have a
 * scroll wait for one that is not.
 */
const KINDS: Record<string, AddEventListenerOptions> = {
  pointerdown: {},
  pointermove: {},
  pointerup: {},
  pointerover: {},
  pointerout: {},
  pointerenter: {},
  touchstart: { passive: true },
  touchend: {},
  touchcancel: {},
  wheel: { passive: true },
};

const listening = new WeakSet<Document>();
const nothing = () => {};

/**
 * Keeps an overlay from restyling the whole page in WebKit as it opens, and again as it closes (UI-627).
 *
 * WebKit writes which kinds of pointer, touch and wheel listener the document and its window have into
 * the root's style, as a value every element inherits. So the first of a kind to come, and the last to
 * go, has it work the style of every element out anew: 300 ms on a page of 5,700, up to four times for
 * one popover. Here one of each kind stands on the document from the page's first overlay on, open or
 * not, and the value stays as it is. It is there before the page is first drawn, when the overlay is
 * part of that, and costs nothing then.
 *
 * They do nothing, and ask nothing of the browser that React does not: it listens for the same kinds on
 * the app's own root, passive where these are. A listener that is not passive for the wheel or a
 * finger's move, which a modal overlay holds the page still with, is another kind, and one standing
 * would make every scroll on the page wait for it: those still cost what they did.
 *
 * Someone else's page is left alone: an overlay there has a container of its own.
 */
export function useStandingListeners(): void {
  const own = usePortalContainer() !== undefined;
  useLayoutEffect(() => {
    if (own || listening.has(document)) return;
    listening.add(document);
    for (const [kind, options] of Object.entries(KINDS))
      document.addEventListener(kind, nothing, options);
  }, [own]);
}
