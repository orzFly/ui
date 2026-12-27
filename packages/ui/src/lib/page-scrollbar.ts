import { POINTER_FINE } from "../hooks/use-media-query.ts";
import { sel } from "../names/index.ts";
import { finePointer } from "./fine-pointer.ts";
import { isElement, windowOf } from "./other-window.ts";

/**
 * The bar of PageScrollbar beside the page it scrolls. The window is scrolled by the browser and by
 * nothing else: this hides the browser's own bar, reads how tall the page is and how far it is
 * scrolled, and scrolls it as the bar is dragged. No `overflow` is written on `<html>` or `<body>`,
 * which a menu's scroll lock counts on: with one of ours on `<html>`, the `overflow: hidden` a lock
 * writes on `<body>` makes a scroller of `<body>`, and every sticky part on the page is stuck to
 * that and scrolls away (UI-633).
 */

/**
 * On the root while the browser's bar is hidden; the rule is the page's, in tailwind.css. An app that
 * renders on a server may write it there itself.
 */
const HIDDEN = "data-orz-page-scrollbar";
/** How long the bar stays after the last scroll, or once the pointer has gone: overlayscrollbars'. */
const LINGER = 1300;

/** The bars each document has, as one page's may come before the last one's has gone. */
const bars = new WeakMap<Document, number>();

/**
 * Takes the browser's bar off the page, and says whether it went: not where the page has none of the
 * library's rules, where the app's own bring the bar back, or in a browser too old to hide it.
 */
function hideNative(doc: Document, view: Window): boolean {
  const root = doc.documentElement;
  const count = bars.get(doc) ?? 0;
  if (count === 0) root.setAttribute(HIDDEN, "");
  if (view.getComputedStyle(root).scrollbarWidth !== "none") {
    if (count === 0) root.removeAttribute(HIDDEN);
    return false;
  }
  bars.set(doc, count + 1);
  return true;
}

function showNative(doc: Document) {
  const left = (bars.get(doc) ?? 1) - 1;
  bars.set(doc, left);
  if (left === 0) doc.documentElement.removeAttribute(HIDDEN);
}

/** Whether the window can be scrolled by hand: under a scroll lock the browser has no bar either. */
function scrollsByHand({ body, documentElement }: Document, view: Window) {
  const own = view.getComputedStyle(documentElement).overflowY;
  // The window takes `<body>`'s when `<html>` has none.
  const overflow =
    own === "visible" ? view.getComputedStyle(body).overflowY : own;
  return overflow !== "hidden" && overflow !== "clip";
}

const px = (value: string) => Number.parseFloat(value) || 0;
const within = (share: number) => Math.min(1, Math.max(0, share));

/**
 * Follows the page until the returned function is called. `area` is what the pointer has to be over
 * for the bar to show, null for nothing just now; without it, anywhere on the page.
 */
