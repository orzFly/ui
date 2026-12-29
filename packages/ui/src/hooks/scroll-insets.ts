import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { holdLayoutProbe, isCovered } from "../lib/layout-viewport.ts";
import { isTakingWord, KEYBOARD_MS, noteWord } from "../lib/open-word.ts";
import { isElement } from "../lib/other-window.ts";
import { keepClear } from "../lib/toast-clearance.ts";
import { isOverlaid, isUnder } from "../lib/under-overlays.ts";
import { sel } from "../names/index.ts";
import {
  headerHidden,
  VIEWPORT_CHROME_EVENT,
  type ViewportStrips,
  viewportStrips,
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
/** How long the browser is given at least to scroll for what took the focus, and then a frame. */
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
 * What of `overlay` covers the page: itself, or, of a `StickyTitle`, whose box is of no height, the
 * bar that hangs below it. It is as tall while it does not show yet, and a jump is what shows it.
 */
function coveringPart(overlay: HTMLElement): HTMLElement {
  if (!overlay.matches(sel("orz-sticky-title"))) return overlay;
  return (
    overlay.querySelector<HTMLElement>(sel("orz-sticky-title-bar")) ?? overlay
  );
}

/** How far below `bar` the text goes out into its ground (css/shared/foot-fade.css), in pixels. */
function fadeBelow(bar: HTMLElement): number {
  return pixelsOf(getComputedStyle(bar).getPropertyValue("--orz-foot-fade"));
}

/** Input types with no caret. */
const CARETLESS =
  /^(?:button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/;

/** Whether the browser keeps a caret in `el` in sight as the reader types: a field's, an editor's, one in a frame. */
function holdsCaret(el: Element | null): el is HTMLElement {
  if (!isElement(el)) return false;
  if (el instanceof HTMLInputElement) return !CARETLESS.test(el.type);
  return (
    (el as HTMLElement).isContentEditable ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "IFRAME"
  );
}

/** The `overflow` of a box that scrolls what it holds, by script alone or not. */
const SCROLLS = /\b(?:auto|scroll|hidden|overlay)\b/;

/** Something pinned to the window, and the part of it a node there is seen by. */
interface Pin {
  el: HTMLElement;
  part: Element;
}

/**
 * What `node` is in that is pinned to the window, whether it lies over the text or stands beside
 * it, as a column of links does.
 *
 * A scroller within it brings what it holds into its own box, so that box is the part to be seen;
 * and what is `sticky` in a scroller is pinned to it, not to the window.
 */
function pinAround(node: Node): Pin | null {
  const own = isElement(node) ? node : node.parentElement;
  let pin: HTMLElement | null = null;
  let part: Element | null = own;
  const { body } = document;
  for (let el = own; el !== null && el !== body; el = el.parentElement) {
    const { position, overflowX, overflowY } = getComputedStyle(el);
    const scrolls = SCROLLS.test(`${overflowX} ${overflowY}`);
    if (scrolls && el !== own) {
      part = el;
      pin = null;
    }
    if (position === "sticky" || position === "fixed") pin = el;
    if (position === "fixed") break;
  }
  return pin === null || part === null ? null : { el: pin, part };
}

/**
 * Whether the part stands in the window with nothing over it. A pinned column may lie behind a
 * bar, or still be on its way in, and there the browser is right to scroll.
 */
function isInSight({ el, part }: Pin): boolean {
  const { left, top, width, height } = part.getBoundingClientRect();
  const { layout } = viewportStrips();
  const [x0, x1] = [
    Math.max(0, left),
    Math.min(window.innerWidth, left + width),
  ];
  const [y0, y1] = [
    Math.max(layout.top, top),
    Math.min(layout.foot, top + height),
  ];
  if (x0 >= x1 || y0 >= y1) return false;
  return el.contains(
    document.elementFromPoint?.((x0 + x1) / 2, (y0 + y1) / 2) ?? null,
  );
}

/**
 * The most the page's insets can be at its top and foot and leave `el`, pinned over it, out of
 * both, with the breathing room for what a control at its edge asks for around itself. One that is
 * `sticky` and further in for now is taken to stand at its own offset, where a scroll puts it.
 */
function roomBeside(el: HTMLElement): { top: number; bottom: number } {
  const { top, height } = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const { layout, port } = viewportStrips();
  // Its own offset is from the layout viewport's edge, `past` it into the port.
  const room = (now: number, offset: string, past: number) => {
    const stuck =
      style.position === "sticky"
        ? Number.parseFloat(offset) - past
        : Number.NaN;
    const least = Number.isFinite(stuck) ? Math.min(now, stuck) : now;
    return Math.max(0, Math.floor(least - BREATHING_ROOM));
  };
  return {
    top: room(top - port.top, style.top, port.top - layout.top),
    bottom: room(
      port.foot - top - height,
      style.bottom,
      layout.foot - port.foot,
    ),
  };
}

/**
 * Read back off `<html>` rather than passed down: the calls that land a target
 * sit deep inside components that know nothing about the page's overlays, and
 * `scroll-padding` is already the value the engine itself obeys.
 */
export function usableViewport(doc: Document = document): UsableViewport {
  // It gives way to a caret in an overlay, and to a focus on its way into one.
  if (doc === document) land();
  const view = doc.defaultView ?? window;
  const style = view.getComputedStyle(doc.documentElement);
  const { port } = viewportStrips(view);
  const top = port.top + pixelsOf(style.scrollPaddingTop);
  const foot = port.foot - pixelsOf(style.scrollPaddingBottom);
  return { top, height: foot - top };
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

/** An overlay's ref, or its ref with a `gap` where the page beside it is not to be read either. */
export type ScrollInsetOverlay =
  | RefObject<HTMLElement | null>
  | {
      ref: RefObject<HTMLElement | null>;
      /**
       * How far past the overlay's inner edge a target is kept, in pixels: the length of a fade the
       * app draws there, below an overlay at the top and above one at the bottom. It takes the place
       * of the 8 pixels kept below any overlay at the top, where it is more. Of several overlays at
       * one edge, the largest is kept, once, past them all.
       */
      gap: number;
    };

export type ScrollInsetSources = {
  /** Overlays pinned to the viewport's top edge, a fixed app header and a `StickyTitle` included. */
  top?: ReadonlyArray<ScrollInsetOverlay>;
  /** Those pinned to its bottom edge, which the toasts keep off as well. */
  bottom?: ReadonlyArray<ScrollInsetOverlay>;
};

type InsetEntry = Required<ScrollInsetSources>;

const elementOf = (overlay: ScrollInsetOverlay) =>
  ("ref" in overlay ? overlay.ref : overlay).current;

/**
 * Every mounted `useScrollInsets`'s overlays, measured and written as one.
 * `scroll-padding` is a single value on `<html>`, and two pages can be on
 * screen at once, a collection under a `ModalPage` and the item open over
 * it: each writing its own, whichever measured last won, and the first to
 * unmount took the other's padding off with its own.
 */
const entries = new Set<InsetEntry>();

/**
 * How far something reaches in over the window from its top and its foot, in pixels: from those of
 * the `port` of `viewportStrips`, as `scroll-padding` does.
 */
export type CoveredEdges = { top: number; bottom: number };

/** What a keyboard, and a page panned under it, cover by themselves. */
function keyboardIn({ shown, port }: ViewportStrips): CoveredEdges {
  return { top: shown.top - port.top, bottom: port.foot - shown.foot };
}

/** Where something lies over the window, and how far past its inner edge the window is covered too. */
type Band = { top: number; foot: number; past: number };

/**
 * Where along the stretch two boxes share to look for which is in front. More than the middle, as
 * a stylesheet's `scroll-padding` does not say how far across its bar runs.
 */
const ACROSS = [1 / 6, 1 / 2, 5 / 6];
/** How far in from an edge to look, past a rounded corner. */
const INWARD = 24;

/** The overlays declared at `edge` as they stand now, from the top of the window down. */
function barsAt(edge: "top" | "bottom") {
  return [...entries]
    .flatMap((entry) => entry[edge])
    .flatMap((overlay) => {
      const el = elementOf(overlay);
      const part = el && coveringPart(el);
      if (part === null || part.closest("[inert]") !== null) return [];
      const { top, height } = part.getBoundingClientRect();
      const gap = "gap" in overlay ? overlay.gap : 0;
      return { part, top, foot: top + height, gap };
    })
    .sort((a, b) => a.top - b.top);
}

/** How far in a keyboard and `bands`, each edge's from the top of the window down, reach now. */
function coveredBy(
  view: Window,
  bands: { top: Band[]; bottom: Band[] },
): CoveredEdges {
  const { shown, port } = viewportStrips(view);
  let { top, foot } = shown;
  const past = { top: 0, bottom: 0 };
  // Each stands on the one before, or floats a little off it.
  for (const band of bands.top)
    if (band.foot > top && band.top <= top + BREATHING_ROOM) {
      top = band.foot;
      past.top = Math.max(past.top, band.past);
    }
  for (const band of bands.bottom.toReversed())
    if (band.top < foot && band.foot >= foot - BREATHING_ROOM) {
      foot = band.top;
      past.bottom = Math.max(past.bottom, band.past);
    }
  return {
    top: top - port.top + past.top,
    bottom: port.foot - foot + past.bottom,
  };
}

/**
 * How far in from the window's top and foot a popup opened from `el` has to stand to be clear of
 * the bars `useScrollInsets` is told of, and of a keyboard. It reads the layout and writes nothing.
 *
 * Not `usableViewport`, which is where a landing comes to rest: that counts a title the jump will
 * show and a toolbar it will pin, and a popup kept off those would have no place beside a line in
 * plain sight. Nor is a bar in the way of what stands over it. Of one that the sheet `el` is in
 * partly hides, what still shows counts; one under a modal overlay that `el` is in, or that holds
 * `el` itself, does not. With none declared, the bars are as deep as the `scroll-padding` the page's
 * stylesheet gives.
 *
 * `behind` says that what `el` is pinned in was found behind a bar, so that a popup standing over
 * that bar after all would not be seen either.
 */
export function coveredFor(el: Element): CoveredEdges & { behind: boolean } {
  const doc = el.ownerDocument;
  const view = doc.defaultView ?? window;
  let behind = false;
  /** What `el` is pinned in, looked for once a bar is there to be hidden by it. */
  let known: { el: HTMLElement; box: DOMRect } | null | undefined;
  const surface = () => {
    if (known === undefined) {
      const pin = pinAround(el)?.el;
      known = pin ? { el: pin, box: pin.getBoundingClientRect() } : null;
    }
    return known;
  };
  /** What shows of a bar past the edge of that surface, where the surface is the one in front. */
  const shown = (
    edge: "top" | "bottom",
    band: Band,
    part?: HTMLElement,
  ): Band => {
    const over = surface();
    if (over === null) return band;
    const { top, height } = over.box;
    const foot = top + height;
    if (top >= band.foot || foot <= band.top) return band;
    // Only where the two meet: a bar may be narrower than what `el` is in, and at one side of it.
    const bar = part?.getBoundingClientRect();
    const from = Math.max(0, over.box.left, bar?.left ?? 0);
    const to = Math.min(
      view.innerWidth,
      over.box.left + over.box.width,
      bar ? bar.left + bar.width : view.innerWidth,
    );
    const first = Math.max(top, band.top);
    const last = Math.min(foot, band.foot);
    const inward = Math.min(INWARD, (last - first) / 2);
    const y = edge === "top" ? first + inward : last - inward;
    // Beside it, the bar lies over none of it.
    const hits =
      from < to
        ? ACROSS.map(
            (at) => doc.elementFromPoint?.(from + (to - from) * at, y) ?? null,
          )
        : [];
    behind ||= hits.some((hit) => hit !== null && !over.el.contains(hit));
    // A bar in the same box as `el`, an app's own shell, is in front of it all the same.
    if (hits.some((hit) => !over.el.contains(hit) || part?.contains(hit)))
      return band;
    return edge === "top"
      ? { ...band, foot: Math.max(band.top, top), past: 0 }
      : { ...band, top: Math.min(band.foot, foot), past: 0 };
  };
  const under = isUnder(el);
  // The bars are this window's own, and so is the `scroll-padding` written for them.
  if (doc !== document || entries.size === 0) {
    const strips = viewportStrips(view);
    if (!under && isOverlaid(doc)) return { ...keyboardIn(strips), behind };
    const style = view.getComputedStyle(doc.documentElement);
    const { port } = strips;
    const upper = {
      top: port.top,
      foot: port.top + pixelsOf(style.scrollPaddingTop),
      past: 0,
    };
    const lower = {
      top: port.foot - pixelsOf(style.scrollPaddingBottom),
      foot: port.foot,
      past: 0,
    };
    const covered = coveredBy(view, {
      top: upper.foot > upper.top ? [shown("top", upper)] : [],
      bottom: lower.top < lower.foot ? [shown("bottom", lower)] : [],
    });
    return { ...covered, behind };
  }
  const bands = (edge: "top" | "bottom") =>
    barsAt(edge)
      .filter(({ part }) => !part.contains(el) && (under || !isUnder(part)))
      .map(({ part, top, foot, gap }) => {
        const fade = edge === "top" ? fadeBelow(part) : 0;
        const past = Math.max(BREATHING_ROOM, gap, fade);
        return shown(edge, { top, foot, past }, part);
      });
  const covered = coveredBy(view, {
    top: bands("top"),
    bottom: bands("bottom"),
  });
  return { ...covered, behind };
}

let remeasure: () => void = () => {};
/** Has every overlay counted for a landing made in this turn, whatever holds the focus. */
let land: () => void = () => {};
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
  /** What the focus is on its way to, until the browser has scrolled for it. */
  let heading: Node | null = null;
  /**
   * Until when at most that is a field an iPhone's focus has left with a word of the input method open in it,
   * or just written in: Safari looks for the caret there once more, by the padding. With the padding back by
   * then it scrolled the page by what the caret stood under its edge, 48 px, for good (UI-778). It did so 31
   * and 123 ms after the field was let go of for the last time, so this waits for the keyboard to be gone, some
   * 465 ms, however soon the bar goes down: nothing on the page shows that it does.
   */
  let wordUntil = 0;
  /** Whether the reader has turned from the caret to a jump: pressed a button beside it, or Enter. */
  let jumping = false;
  /** What the last node asked of is pinned in, as it is asked again at every measure. */
  let known: { node: Node; pin: Pin | null } | null = null;
  /** What `node` is in that is in sight wherever the page stands, an overlay or not; none for one in the text. */
  const holderOf = (node: Node | null) => {
    if (node === null) return null;
    for (const { top, bottom } of entries)
      for (const overlay of [...top, ...bottom]) {
        const el = elementOf(overlay);
        if (el?.contains(node)) return el;
      }
    if (known?.node !== node) known = { node, pin: pinAround(node) };
    return known.pin !== null && isInSight(known.pin) ? known.pin.el : null;
  };
  /**
   * The overlays, and whatever else is pinned and in sight, with something in them that the
   * browser would scroll into sight: what the focus is on its way to, what a mouse is pressed on,
   * and the caret.
   *
   * It scrolls each into the strip the padding leaves, and what is in an overlay is in sight
   * wherever the page stands, rides along, and never gets there. Nor does what stands at the top
   * of a column beside the text, in a strip as wide as the window (UI-705). Chromium and WebKit ran the page
   * up by some hundred pixels at each Tab along a header (UI-695), and by some eighty at each
   * letter typed in the upper of two bars (UI-704), and every engine's autoscroll ran it to one
   * end of the document under a drag begun on an overlay's own text. So the padding ends short of
   * the overlay while one of these is in it. A button that merely has the focus is none of them:
   * nothing scrolls for it, and what it jumps to is to clear every overlay, its own among them.
   */
  const holders = () => {
    const typing =
      heading === null &&
      !jumping &&
      (pressed === null || holderOf(pressed) !== null) &&
      holdsCaret(document.activeElement);
    const caret = typing ? document.activeElement : null;
    return [heading, pressed, caret].flatMap((node) => holderOf(node) ?? []);
  };
  /**
   * The insets of what the overlays leave in sight now, to their very edges. A title that does not
   * show yet, a toolbar still on its way up the page, a fade: a landing keeps clear of each, and the
   * reader reads and selects the text there.
   */
  const uncovered = () => {
    const bands = (edge: "top" | "bottom") =>
      barsAt(edge).map((bar) => ({ ...bar, past: 0 }));
    return coveredBy(window, { top: bands("top"), bottom: bands("bottom") });
  };
  const forgetWord = () => {
    wordUntil = 0;
    heading = null;
  };
  /** Writes the padding: all of it `landing`, else as much as what the browser follows allows. */
  const measure = (landing = false) => {
    if (
      wordUntil !== 0 &&
      (performance.now() >= wordUntil || !isCovered(window))
    )
      forgetWord();
    const held = landing ? [] : holders();
    // An overlay two pages both declare, a shared header, covers once.
    const counted = new Set<HTMLElement>();
    const cover = (
      edge: "top" | "bottom",
      share: (el: HTMLElement) => number,
    ) => {
      let height = 0;
      let gap = 0;
      for (const entry of entries) {
        for (const overlay of entry[edge]) {
          const el = elementOf(overlay);
          if (el === null) continue;
          const part = coveringPart(el);
          watch(part);
          // The page a ModalPage holds still behind it is inert, and what
          // stands over that page covers nothing the window scrolls.
          if (el.closest("[inert]") !== null) continue;
          const own = share(part);
          // One that is not drawn, or is all behind the keyboard, has no edge.
          if (own > 0) {
            if ("gap" in overlay) gap = Math.max(gap, overlay.gap);
            if (edge === "top") gap = Math.max(gap, fadeBelow(part));
          }
          if (!counted.has(el)) height += own;
          counted.add(el);
        }
      }
      return { height, gap };
    };
    const overTop = cover("top", (el) => el.getBoundingClientRect().height);
    // A keyboard covers the layout viewport's bottom and can pan its top
    // out of view; sticky edges follow it, and so must the padding, or a
    // reveal would centre its target behind the keyboard. On an iPhone the
    // browser leaves both out of what it counts the padding from. A header
    // useAutoHideHeader has slid partly away covers that much less.
    const strips = viewportStrips();
    const keyboard = keyboardIn(strips);
    let topInset =
      Math.max(BREATHING_ROOM, overTop.gap) +
      keyboard.top +
      Math.max(0, overTop.height - headerHidden());
    const floor = strips.layout.foot - strips.shown.foot;
    const pinned = new Set<HTMLElement>();
    for (const { bottom } of entries)
      for (const overlay of bottom) {
        const el = elementOf(overlay);
        if (el !== null) pinned.add(el);
      }
    for (const [el, letGo] of clear)
      if (!pinned.has(el)) {
        clear.delete(el);
        letGo();
      }
    for (const el of pinned) if (!clear.has(el)) clear.set(el, keepClear(el));
    // A bottom overlay stands on that floor, as a composer riding the
    // keyboard does. One pinned lower, behind a keyboard it does not ride,
    // is partly covered already: only what shows above the floor adds.
    const overFoot = cover("bottom", (el) => {
      const below = Math.max(0, floor - (pinnedBottom(el) ?? floor));
      return Math.max(0, el.getBoundingClientRect().height - below);
    });
    let bottomInset = keyboard.bottom + overFoot.height + overFoot.gap;
    // A mouse is pressed on the page, and may be selecting. The browser takes a pointer in the
    // padding for one at the window's edge, and ran the page up from the first lines under a bar
    // (UI-719). Past the bars themselves it is right to.
    if (!landing && pressed !== null && held.length === 0) {
      const seen = uncovered();
      topInset = Math.min(topInset, seen.top);
      bottomInset = Math.min(bottomInset, seen.bottom);
    }
    for (const el of held) {
      const room = roomBeside(el);
      topInset = Math.min(topInset, room.top);
      bottomInset = Math.min(bottomInset, room.bottom);
    }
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
    // Any press is the reader's, who may be about to scroll.
    if (wordUntil !== 0) {
      forgetWord();
      measure();
    }
    if (event.pointerType === "touch" || event.button !== 0) return;
    pressed = event.target instanceof Node ? event.target : null;
    jumping = false;
    measure();
  };
  const release = () => {
    if (pressed === null) return;
    pressed = null;
    measure();
  };

  const again = () => measure();
  const jump = (now: boolean) => {
    if (jumping === now && (!now || heading === null)) return;
    jumping = now;
    // The press gave the focus as it went down, and the browser is done with it.
    if (now) forgetWord();
    measure();
  };
  // A press that leaves the caret where it is, on a button that keeps the
  // focus from moving or under a finger on iOS, is for what the button does.
  const click = ({ target }: MouseEvent) => {
    // No press is under way, though nothing may have told of its end: a scroll bar's has none.
    release();
    const active = document.activeElement;
    jump(
      !holdsCaret(active) ||
        !(target instanceof Node && active.contains(target)),
    );
  };
  // Enter puts nothing in a one-line field, and may well search from it.
  const type = (event: KeyboardEvent | InputEvent) => {
    // A pinned column may have come into sight since, or gone.
    if (known?.pin && known.node === document.activeElement) measure();
    const enter =
      "key" in event
        ? event.key === "Enter"
        : event.inputType === "insertLineBreak";
    jump(
      enter && !event.isComposing && event.target instanceof HTMLInputElement,
    );
  };
  let settled = 0;
  let drawn = 0;
  const unsettle = () => {
    window.clearTimeout(settled);
    window.cancelAnimationFrame(drawn);
  };
  /** Measures for a focus on its way to `to`, and for where it is once the browser has scrolled for it. */
  const follow = (to: Node | null) => {
    heading = to;
    jumping = false;
    measure();
    unsettle();
    // WebKit scrolls in the first frame after the focus, which a busy page may be long in coming
    // to, and in it after the callbacks.
    settled = window.setTimeout(() => {
      drawn = window.requestAnimationFrame(() => {
        const done = () => {
          forgetWord();
          measure();
        };
        settled = window.setTimeout(done, wordUntil && KEYBOARD_MS);
      });
    }, SCROLLED_MS);
  };
  // Chromium scrolls between this and `focusin`, WebKit a moment after both.
  const leave = (event: FocusEvent) => {
    const { target, relatedTarget } = event;
    const to = relatedTarget instanceof Node ? relatedTarget : null;
    // Who follows the keyboard keeps note of the words, and may hear of this after us.
    noteWord(document, event);
    const isForWord = to === null && isTakingWord(document);
    wordUntil = isForWord ? performance.now() + KEYBOARD_MS : 0;
    follow(isForWord ? (target as Node) : to);
  };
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
    wordUntil = 0;
    follow(target instanceof Node ? target : null);
    if (holderOf(heading) === null) return;
    if (from === null || !document.hasFocus()) return;
    if (window.scrollX === from.left && window.scrollY === from.top) return;
    window.scrollTo({ ...from, behavior: "instant" });
  };

  observer =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again);
  const letGoProbe = holdLayoutProbe(window);
  remeasure = again;
  land = () => {
    const before = last;
    measure(true);
    // The turn is over before the browser goes after the caret of a letter
    // typed in it.
    if (last !== before) queueMicrotask(again);
  };
  measure();
  // At another width what was pinned may not be.
  const resized = () => {
    known = null;
    measure();
  };
  window.addEventListener("resize", resized);
  window.addEventListener(VIEWPORT_CHROME_EVENT, again);
  // A keyboard opening resizes only the visual viewport, never the window.
  const vv = window.visualViewport;
  vv?.addEventListener("resize", again);
  vv?.addEventListener("scroll", again);
  document.addEventListener("focusin", arrive);
  document.addEventListener("focusout", leave);
  window.addEventListener("keydown", enter, true);
  window.addEventListener("keydown", type, true);
  window.addEventListener("beforeinput", type, true);
  window.addEventListener("click", click, true);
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
    window.removeEventListener("resize", resized);
    window.removeEventListener(VIEWPORT_CHROME_EVENT, again);
    vv?.removeEventListener("resize", again);
    vv?.removeEventListener("scroll", again);
    document.removeEventListener("focusin", arrive);
    document.removeEventListener("focusout", leave);
    window.removeEventListener("keydown", enter, true);
    window.removeEventListener("keydown", type, true);
    window.removeEventListener("beforeinput", type, true);
    window.removeEventListener("click", click, true);
    window.removeEventListener("blur", away);
    window.removeEventListener("scroll", away);
    window.removeEventListener("focus", forget);
    unsettle();
    window.clearTimeout(entering);
    window.removeEventListener("pointerdown", press, true);
    window.removeEventListener("pointerup", release, true);
    window.removeEventListener("pointercancel", release, true);
    window.removeEventListener("blur", release);
    observer?.disconnect();
    letGoProbe();
    for (const letGo of clear.values()) letGo();
    clear.clear();
    remeasure = () => {};
    land = () => {};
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
 * No overlay is added implicitly: a fixed header is one more ref in `top`, and
 * a `StickyTitle` another. Its bar counts before it shows as well, as the jump
 * is what shows it, and so does the stretch below it where the text fades out.
 * An app's own bar with such a stretch says how long it is, `{ ref, gap: 20 }`.
 * What an on-screen keyboard covers is counted on its own, from the visual
 * viewport: it is the floor a bottom overlay stands on. One pinned below that
 * floor by its own `bottom`, behind a keyboard it does not ride, adds only
 * what shows above it. The toasts keep off the bottom ones too. The landing
 * flash is `.anchor-flash` from `@orz/ui/tailwind.css` (or `page.css`).
 *
 * A control in an overlay is in sight wherever the page stands, so the focus
 * coming to one scrolls nothing, nor a caret in one, and to one on the page it
 * scrolls clear of them all. The same goes for a control in anything else
 * pinned to the window: a column beside the text covers none of it, and is not
 * to be declared. Text selected with a mouse right beside an overlay scrolls
 * nothing either, and a drag on past the overlay's edge does.
 *
 * What opens beside a caret in one of `@orz/ui-codemirror`'s editors, a completion list or the
 * paste options, keeps clear of the overlays as well.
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
