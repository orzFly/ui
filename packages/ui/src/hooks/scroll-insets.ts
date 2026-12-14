import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import {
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
 * How tall the foot of a frame round the window (`Pane purpose="viewport"`)
 * is, 0 where there is none. The room the frame keeps under the page is its
 * foot's `--viewport-gap`, worked out to pixels at the window's breakpoint
 * and in the style it wears.
 */
function frameFoot(): number {
  const frame = document.querySelector(
    '[data-slot="pane"][data-purpose="viewport"]',
  );
  return frame === null ? 0 : pixelsOf(getComputedStyle(frame).paddingBottom);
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

  const watch = (el: Element) => {
    if (observed.has(el)) return;
    observed.add(el);
    observer?.observe(el);
  };
  const measure = () => {
    // A caret inside a sticky overlay always sits within that overlay's own
    // inset, and Chrome's caret reveal honours scroll-padding: it scrolled
    // the page on every typed character, the overlay riding along, so the
    // caret was never "revealed". Every engine's drag-select autoscroll
    // honours it too: a drag begun on an overlay's own text keeps the
    // pointer in that inset, and the page ran to one end of the document.
    // Nothing inside an overlay can be hidden behind it, so the one holding
    // focus or the press under way stops counting.
    const focused = document.activeElement;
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
    const overlays = cover("top", extent);
    // A keyboard covers the layout viewport's bottom and can pan its top
    // out of view; sticky edges follow it, and so must the padding, or a
    // reveal would centre its target behind the keyboard. A header
    // useAutoHideHeader has slid partly away covers that much less.
    const edges = visualViewportInsets();
    const slid = pixelsOf(root.style.getPropertyValue("--header-hide"));
    const topInset = BREATHING_ROOM + edges.top + Math.max(0, overlays - slid);
    // The padding written here replaces the frame's own from styles.css, so
    // the frame's foot is counted here too. A keyboard open over it hides
    // it, and the two cover the window's foot as the taller of them.
    const floor = Math.max(edges.bottom, frameFoot());
    // A bottom overlay stands on that floor, as a composer riding the
    // keyboard does. One pinned lower, `bottom: 0` under a frame's foot or
    // behind a keyboard it does not ride, is partly covered already: only
    // what shows above the floor adds.
    const bottomInset =
      floor +
      cover("bottom", (el) => {
        const under = Math.max(0, floor - (pinnedBottom(el) ?? floor));
        return Math.max(0, extent(el) - under);
      });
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

  observer =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
  remeasure = measure;
  measure();
  window.addEventListener("resize", measure);
  window.addEventListener(VIEWPORT_CHROME_EVENT, measure);
  // A keyboard opening resizes only the visual viewport, never the window.
  const vv = window.visualViewport;
  vv?.addEventListener("resize", measure);
  vv?.addEventListener("scroll", measure);
  document.addEventListener("focusin", measure);
  document.addEventListener("focusout", measure);
  const pointer = { capture: true, passive: true };
  window.addEventListener("pointerdown", press, pointer);
  window.addEventListener("pointerup", release, pointer);
  window.addEventListener("pointercancel", release, pointer);
  // A press held while the window loses focus (switching apps, a native
  // dialog) ends with its pointerup delivered elsewhere, and until the next
  // press any reveal could park its target behind the overlay.
  window.addEventListener("blur", release);
  return () => {
    window.removeEventListener("resize", measure);
    window.removeEventListener(VIEWPORT_CHROME_EVENT, measure);
    vv?.removeEventListener("resize", measure);
    vv?.removeEventListener("scroll", measure);
    document.removeEventListener("focusin", measure);
    document.removeEventListener("focusout", measure);
    window.removeEventListener("pointerdown", press, true);
    window.removeEventListener("pointerup", release, true);
    window.removeEventListener("pointercancel", release, true);
    window.removeEventListener("blur", release);
    observer?.disconnect();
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
 * viewport, and so is the foot of a frame round the window
 * (`Pane purpose="viewport"`), which the keyboard hides while it is open:
 * the taller of the two is the floor a bottom overlay stands on. One pinned
 * below that floor by its own `bottom`, a sticky `bottom: 0` in a frame, adds
 * only what shows above it. The landing flash is `.anchor-flash` from
 * `@orz/ui/styles.css`.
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
