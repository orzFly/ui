import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { keepClear } from "../lib/toast-clearance.ts";
import {
  headerHidden,
  VIEWPORT_CHROME_EVENT,
  visualViewportInsets,
} from "./viewport-chrome.ts";

/** Page coordinates of the thing to be revealed. */
export type ScrollBlock = { top: number; height: number };

/** Viewport coordinates of the strip no overlay covers. */
export type UsableViewport = { top: number; height: number };

/**
 * `"auto"` centres a block that fits and tops-aligns one that does not;
 * `"start"` demands the top edge even when the block would fit, which is what
 * a file diff wants — its path header under the toolbar (T-190 §5).
 */
export type RevealMode = "auto" | "start";

/** Gap between an overlay's edge and whatever lands against it. */
const BREATHING_ROOM = 8;

/** How long after a key or the window's focus something on the page may still take it. */
const ENTERING_MS = 200;
/** By when the browser has scrolled for what took the focus: WebKit does so in a turn of its own. */
const SCROLLED_MS = 50;

/** Which `scrollIntoView` alignment reveals as much of `block` as it can. */
export function blockFor(
  block: ScrollBlock,
  usable: UsableViewport,
  mode: RevealMode = "auto",
): ScrollLogicalPosition {
  if (mode === "start") return "start";
  // Overlays can leave nothing over — a long draft in the composer takes the
  // strip past zero — and centring in a negative strip aims above its own top.
  if (usable.height <= 0) return "start";
  return block.height <= usable.height ? "center" : "start";
}

/**
 * Where the page comes to rest once `scrollIntoView` has placed `block`.
 * ↑↓ and the counter read this instead of performing the scroll, so the number
 * on screen cannot disagree with where the arrow lands (T-61).
 */
export function restingScrollY(
  block: ScrollBlock,
  usable: UsableViewport,
  mode: RevealMode = "auto",
): number {
  if (blockFor(block, usable, mode) === "start") return block.top - usable.top;
  return block.top + block.height / 2 - (usable.top + usable.height / 2);
}

