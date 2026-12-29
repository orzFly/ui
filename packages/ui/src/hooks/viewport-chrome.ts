import { type RefObject, useEffect } from "react";
import { bringsKeyboard, mayBeTyping } from "../lib/keyboard.ts";
import {
  holdLayoutProbe,
  isCovered,
  layoutViewport,
  type Strip,
} from "../lib/layout-viewport.ts";
import { isTouchWebKit } from "../lib/platform.ts";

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

/** How long after the focus moves a keyboard is given to be there, or gone. */
const KEYBOARD_MS = 1000;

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
  // over a page it never moved, but that nothing is typed in any more (UI-758).
  const isBack = (pan ?? vv.offsetTop) < 1;
  const isLate = pan !== null && vv.offsetTop - pan > 1;
  const { document: doc } = view;
  if (isBack && (isLate || isLeaving(doc)) && !mayBeTyping(doc))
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
    frame = performance.now() < until ? view.requestAnimationFrame(follow) : 0;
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

/** Fired on `window` whenever the chrome offsets written change. */
export const VIEWPORT_CHROME_EVENT = "orz:viewport-chrome";

function announce() {
  window.dispatchEvent(new Event(VIEWPORT_CHROME_EVENT));
}

type ChromeVariable = "--orz-vv-top" | "--orz-vv-bottom" | "--orz-header-hide";

/**
 * Who reads each variable, the only elements it is written on. Inherited from
 * `<html>`, every write would have the engine work out the whole page's style
 * again, once a frame all through a keyboard pan or a header's slide; on its
 * readers, and stopped at their children by tailwind.css, it reaches a few.
 */
const READERS: Record<ChromeVariable, string> = {
  "--orz-vv-top": "[data-header-follow], [data-vv-follow]",
  "--orz-vv-bottom": "[data-vv-follow]",
  "--orz-header-hide": "[data-header-follow]",
};
const VARIABLES = Object.keys(READERS) as ChromeVariable[];
const MARKED = READERS["--orz-vv-top"];

/** Each variable's pixels, only while not 0: a reader falls back to 0 itself. */
const written = new Map<ChromeVariable, number>();
/** `useAutoHideHeader`'s header, which moves itself whether marked or not. */
let ownHeader: HTMLElement | null = null;
let follower: MutationObserver | null = null;

function reads(el: Element, name: ChromeVariable): boolean {
  return (
    el.matches(READERS[name]) ||
    (name === "--orz-header-hide" && el === ownHeader)
  );
}

function put(el: Element, name: ChromeVariable, px: number) {
  const { style } = el as HTMLElement;
  if (px === 0) style.removeProperty(name);
  else style.setProperty(name, `${px}px`);
}

/** Give `el` what its marks read now, and take off what they no longer do. */
function refresh(el: Element) {
  for (const name of VARIABLES)
    put(el, name, reads(el, name) ? (written.get(name) ?? 0) : 0);
}

// A reader that mounts, or is marked, while a value is out (a list's group
// heading arriving with the header slid away) would have none of it until the
// next write. With every value at 0 its fallback is right, so nothing watches.
function followMarks() {
  if (written.size === 0) {
    follower?.disconnect();
    follower = null;
    return;
  }
  if (follower !== null) return;
  follower = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") {
        refresh(record.target as Element);
        continue;
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(MARKED) || node === ownHeader) refresh(node);
        for (const each of node.querySelectorAll(MARKED)) refresh(each);
      }
    }
  });
  follower.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-header-follow", "data-vv-follow"],
  });
}

function write(name: ChromeVariable, px: number) {
  if ((written.get(name) ?? 0) === px) return;
  if (px === 0) written.delete(name);
  else written.set(name, px);
  const readers = new Set(document.querySelectorAll(READERS[name]));
  if (name === "--orz-header-hide" && ownHeader !== null)
    readers.add(ownHeader);
  for (const el of readers) put(el, name, px);
  followMarks();
}

