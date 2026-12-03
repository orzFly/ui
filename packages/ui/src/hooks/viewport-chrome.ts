import { type RefObject, useEffect } from "react";

/**
 * How the visual viewport sits inside the layout viewport, published on
 * `<html>` as `--vv-top` and `--vv-bottom` for the page's sticky edges.
 *
 * An on-screen keyboard shrinks only the visual viewport on iOS Safari (and on
 * Chrome for Android since 108): `innerHeight` keeps its value, so a sticky
 * `bottom: 0` lands behind the keyboard, and dragging the page then pans the
 * visual viewport down the layout one instead of scrolling — the header slides
 * off the top while a composer floats mid-screen. iOS 26 ignores
 * `interactive-widget=resizes-content`, so the edges have to follow by hand.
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
  const vv = view.visualViewport;
  if (vv == null || Math.abs(vv.scale - 1) > 0.01) return { top: 0, bottom: 0 };
  const least = Math.max(1, 1 / view.devicePixelRatio);
  const edge = (px: number) => (px < least ? 0 : Math.round(px));
  return {
    top: edge(vv.offsetTop),
    bottom: edge(view.innerHeight - vv.height - vv.offsetTop),
  };
}

/** Fired on `window` whenever the published chrome offsets change. */
export const VIEWPORT_CHROME_EVENT = "orz:viewport-chrome";

function announce() {
  window.dispatchEvent(new Event(VIEWPORT_CHROME_EVENT));
}

/**
 * Keep `--vv-top` / `--vv-bottom` current. Mount it once, at the app's root;
 * a sticky edge then rides the visual viewport with
 * `top: var(--vv-top, 0px)` or `bottom: var(--vv-bottom, 0px)`, and
 * `useScrollInsets` counts the keyboard whether or not this is mounted.
 */
export function useVisualViewportInsets(): void {
  useEffect(() => {
    const vv = window.visualViewport;
    if (vv == null) return;
    const root = document.documentElement;
    let last = "";
    const publish = () => {
      const { top, bottom } = visualViewportInsets();
      const next = `${top}/${bottom}`;
      if (next === last) return;
      last = next;
      root.style.setProperty("--vv-top", `${top}px`);
      root.style.setProperty("--vv-bottom", `${bottom}px`);
      announce();
    };
    publish();
    vv.addEventListener("resize", publish);
    vv.addEventListener("scroll", publish);
    return () => {
      vv.removeEventListener("resize", publish);
      vv.removeEventListener("scroll", publish);
      root.style.removeProperty("--vv-top");
      root.style.removeProperty("--vv-bottom");
    };
  }, []);
}

/** Input that marks the scrolling which follows as the reader's own. */
const READER_INPUT = ["touchstart", "wheel", "keydown", "pointerdown"];

/** The settling transition's length in styles.css, plus a frame. */
const SETTLE_MS = 170;

/** How long after the reader's last input a scroll still counts as theirs. */
const READER_WINDOW_MS = 600;

/**
 * Slide a sticky header away while the reader scrolls down, and back as they
 * scroll up, the way Safari's own toolbar does — published on `<html>` as
 * `--header-hide`, the number of pixels currently out of view. Only while
 * `enabled`: a phone, where a header is a large share of the screen.
 *
 * The header moves itself: `top: calc(var(--vv-top, 0px) -
 * var(--header-hide, 0px))`, and `data-header-follow` on it, and on anything
 * sticky riding under it, for the settling transition in
 * `@orz/ui/styles.css`. `useScrollInsets` takes `--header-hide` off its top
 * overlays.
 *
 * Only the reader's own scrolling moves it: a landing or an anchor jump is
 * the page placing itself, and arriving to a vanished header would read as a
 * fault. Momentum keeps counting, because each scroll it produces renews the
 * window the touch opened.
 *
 * Once scrolling stops the header settles fully in or fully out, as Safari's
 * does; a header left half-cut reads as broken.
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
      root.style.setProperty("--header-hide", `${hidden}px`);
    };
    const snap = () => {
      const height = header.offsetHeight;
      // Near the top there is no room to keep it hidden: what it covers is
      // the start of the page itself.
      const out = hidden > height / 2 && window.scrollY > height;
      publish(out ? height : 0, true);
      // After the settling transition, not at its start: the scroll insets
      // measure where the header is, and mid-slide it is neither in nor out.
      window.clearTimeout(settled);
      settled = window.setTimeout(announce, SETTLE_MS);
    };
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      const now = performance.now();
      if (now > readerUntil) return;
      readerUntil = now + READER_WINDOW_MS;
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
    return () => {
      controller.abort();
      window.clearTimeout(settle);
      window.clearTimeout(settled);
      root.style.removeProperty("--header-hide");
      root.removeAttribute("data-header-settling");
      announce();
    };
  }, [headerRef, enabled, resetKey]);
}

/**
 * A sticky `top` for a layer pinned `offset` pixels under the top of a header
 * that `useAutoHideHeader` moves: the header follows the visual viewport
 * (`--vv-top`) and slides away (`--header-hide`), and a layer that did not do
 * the same would open a strip between the two. Pair it with
 * `data-header-follow`, so the layer settles on the header's own transition.
 */
export function belowHeader(offset: number): string {
  return `calc(${offset}px + var(--vv-top, 0px) - var(--header-hide, 0px))`;
}
