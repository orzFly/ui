import { bringsKeyboard, mayBeTyping } from "./keyboard.ts";
import {
  holdLayoutProbe,
  isCovered,
  layoutViewport,
  type Strip,
} from "./layout-viewport.ts";
import {
  isTakingWord,
  KEYBOARD_MS,
  noteWord,
  WORD_EVENTS,
} from "./open-word.ts";
import { isTouchWebKit } from "./platform.ts";

/** What `viewportStrips` finds of a window, each strip where `getBoundingClientRect` would say it is. */
export type ViewportStrips = {
  /** The layout viewport, which `fixed` and `sticky` edges stand on. */
  layout: Strip;
  /** What of it is in sight, less a keyboard and what the page is panned past. */
  shown: Strip;
  /**
   * What `scroll-padding` counts in from, as the browser scrolls something into sight: the layout
   * viewport, and on an iPhone the part of it in sight.
   */
  port: Strip;
};

/** How much of each document's layout viewport was out of sight, the last time Safari gave a height that can be. */
const covered = new WeakMap<Document, number>();

/** When a field that brings a keyboard last lost the focus, in each document that is followed. */
const left = new WeakMap<Document, number>();

/** Whether the keyboard has been told to go, and has not had the time to. */
const isLeaving = (doc: Document) =>
  performance.now() - (left.get(doc) ?? Number.NEGATIVE_INFINITY) < KEYBOARD_MS;

/** `insets`, and the layout viewport they are in from. */
function readViewport(view: Window) {
  const layout = layoutViewport(view);
  const vv = view.visualViewport;
  const none = { top: 0, bottom: 0 };
  if (vv == null || Math.abs(vv.scale - 1) > 0.01)
    return { layout, insets: none };
  const { pan } = layout;
  const height = layout.foot - layout.top;
  // A keyboard on its way out: the page is back where it was, and Safari still gives what the keyboard
  // took, first the pan and for longest the height. By then its numbers are those of one that is up
  // over a page it never moved, but that nothing is typed in any more (UI-758), nor is a word still to
  // come from the input method (UI-769).
  const isBack = (pan ?? vv.offsetTop) < 1;
  const isLate = pan !== null && vv.offsetTop - pan > 1;
  const { document: doc } = view;
  if (
    isBack &&
    (isLate || isLeaving(doc)) &&
    !mayBeTyping(doc) &&
    !isTakingWord(doc)
  )
    return { layout, insets: none };
  // Unfolded with its keyboard up, an iPhone gives a height under 0 until the page or the
  // keyboard moves again. How much was covered is nearest to what is.
  const isKnown = vv.height > 0;
  const room = isKnown
    ? Math.max(0, height - vv.height)
    : (covered.get(view.document) ?? 0);
  if (isKnown) covered.set(view.document, room);
  // The visual viewport can pan no further than to the layout one's foot. Past either end of the
  // page, Safari's bounce moves it too, with nowhere to go.
  const top = Math.min(Math.max(0, pan ?? vv.offsetTop), room);
  const least = Math.max(1, 1 / view.devicePixelRatio);
  const edge = (px: number) => (px < least ? 0 : Math.round(px));
  return { layout, insets: { top: edge(top), bottom: edge(room - top) } };
}

/**
 * How the visual viewport sits inside the layout viewport: the `--orz-vv-top` and
 * `--orz-vv-bottom` `useVisualViewportInsets` writes for the page's sticky edges.
 *
 * An on-screen keyboard shrinks only the visual viewport on iOS Safari (and on
 * Chrome for Android since 108): the layout viewport, which sticky edges stand
 * on, keeps its height, so a sticky `bottom: 0` lands behind the keyboard, and
 * dragging the page then pans the visual viewport down the layout one instead
 * of scrolling: the header slides off the top while a composer floats
 * mid-screen. iOS 26 ignores `interactive-widget=resizes-content`, so the
 * edges have to follow by hand.
 *
 * On Android `innerHeight` is the layout viewport's height, and stays. On an
 * iPhone it is not: it shrinks with the keyboard, by not quite as much, and
 * grows again as the page is dragged. So there the layout viewport is measured
 * (lib/layout-viewport.ts), from an element that stands in the document only
 * while something reads it, or for as long as a hook that follows it is mounted.
 *
 * A pinch zoom moves the visual viewport too, and there the sticky edges have
 * to stay where the page put them: both values are zero unless the scale is 1.
 *
 * An edge less than a pixel in, a CSS pixel or a device pixel, whichever is
 * more, is zero: no keyboard and no pan is that small. Firefox at a zoom that
 * is no whole number scrolls the visual viewport by fractions and the layout
 * viewport by whole device pixels, and the gap between the two, under a
 * device pixel, changes on every scroll: followed, it shook every sticky
 * edge on the page through the whole of it. An edge further in is rounded to
 * the nearest whole pixel, so the same gap rides a keyboard's edge, or a
 * pan's, without shaking it either.
 *
 * `view` is the window to read: a part in another window's document (a
 * frame) sits in that window's viewport.
 */
