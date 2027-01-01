import { type RefObject, useEffect } from "react";
import { holdFocusInPlace } from "../lib/focus-in-place.ts";
import {
  followViewport,
  visualViewportInsets,
} from "../lib/viewport-strips.ts";

export {
  followViewport,
  type ViewportStrips,
  viewportStrips,
  visualViewportInsets,
} from "../lib/viewport-strips.ts";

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
 * There it also keeps Safari from scrolling the page behind a field in such an
 * edge, or in one pinned near the top of the window, as that takes the focus
 * (`holdFocusInPlace`), and as the keyboard goes with a word of the input
 * method still open: the edges wait for Safari to write it in, and the field,
 * which Safari gives the focus back for that, is blurred again.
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
    const letFocusGo = holdFocusInPlace();
    publish();
    return () => {
      stop();
      letFocusGo();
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

/** How long the page has to have stood still for the header to settle. */
const STILL_MS = 120;

/**
 * The same with a finger down on a selection's handle, or down for all the page is told: dragged to the window's
 * edge it scrolls the page, and iOS 27.3 tells nothing of its being let go until the next tap (UI-803).
 */
const HANDLE_STILL_MS = 250;

/** How long after the reader's last input a scroll still counts as theirs. */
const READER_WINDOW_MS = 600;

/** The longest a scroll of `scrollPageBy` is taken to run. */
const PLACING_MS = 1000;

/** Until when the page is scrolling itself. */
let placing = Number.NEGATIVE_INFINITY;

/**
 * Scrolls `view`'s page by `top`, smoothly but for a reader who asked for less motion, as the page placing
 * itself: `useAutoHideHeader` leaves the header where it is, though the reader has just tapped what asked for
 * it. Under an iPhone's keyboard it goes on past the end of the page, by what the keyboard covers.
 */
export function scrollPageBy(top: number, view: Window = window): void {
  if (view === window) placing = performance.now() + PLACING_MS;
  const isStill = view.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  view.scrollBy({ top, behavior: isStill ? "instant" : "smooth" });
}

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
 * does; a header left half-cut reads as broken. Under a finger that scrolls it
 * waits for that to lift, and under one that drags a selection's handle only for
 * the page and the words to hold still.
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
    /** What a finger on the page is at. One on a selection's handle selects, and sends no `touchmove`. */
    let finger: "none" | "down" | "selecting" = "none";
    let settle: number | undefined;
    let settled: number | undefined;
    // Never while a finger that scrolls is down: a drag that pauses is not a
    // drag that ended, and snapping under it would yank the header out of its
    // hand. One that selects has no hold of the header.
    const settleSoon = () => {
      window.clearTimeout(settle);
      if (finger !== "down")
        settle = window.setTimeout(
          snap,
          finger === "none" ? STILL_MS : HANDLE_STILL_MS,
        );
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
      if (now > readerUntil || now < placing) return;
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
          // Typed meanwhile, a key scrolls nothing.
          if (type !== "keydown") placing = Number.NEGATIVE_INFINITY;
        },
        { capture: true, passive: true, signal },
      );
    }
    const options = { capture: true, passive: true, signal };
    window.addEventListener("touchstart", () => (finger = "down"), options);
    window.addEventListener(
      "touchmove",
      () => {
        const wasSelecting = finger === "selecting";
        // After a `touchend` too: iOS 27.3 tells of the one that left the
        // handle as the next comes down.
        finger = "down";
        if (wasSelecting) settleSoon();
      },
      options,
    );
    for (const type of ["touchend", "touchcancel"]) {
      window.addEventListener(
        type,
        () => {
          finger = "none";
          settleSoon();
        },
        options,
      );
    }
    document.addEventListener(
      "selectionchange",
      () => {
        if (finger === "none") return;
        finger = "selecting";
        if (hidden > 0) settleSoon();
      },
      { signal },
    );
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