/** `auto` and anything unparseable both mean "no overlay on that edge". */
function pixelsOf(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * How far above the window's foot `el` is pinned by its own `bottom`, or
 * null where it is not fixed or sticky there.
 */
function pinnedBottom(el: HTMLElement): number | null {
  const style = getComputedStyle(el);
  if (style.position !== "fixed" && style.position !== "sticky") return null;
  const bottom = Number.parseFloat(style.bottom);
  return Number.isFinite(bottom) ? bottom : null;
}

/**
 * Read back off `<html>` rather than passed down: the calls that land a target
 * sit deep inside components that know nothing about the page's overlays, and
 * `scroll-padding` is already the value the engine itself obeys.
 */
export function usableViewport(doc: Document = document): UsableViewport {
  // It gives way for a moment to a focus that goes into an overlay.
  if (doc === document) remeasure();
  const view = doc.defaultView ?? window;
  const style = view.getComputedStyle(doc.documentElement);
  const top = pixelsOf(style.scrollPaddingTop);
  const bottom = pixelsOf(style.scrollPaddingBottom);
  return { top, height: view.innerHeight - top - bottom };
}

/** One-shot highlight; restartable when the same target is revealed again. */
function flash(el: HTMLElement) {
  el.classList.remove("anchor-flash");
  // Reflow so removing+adding the class restarts the animation.
  void el.offsetWidth;
  el.classList.add("anchor-flash");
  el.addEventListener(
    "animationend",
    () => el.classList.remove("anchor-flash"),
    { once: true },
  );
}

/**
 * Open every closed `<details>` between `el` and the document root.
 *
 * A target inside a shut fold has no box at all, so `scrollIntoView` on it
 * does nothing and reports nothing.
 */
export function openEnclosingFolds(el: Element): void {
  for (let from = el.parentElement; from !== null; ) {
    const fold = from.closest("details:not([open])");
    if (fold === null) return;
    fold.setAttribute("open", "");
    from = fold.parentElement;
  }
}

/**
 * Bring `el` into the strip no overlay covers, and flash it. The one landing
 * out of which every anchor, ↑↓ step and per-file jump is served.
 */
export function revealBlock(
  el: HTMLElement,
  {
    mode = "auto",
    behavior,
    flash: highlight = true,
  }: {
    mode?: RevealMode;
    behavior?: ScrollBehavior;
    flash?: boolean;
  } = {},
): void {
  openEnclosingFolds(el);
  const rect = el.getBoundingClientRect();
  const block = blockFor(
    { top: rect.top + window.scrollY, height: rect.height },
    usableViewport(),
    mode,
  );
  el.scrollIntoView({ block, behavior });
  if (highlight) flash(el);
}

/**
 * The page's one hold. Two at once would each put the viewport back on its
 * own target at every resize, so a newer landing retires the older one.
 */
let held: { release: () => void; onEnd: boolean } | null = null;

/**
 * Whether an untouched reader is being held on a particular element, as
 * opposed to the end of the document or nothing at all. Following a new item
 * at the end should not take the reader off a target they were sent to.
 */
export function isHoldingTarget(): boolean {
  return held !== null && !held.onEnd;
}

/**
 * Let go of the page's hold, if there is one, before handing the window to
 * something else, as `ModalPage` does as it opens and closes: the hold would
 * put the window back on its own target the next time its page resized,
 * under whatever had the window by then.
 */
export function releaseHold(): void {
  held?.release();
}

/**
 * Run `place` again every time `container` resizes, until the reader's first
 * input. Returns the release, for when the landing stops mattering first.
 *
 * A landing is made against the page as it stands, and the page keeps
 * arriving after it: images, diffs, attachment lists, each pushing the target
 * away from where it was put. After the first input, re-placing would fight
 * the reader. There is no settle timeout: late content lands with unbounded
 * gaps, and a timer that fires inside one re-opens the race.
 *
 * Dragging the scrollbar counts as input: Chromium and Firefox both deliver
 * its `pointerdown` to `<html>`.
 */
function hold(
  container: Element,
  place: (release: () => void) => void,
  onEnd = false,
) {
  held?.release();
  if (typeof ResizeObserver === "undefined") return () => {}; // happy-dom
  const controller = new AbortController();
  const observer = new ResizeObserver(() => place(release));
  const release = () => {
    observer.disconnect();
    controller.abort();
    if (held?.release === release) held = null;
  };
  observer.observe(container);
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    window.addEventListener(type, release, {
      capture: true,
      passive: true,
      signal: controller.signal,
    });
  }
  held = { release, onEnd };
  return release;
}

/**
 * Hold `el` where `revealBlock` put it, re-revealing it without the flash
 * every time `container` resizes; see `hold`.
 */
export function holdRevealed(
  el: HTMLElement,
  container: Element,
  mode: RevealMode = "auto",
  behavior?: ScrollBehavior,
): () => void {
  return hold(container, (release) => {
    // Gone with a route change nobody touched the page for.
    if (!el.isConnected) release();
    else revealBlock(el, { mode, behavior, flash: false });
  });
}

/**
 * Bottom of the document, which sits below a sticky composer's in-flow spot.
 *
 * The largest offset there is, not `scrollHeight`: iOS Safari takes the
 * overshoot literally for a frame, parking the visual viewport a whole screen
 * past the end — one blank white frame on every landing.
 */
function scrollToEnd() {
  const root = document.documentElement;
  window.scrollTo(0, Math.max(0, root.scrollHeight - root.clientHeight));
}

/** Go to the end of the document and stay there; see `hold`. */
export function landAtBottom(): () => void {
  scrollToEnd();
  return hold(document.body, scrollToEnd, true);
}

/**
 * Keep the release of the last hold this component started, and call it on
 * unmount: a page left without input would otherwise go on being held.
 */
export function useOwnHold(): (release: () => void) => void {
  const own = useRef<() => void>(() => {});
  useEffect(() => () => own.current(), []);
  return useCallback((release: () => void) => {
    own.current();
    own.current = release;
  }, []);
}