function follow(
  bar: HTMLElement,
  thumb: HTMLElement,
  area: () => Element | null | undefined,
): () => void {
  const doc = bar.ownerDocument;
  const view = windowOf(bar);
  const scroller = doc.scrollingElement ?? doc.documentElement;
  if (!hideNative(doc, view)) return () => {};

  const listening = new AbortController();
  const { signal } = listening;
  /** How far the page scrolls and how far the thumb goes for it, in pixels, and where its way begins. */
  let range = 0;
  let way = 0;
  let top = 0;
  let shown = false;
  let near = false;
  let held = false;
  let hiding = 0;
  let sizes: ResizeObserver | null = null;
  let children: MutationObserver | null = null;

  const measure = () => {
    const { clientHeight, scrollHeight } = scroller;
    range = Math.max(0, scrollHeight - clientHeight);
    thumb.style.height = `${(clientHeight / scrollHeight || 1) * 100}%`;
    const box = bar.getBoundingClientRect();
    const { paddingTop, paddingBottom } = view.getComputedStyle(bar);
    top = box.top + px(paddingTop);
    way = Math.max(
      0,
      box.bottom - px(paddingBottom) - top - thumb.offsetHeight,
    );
    place();
  };
  // Written on the thumb itself, in pixels: by way of a custom property and the bar's own measure
  // (`cqh`) each frame of a scroll cost twice the style.
  const place = () => {
    // A page pulled past its end is at the end.
    const at = range === 0 ? 0 : view.scrollY / range;
    thumb.style.translate = `0 ${within(at) * way}px`;
  };

  /** Only while the bar is out: what the page does under a hidden one costs nothing. */
  const watchSize = () => {
    if (typeof view.ResizeObserver === "undefined") return;
    const { body, documentElement } = doc;
    // Called once the page is laid out, when asking its height lays nothing out again.
    const observer = new view.ResizeObserver(() => {
      measure();
      if (range < 1) hide();
    });
    sizes = observer;
    // Of a page whose <html> and <body> are as tall as the window, what stands in it alone grows; and
    // the bar itself is as tall as the header above it leaves it.
    for (const each of [bar, documentElement, body, ...body.children])
      observer.observe(each);
    children = new view.MutationObserver((records) => {
      for (const { addedNodes, removedNodes } of records) {
        for (const each of addedNodes)
          if (isElement(each)) observer.observe(each);
        for (const each of removedNodes)
          if (isElement(each)) observer.unobserve(each);
      }
    });
    children.observe(body, { childList: true });
  };

  const hide = () => {
    view.clearTimeout(hiding);
    if (!shown) return;
    shown = false;
    bar.removeAttribute("data-shown");
    sizes?.disconnect();
    children?.disconnect();
  };
  const show = () => {
    if (shown) return true;
    if (!scrollsByHand(doc, view)) return false;
    measure();
    if (range < 1) return false;
    shown = true;
    bar.setAttribute("data-shown", "");
    watchSize();
    return true;
  };
  /** Out for as long as the pointer is near or holds it, then a while longer. */
  const showAwhile = () => {
    view.clearTimeout(hiding);
    if (show() && !near && !held) hiding = view.setTimeout(hide, LINGER);
  };

  const on = <K extends keyof WindowEventMap>(
    target: EventTarget,
    type: K,
    listener: (event: WindowEventMap[K]) => void,
  ) =>
    target.addEventListener(type, listener as EventListener, {
      signal,
      passive: type !== "mousedown",
    });

  on(view, "scroll", () => {
    const already = shown;
    showAwhile();
    if (already) place();
  });
  on(view, "resize", () => {
    if (shown) measure();
  });

  const comesNear = (now: boolean) => {
    // Near all the while a menu held the page, it is not out yet.
    if (near === now && (!near || shown)) return;
    near = now;
    if (near || shown) showAwhile();
  };
  // A finger is over nothing: what it scrolls brings the bar up.
  on(doc, "pointerover", ({ target, pointerType }) => {
    if (pointerType === "touch" || !isElement(target)) return;
    const own = area();
    comesNear(
      own === undefined ||
        bar.contains(target) ||
        own?.contains(target) === true ||
        // While one is open it is what the window scrolls, in front of the app's own.
        target.closest(sel("orz-modal-page")) !== null,
    );
  });
  on(doc, "pointerout", ({ relatedTarget }) => {
    if (relatedTarget === null) comesNear(false);
  });

  /** Where a drag began: the pointer's place in the window, and the page's. */
  let from = { y: 0, scrolled: 0 };
  const scrollTo = (to: number) =>
    view.scrollTo({ top: to, behavior: "instant" });
  const letGo = () => {
    if (!held) return;
    held = false;
    bar.removeAttribute("data-held");
    showAwhile();
  };
  on(bar, "pointerdown", (event) => {
    const { button, clientY, isPrimary, pointerId, target } = event;
    if (button !== 0 || !isPrimary || !scrollsByHand(doc, view)) return;
    // The bar moves without a word to anything when only its top does.
    measure();
    held = true;
    bar.setAttribute("data-held", "");
    bar.setPointerCapture(pointerId);
    from = { y: clientY, scrolled: view.scrollY };
    if (target === thumb) return;
    // Beside the thumb, its middle comes to the pointer, and is dragged on from there.
    const at = (clientY - thumb.offsetHeight / 2 - top) / Math.max(1, way);
    from.scrolled = within(at) * range;
    scrollTo(from.scrolled);
  });
  on(bar, "pointermove", ({ clientY }) => {
    if (held)
      scrollTo(from.scrolled + ((clientY - from.y) / Math.max(1, way)) * range);
  });
  on(bar, "lostpointercapture", letGo);
  // The browser's own bar takes neither the focus nor the selection from the page.
  on(bar, "mousedown", (event) => event.preventDefault());

  return () => {
    listening.abort();
    held = false;
    hide();
    bar.removeAttribute("data-held");
    showNative(doc);
  };
}

/**
 * Puts `bar`, with `thumb` in it, in place of the browser's own bar for the window it stands in, where
 * the pointer that page is drawn for is a fine one; a finger keeps the system's. `area` is as
 * PageScrollbar takes it. Returns what takes it off again.
 */
export function replacePageScrollbar(
  bar: HTMLElement,
  thumb: HTMLElement,
  area: () => Element | null | undefined,
): () => void {
  const view = windowOf(bar);
  let stop: (() => void) | null = null;
  const settle = () => {
    const fine = finePointer(bar);
    if (fine === (stop !== null)) return;
    stop?.();
    stop = fine ? follow(bar, thumb, area) : null;
  };
  settle();
  const media =
    typeof view.matchMedia === "function"
      ? view.matchMedia(POINTER_FINE)
      : null;
  media?.addEventListener("change", settle);
  // A preview that forces the pointer, as `touch:` reads it.
  const forced =
    typeof view.MutationObserver === "undefined"
      ? null
      : new view.MutationObserver(settle);
  forced?.observe(bar.ownerDocument.documentElement, {
    attributes: true,
    attributeFilter: ["data-pointer"],
    subtree: true,
  });
  return () => {
    media?.removeEventListener("change", settle);
    forced?.disconnect();
    stop?.();
  };
}
