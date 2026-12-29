import { isShadowRoot, windowOf } from "./other-window.ts";
import { viewportStrips } from "./viewport-strips.ts";

export const parentOf = (el: Element): Element | null => {
  if (el.parentElement !== null) return el.parentElement;
  const root = el.getRootNode();
  return isShadowRoot(root) ? root.host : null;
};

/** Whether `el` is in `outer`, in a shadow root there too, or is it. */
export function isWithin(outer: Element, el: Element): boolean {
  let at: Element | null = el;
  while (at !== null && at !== outer) at = parentOf(at);
  return at !== null;
}

export const scrolls = ({ overflowY }: CSSStyleDeclaration) =>
  /^(?:auto|scroll|overlay)$/.test(overflowY);

/** What scrolls `el` within the page, if anything does before the page itself. */
export function scrollerOf(el: Element): Element | null {
  const { body, documentElement } = el.ownerDocument;
  for (let at = parentOf(el); at !== null; at = parentOf(at)) {
    if (at === body || at === documentElement) return null;
    if (scrolls(getComputedStyle(at))) return at;
  }
  return null;
}

/**
 * Whether `el` stands where it is in the window however the page is scrolled: in something `fixed`, or in
 * something `sticky` that has come to its edge. Before that a `sticky` bar goes with the page like any part of
 * it, and one that sticks to a scroller goes where that does.
 */
export function isPinned(el: Element): boolean {
  let at: Element | null = el;
  while (at !== null) {
    const { position, top, bottom } = getComputedStyle(at);
    if (position === "fixed") return true;
    if (position === "sticky") {
      const scroller = scrollerOf(at);
      if (scroller === null) {
        const { layout } = viewportStrips(windowOf(at));
        // As the browser has it, the layout viewport being measured so too (steady-rect.ts).
        const box = Element.prototype.getBoundingClientRect.call(at);
        // `auto` is not a number, and near to none.
        return (
          Math.abs(box.top - layout.top - Number.parseFloat(top)) <= 1 ||
          Math.abs(layout.foot - box.bottom - Number.parseFloat(bottom)) <= 1
        );
      }
      at = scroller;
    } else at = parentOf(at);
  }
  return false;
}