/**
 * How many pixels of the header `useAutoHideHeader` has slid out of view, 0
 * where none is mounted and enabled. `useScrollInsets` takes it off the top
 * overlays, and an app's tests and scripts can read it without finding the
 * header.
 */
export function headerHidden(): number {
  return written.get("--orz-header-hide") ?? 0;
}

/** Mounted `useVisualViewportInsets`: the last one out takes its edges off. */
let viewportMounts = 0;

/**
 * Keep `--orz-vv-top` / `--orz-vv-bottom` current on the elements that read them.
 * Mount it once, at the app's root. A sticky edge marked `data-vv-follow`
 * rides the visual viewport with `top: var(--orz-vv-top, 0px)` or
 * `bottom: var(--orz-vv-bottom, 0px)`; one marked `data-header-follow` gets
 * `--orz-vv-top`. Only the marked element and its pseudo-elements read them:
 * tailwind.css stops them at its children, so each write restyles a few
 * elements rather than the page. `useScrollInsets` counts the keyboard
 * whether or not this is mounted.
 *
 * On an iPhone it reads the page each frame for a second as a field that
 * brings the keyboard takes the focus or loses it (`followViewport`), and
 * keeps the empty element it measures by beside `<body>` while it is mounted.
 */
export function useVisualViewportInsets(): void {
  useEffect(() => {
    if (window.visualViewport == null) return;
    viewportMounts += 1;
    let last = "";
    const publish = () => {
      const { top, bottom } = visualViewportInsets();
      const next = `${top}/${bottom}`;
      if (next === last) return;
      last = next;
      // The settling slide is the header's own: what a keyboard moves is moved with it.
      document.documentElement.removeAttribute("data-header-settling");
      write("--orz-vv-top", top);
      write("--orz-vv-bottom", bottom);
      announce();
    };
    // Held before the first read, which would put the probe there and take it away again.
    const stop = followViewport(window, publish);
    publish();
    return () => {
      stop();
      viewportMounts -= 1;
      if (viewportMounts > 0) return;
      write("--orz-vv-top", 0);
      write("--orz-vv-bottom", 0);
    };
  }, []);
}

/** Input that marks the scrolling which follows as the reader's own. */
const READER_INPUT = ["touchstart", "wheel", "keydown", "pointerdown"];

/** The settling transition's length in tailwind.css, plus a frame. */
const SETTLE_MS = 170;

/** How long after the reader's last input a scroll still counts as theirs. */
const READER_WINDOW_MS = 600;

/**
 * Slide a sticky header away while the reader scrolls down, and back as they
 * scroll up, the way Safari's own toolbar does — written as `--orz-header-hide`,
 * the number of pixels currently out of view, on the header and on every
 * element marked `data-header-follow`. Only while `enabled`: a phone, where a
 * header is a large share of the screen.
 *
 * The header moves itself: `top: calc(var(--orz-vv-top, 0px) -
 * var(--orz-header-hide, 0px))`. `data-header-follow` on it, and on anything
 * sticky riding under it, brings it the variables and the settling transition
 * in `@orz/ui/tailwind.css` (or `page.css`). Only a marked element and its pseudo-elements read
 * them. `useScrollInsets` takes
 * `headerHidden()` off its top overlays.
 *
 * Only the reader's own scrolling moves it: a landing or an anchor jump is
 * the page placing itself, and arriving to a vanished header would read as a
 * fault. Momentum keeps counting, because each scroll it produces renews the
 * window the touch opened.
 *
 * Once scrolling stops the header settles fully in or fully out, as Safari's
 * does; a header left half-cut reads as broken.
 *
 * While what has the focus in it shows a focus ring or a caret, a search box
 * the reader types in, the header stays, and comes back for one that takes
 * the focus: a finger on the page, or on the box's own suggestions, would
 * take away what is being typed in. A button a finger has pressed shows
 * neither, and holds nothing.
 *
 * `resetKey` brings the header back whenever it changes: an app shell that
 * mounts this once passes the route's path, so every new page arrives with
 * the header in view, as a full load would.
 */
