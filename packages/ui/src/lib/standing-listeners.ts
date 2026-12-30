import { useLayoutEffect } from "react";
import { hasRules } from "./page-hold.ts";
import { usePortalContainer } from "./portal-container.ts";
import { dropSlideClicks } from "./slide-click.ts";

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
/** Asked once: it reads the page's style, and every tooltip there would ask it again. */
const ours = new WeakMap<Document, boolean>();
const isOurs = (doc: Document) => {
  const known = ours.get(doc) ?? hasRules(doc);
  ours.set(doc, known);
  return known;
};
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
 * With them, on an iPhone, stands what drops the click Safari sends after a scroll (slide-click.ts), for the
 * whole page, whatever of it is the app's own: a page with any overlay in it has it from the start, open or
 * not. An overlay in another window, a frame's, has it there.
 *
 * Someone else's page is left alone: an overlay there has a container of its own, and the page none of
 * our rules. The app's own page has them, and a theme root of its own in it is no other page (UI-659).
 */
export function useStandingListeners(): void {
  const container = usePortalContainer();
  useLayoutEffect(() => {
    const at = container?.ownerDocument ?? document;
    if (at !== document && at.defaultView !== null && isOurs(at))
      dropSlideClicks(at.defaultView);
    if (listening.has(document) || (container && !isOurs(document))) return;
    listening.add(document);
    for (const [kind, options] of Object.entries(KINDS))
      document.addEventListener(kind, nothing, options);
    dropSlideClicks();
  }, [container]);
}