export type ScrollInsetSources = {
  /** Overlays pinned to the viewport's top edge, a fixed app header included. */
  top?: ReadonlyArray<RefObject<HTMLElement | null>>;
  /** Those pinned to its bottom edge, which the toasts keep off as well. */
  bottom?: ReadonlyArray<RefObject<HTMLElement | null>>;
};

type InsetEntry = {
  top: ReadonlyArray<RefObject<HTMLElement | null>>;
  bottom: ReadonlyArray<RefObject<HTMLElement | null>>;
};

/**
 * Every mounted `useScrollInsets`'s overlays, measured and written as one.
 * `scroll-padding` is a single value on `<html>`, and two pages can be on
 * screen at once, a collection under a `ModalPage` and the item open over
 * it: each writing its own, whichever measured last won, and the first to
 * unmount took the other's padding off with its own.
 */
const entries = new Set<InsetEntry>();
let remeasure: () => void = () => {};
let uninstall: (() => void) | null = null;

function install(): () => void {
  const root = document.documentElement;
  const observed = new Set<Element>();
  let observer: ResizeObserver | null = null;
  let pressed: Node | null = null;
  let last = "";
  /** The bottom overlays the toasts are kept off, each with what lets go of it. */
  const clear = new Map<HTMLElement, () => void>();

  const watch = (el: Element) => {
    if (observed.has(el)) return;
    observed.add(el);
    observer?.observe(el);
  };
  /** `to`: what the focus is on its way to, where it is moving. */
  const measure = (to: Node | null = null) => {
    // A caret inside a sticky overlay always sits within that overlay's own
    // inset, and Chrome's caret reveal honours scroll-padding: it scrolled
    // the page on every typed character, the overlay riding along, so the
    // caret was never "revealed". Every engine's drag-select autoscroll
    // honours it too: a drag begun on an overlay's own text keeps the
    // pointer in that inset, and the page ran to one end of the document.
    // Nothing inside an overlay can be hidden behind it, so the one holding
    // focus or the press under way stops counting.
    const focused = to ?? document.activeElement;
    const extent = (el: HTMLElement) =>
      (focused !== null && el.contains(focused)) ||
      (pressed !== null && el.contains(pressed))
        ? 0
        : el.getBoundingClientRect().height;
    // An overlay two pages both declare, a shared header, covers once.
    const counted = new Set<HTMLElement>();
    const cover = (
      edge: "top" | "bottom",
      share: (el: HTMLElement) => number,
    ) => {
      let total = 0;
      for (const entry of entries) {
        for (const ref of entry[edge]) {
          const el = ref.current;
          if (el === null || counted.has(el)) continue;
          counted.add(el);
          watch(el);
          // The page a ModalPage holds still behind it is inert, and what
          // stands over that page covers nothing the window scrolls.
          if (el.closest("[inert]") === null) total += share(el);
        }
      }
      return total;
    };
    // Chromium and WebKit scroll what takes the focus into the strip the
    // padding leaves, a control in an overlay too, which is seen wherever the
    // page stands: the page ran some hundred pixels up at each Tab. While the focus is on
    // its way into one there is no padding on that edge, for one of several
    // stacked lies in the others' insets as well (UI-695).
    const intoOne = (edge: "top" | "bottom") =>
      to !== null &&
      [...entries].some((entry) =>
        entry[edge].some(({ current }) => current?.contains(to)),
      );
    const overlays = cover("top", extent);
    // A keyboard covers the layout viewport's bottom and can pan its top
    // out of view; sticky edges follow it, and so must the padding, or a
    // reveal would centre its target behind the keyboard. A header
    // useAutoHideHeader has slid partly away covers that much less.
    const edges = visualViewportInsets();
    const topInset = intoOne("top")
      ? 0
      : BREATHING_ROOM + edges.top + Math.max(0, overlays - headerHidden());
    const floor = edges.bottom;
    const pinned = new Set<HTMLElement>();
    for (const { bottom } of entries)
      for (const { current } of bottom)
        if (current !== null) pinned.add(current);
    for (const [el, letGo] of clear)
      if (!pinned.has(el)) {
        clear.delete(el);
        letGo();
      }
    for (const el of pinned) if (!clear.has(el)) clear.set(el, keepClear(el));
    // A bottom overlay stands on that floor, as a composer riding the
    // keyboard does. One pinned lower, behind a keyboard it does not ride,
    // is partly covered already: only what shows above the floor adds.
    const under = cover("bottom", (el) => {
      const below = Math.max(0, floor - (pinnedBottom(el) ?? floor));
      return Math.max(0, extent(el) - below);
    });
    const bottomInset = intoOne("bottom") ? 0 : floor + under;
    // It measures on every scroll of the visual viewport: a write of the
    // same padding would have the page's style worked out again for
    // nothing, all through the scroll. Written again where anything else
    // took it off.
    const next = `${topInset}/${bottomInset}`;
    if (next === last && root.style.scrollPaddingTop !== "") return;
    last = next;
    root.style.scrollPaddingTop = `${topInset}px`;
    root.style.scrollPaddingBottom = `${bottomInset}px`;
  };
  // Not a finger: iOS drags a selection handle with one touch pointerdown
  // and sends no pointerup or pointercancel after it, which would leave the
  // overlay uncounted until the next press. Nor a press of another button:
  // its context menu may keep the pointerup from the page.
  const press = (event: PointerEvent) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    pressed = event.target instanceof Node ? event.target : null;
    measure();
  };
  const release = () => {
    if (pressed === null) return;
    pressed = null;
    measure();
  };

  const again = () => measure();
  const isIn = (target: Node) =>
    [...entries].some(({ top, bottom }) =>
      [...top, ...bottom].some(({ current }) => current?.contains(target)),
    );
  let settled = 0;
  /** Measures for a focus on its way to `to`, and for where it is once the browser has scrolled for it. */
  const follow = (to: Node | null) => {
    measure(to);
    window.clearTimeout(settled);
    settled = window.setTimeout(again, SCROLLED_MS);
  };
  // Chromium scrolls between this and `focusin`, WebKit a moment after both.
  const leave = ({ relatedTarget }: FocusEvent) =>
    follow(relatedTarget instanceof Node ? relatedTarget : null);
  // With nothing focused nothing loses it, and Chromium scrolls by the
  // padding for all of them, on the way in from the browser's own bar before
  // the page hears of anything. Where it stood is noted as Tab goes down, and
  // for as long as the window is without the focus, and it is put back there
  // when it was for a control in an overlay.
  let stood: { left: number; top: number } | null = null;
  let entering = 0;
  const note = () => {
    window.clearTimeout(entering);
    stood = { left: window.scrollX, top: window.scrollY };
  };
  const forget = () => {
    window.clearTimeout(entering);
    entering = window.setTimeout(() => {
      stood = null;
    }, ENTERING_MS);
  };
  const enter = ({ key }: KeyboardEvent) => {
    const active = document.activeElement;
    if (key !== "Tab" || (active !== null && active !== document.body)) return;
    note();
    forget();
  };
  const away = () => {
    if (!document.hasFocus()) note();
  };
  const arrive = ({ target }: FocusEvent) => {
    const from = stood;
    stood = null;
    if (!(target instanceof Node) || !isIn(target)) {
      measure();
      return;
    }
    follow(target);
    if (from === null || !document.hasFocus()) return;
    if (window.scrollX === from.left && window.scrollY === from.top) return;
    window.scrollTo({ ...from, behavior: "instant" });
  };

  observer =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again);
  remeasure = again;
  measure();
  window.addEventListener("resize", again);
  window.addEventListener(VIEWPORT_CHROME_EVENT, again);
  // A keyboard opening resizes only the visual viewport, never the window.
  const vv = window.visualViewport;
  vv?.addEventListener("resize", again);
  vv?.addEventListener("scroll", again);
  document.addEventListener("focusin", arrive);
  document.addEventListener("focusout", leave);
  window.addEventListener("keydown", enter, true);
  away();
  window.addEventListener("blur", away);
  window.addEventListener("scroll", away, { passive: true });
  window.addEventListener("focus", forget);
  const pointer = { capture: true, passive: true };
  window.addEventListener("pointerdown", press, pointer);
  window.addEventListener("pointerup", release, pointer);
  window.addEventListener("pointercancel", release, pointer);
  // A press held while the window loses focus (switching apps, a native
  // dialog) ends with its pointerup delivered elsewhere, and until the next
  // press any reveal could park its target behind the overlay.
  window.addEventListener("blur", release);
  return () => {
    window.removeEventListener("resize", again);
    window.removeEventListener(VIEWPORT_CHROME_EVENT, again);
    vv?.removeEventListener("resize", again);
    vv?.removeEventListener("scroll", again);
    document.removeEventListener("focusin", arrive);
    document.removeEventListener("focusout", leave);
    window.removeEventListener("keydown", enter, true);
    window.removeEventListener("blur", away);
    window.removeEventListener("scroll", away);
    window.removeEventListener("focus", forget);
    window.clearTimeout(settled);
    window.clearTimeout(entering);
    window.removeEventListener("pointerdown", press, true);
    window.removeEventListener("pointerup", release, true);
    window.removeEventListener("pointercancel", release, true);
    window.removeEventListener("blur", release);
    observer?.disconnect();
    for (const letGo of clear.values()) letGo();
    clear.clear();
    remeasure = () => {};
    root.style.removeProperty("scroll-padding-top");
    root.style.removeProperty("scroll-padding-bottom");
  };
}