export function useAutoHideHeader(
  headerRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  resetKey?: unknown,
): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `resetKey` only restarts it
  useEffect(() => {
    const header = headerRef.current;
    if (!enabled || header === null) return;
    const root = document.documentElement;
    ownHeader = header;
    const controller = new AbortController();
    const { signal } = controller;
    let hidden = 0;
    let lastY = window.scrollY;
    let readerUntil = Number.NEGATIVE_INFINITY;
    let touching = false;
    let settle: number | undefined;
    let settled: number | undefined;
    // Never while a finger is down: a drag that pauses is not a drag that
    // ended, and snapping under it would yank the header out of its hand.
    const settleSoon = () => {
      window.clearTimeout(settle);
      if (!touching) settle = window.setTimeout(snap, 120);
    };

    const publish = (next: number, animate: boolean) => {
      if (next === hidden) return;
      hidden = next;
      root.toggleAttribute("data-header-settling", animate);
      write("--orz-header-hide", hidden);
    };
    /** Whether the reader is at something in the header, which has to stay in sight. */
    const isInUse = () => {
      const active = document.activeElement;
      return (
        active !== null &&
        header.contains(active) &&
        active.matches(":focus-visible")
      );
    };
    const settleTo = (next: number) => {
      publish(next, true);
      // After the settling transition, not at its start: the scroll insets
      // measure where the header is, and mid-slide it is neither in nor out.
      window.clearTimeout(settled);
      settled = window.setTimeout(announce, SETTLE_MS);
    };
    const snap = () => {
      const height = header.offsetHeight;
      // Near the top there is no room to keep it hidden: what it covers is
      // the start of the page itself.
      const out = hidden > height / 2 && window.scrollY > height;
      settleTo(out && !isInUse() ? height : 0);
    };
    const onFocus = () => {
      if (hidden > 0 && isInUse()) settleTo(0);
    };
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      const now = performance.now();
      if (now > readerUntil) return;
      readerUntil = now + READER_WINDOW_MS;
      if (isInUse()) return;
      const height = header.offsetHeight;
      // Overscroll at either end bounces `scrollY` past the range; the bounce
      // is not the reader asking for the header.
      const max = root.scrollHeight - window.innerHeight;
      if (y < 0 || y > max) return;
      publish(
        Math.min(height, Math.max(0, hidden + dy), Math.max(0, y)),
        false,
      );
      settleSoon();
    };

    for (const type of READER_INPUT) {
      window.addEventListener(
        type,
        () => {
          readerUntil = performance.now() + READER_WINDOW_MS;
        },
        { capture: true, passive: true, signal },
      );
    }
    const options = { capture: true, passive: true, signal };
    window.addEventListener("touchstart", () => (touching = true), options);
    for (const type of ["touchend", "touchcancel"]) {
      window.addEventListener(
        type,
        () => {
          touching = false;
          settleSoon();
        },
        options,
      );
    }
    window.addEventListener("scroll", onScroll, { passive: true, signal });
    header.addEventListener("focusin", onFocus, { signal });
    return () => {
      controller.abort();
      window.clearTimeout(settle);
      window.clearTimeout(settled);
      write("--orz-header-hide", 0);
      ownHeader = null;
      root.removeAttribute("data-header-settling");
      announce();
    };
  }, [headerRef, enabled, resetKey]);
}

/**
 * A sticky `top` for a layer pinned `offset` pixels under the top of a header
 * that `useAutoHideHeader` moves: the header follows the visual viewport
 * (`--orz-vv-top`) and slides away (`--orz-header-hide`), and a layer that did not do
 * the same would open a strip between the two. Pair it with
 * `data-header-follow`: that is what writes the two variables on the layer,
 * and what has it settle on the header's own transition.
 */
export function belowHeader(offset: number): string {
  return `calc(${offset}px + var(--orz-vv-top, 0px) - var(--orz-header-hide, 0px))`;
}