export function visualViewportInsets(view: Window = window): {
  top: number;
  bottom: number;
} {
  return readViewport(view).insets;
}

/**
 * Where `view`'s viewports are, for what places itself by `getBoundingClientRect`. Client
 * coordinates start at the top of the layout viewport, and on an iPhone at the top of what is in
 * sight, so with a keyboard up no arithmetic on `innerHeight` holds in both.
 */
export function viewportStrips(view: Window = window): ViewportStrips {
  const { layout, insets } = readViewport(view);
  const shown = {
    top: layout.top + insets.top,
    foot: layout.foot - insets.bottom,
  };
  return { layout, shown, port: isTouchWebKit() ? shown : layout };
}

/** How long after the window's new size Safari is given to lay `fixed` boxes out for it: 125 ms were seen. */
const RESIZED_MS = 300;

/**
 * Calls `read` whenever what `view` shows of its page may have changed, by a keyboard, a pan or a
 * window's new size, until the returned function is called.
 *
 * On an iPhone the page is moved as a keyboard comes and as it goes, and no event is sure to come
 * after it. So `read` is called each frame for a second there, once a field that brings a keyboard
 * takes the focus or loses it; and for a moment after the window changes its size under a keyboard
 * that is up, on its side or unfolded, as the page is laid out for it only then. With no keyboard
 * near, and nowhere else at all, does it ask for a frame, and a scroll of the page is never
 * listened to.
 */
export function followViewport(view: Window, read: () => void): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const vv = view.visualViewport;
  vv?.addEventListener("scroll", read, { signal });
  if (vv == null || !isTouchWebKit()) {
    vv?.addEventListener("resize", read, { signal });
    return () => controller.abort();
  }

  const letGo = holdLayoutProbe(view);
  let until = 0;
  let frame = 0;
  const follow = () => {
    read();
    // It may have been what `read` was waiting for.
    const isOn = !signal.aborted && performance.now() < until;
    frame = isOn ? view.requestAnimationFrame(follow) : 0;
  };
  const followFor = (ms: number) => {
    until = Math.max(until, performance.now() + ms);
    if (frame === 0) frame = view.requestAnimationFrame(follow);
  };
  const start = (event: Event) => {
    if (!bringsKeyboard(event.composedPath()[0])) return;
    if (event.type === "focusout") left.set(view.document, performance.now());
    else left.delete(view.document);
    followFor(KEYBOARD_MS);
  };
  const settle = () => {
    read();
    if (isCovered(view)) followFor(RESIZED_MS);
  };
  // Before `start`, whose first frame goes by it.
  for (const type of WORD_EVENTS)
    view.document.addEventListener(type, (e) => noteWord(view.document, e), {
      signal,
    });
  view.document.addEventListener("focusin", start, { signal });
  view.document.addEventListener("focusout", start, { signal });
  vv.addEventListener("resize", settle, { signal });
  view.addEventListener("resize", settle, { signal });
  // Back from another app, or from the page after this one, with no word of what has changed.
  view.addEventListener("pageshow", settle, { signal });
  view.document.addEventListener("visibilitychange", settle, { signal });
  if (isCovered(view)) followFor(RESIZED_MS);
  return () => {
    controller.abort();
    view.cancelAnimationFrame(frame);
    letGo();
  };
}