/** Counts `entry` until the returned function is called; the last one out takes the padding off. */
function register(entry: InsetEntry): () => void {
  entries.add(entry);
  if (uninstall === null) uninstall = install();
  else remeasure();
  return () => {
    entries.delete(entry);
    if (entries.size > 0) {
      remeasure();
      return;
    }
    uninstall?.();
    uninstall = null;
  };
}

/**
 * Declare this page's overlays, so every `scrollIntoView` on it lands clear of
 * them.
 *
 * `useLayoutEffect`, not `useEffect`: an anchor that scrolls from a passive
 * effect in a child runs before any passive effect here, and a one-shot guard
 * there never offers a second chance. Layout effects run ahead of the whole
 * passive pass, so the insets are always in place first.
 *
 * The elements are measured directly rather than through `useElementHeight`,
 * whose state holds a fallback for one commit — 56 against a real 93 on a
 * narrow screen, exactly across the frame a hard refresh lands in.
 *
 * No overlay is added implicitly: a fixed header is one more ref in `top`.
 * What an on-screen keyboard covers is counted on its own, from the visual
 * viewport: it is the floor a bottom overlay stands on. One pinned below that
 * floor by its own `bottom`, behind a keyboard it does not ride, adds only
 * what shows above it. The toasts keep off the bottom ones too. The landing
 * flash is `.anchor-flash` from `@orz/ui/tailwind.css` (or `page.css`).
 *
 * A control in an overlay is in sight wherever the page stands, so the focus
 * coming to one scrolls nothing, and to one on the page scrolls it clear of
 * them all.
 *
 * Any number may be mounted at once, each page declaring its own: the padding
 * sums what all of them declare, an element declared twice counted once, and
 * one inside an `inert` part (the page a `ModalPage` covers) not at all.
 *
 * The padding is written inline on `<html>`, over any the page's stylesheet
 * gives it, from the first mount to the last unmount. Give that one in
 * lengths: one written with `var()` has Chromium restyle the whole page each
 * time the inline padding goes on or comes off.
 */
export function useScrollInsets({
  top = [],
  bottom = [],
}: ScrollInsetSources): void {
  const entry = useRef<InsetEntry>({ top, bottom });

  useLayoutEffect(() => register(entry.current), []);

  // An overlay that mounts later — a composer opening, one arriving with the
  // data it belongs to — had a null ref when the effect above ran, and nothing
  // observes an element that does not exist yet.
  useLayoutEffect(() => {
    entry.current.top = top;
    entry.current.bottom = bottom;
    remeasure();
  });
}
