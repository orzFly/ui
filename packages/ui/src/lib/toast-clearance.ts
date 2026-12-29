import { useLayoutEffect } from "react";
import { viewportStrips } from "../hooks/viewport-chrome.ts";
import { sel } from "../names/index.ts";
import { holdLayoutProbe } from "./layout-viewport.ts";
import { windowOf } from "./other-window.ts";

/**
 * Keeps the toasts off what is pressed at the foot of the window: of an open overlay (UI-632), and of
 * the page (UI-692).
 *
 * The Toaster stands over every overlay, at the foot of the window, where a phone's menu has its last
 * rows and a dialog or a sheet its buttons, and a page the box a comment is written in: a toast lay on
 * them until it left. Now the toasts move up and stand over it: over a menu, a list or a popover whole,
 * and a sheet from the bottom edge, over the row of buttons of a dialog or a side sheet, on the body,
 * which scrolls, and over a bar the page has there. They go back down as it closes. The overlay itself
 * never moves: a row that did would slip from under the finger.
 *
 * A page's bar is known by itself where `useScrollInsets` is told of it, and a `SaveBar`'s is.
 *
 * Kept here rather than in the Toaster's own module, as toast-region.ts is, so no overlay brings sonner
 * into a bundle.
 */
/** Each with how many keep it: a bar may be told of twice. */
const kept = new Map<HTMLElement, number>();
const watchers = new Set<() => void>();
const changed = () => {
  for (const watcher of watchers) watcher();
};

/** Keeps the toasts off `element` until the returned function is called. */
export function keepClear(element: HTMLElement): () => void {
  kept.set(element, (kept.get(element) ?? 0) + 1);
  changed();
  return () => {
    const more = (kept.get(element) ?? 1) - 1;
    if (more > 0) kept.set(element, more);
    else kept.delete(element);
    changed();
  };
}

/** For what moves something kept clear with no event that says so: a dialog as a keyboard comes and goes. */
export function keptMoved(): void {
  if (kept.size > 0) changed();
}

/**
 * Keeps the toasts off `element` while it is there: an overlay's surface or its row of buttons, or a bar
 * a page holds to its foot, whose buttons a toast in the corner would lie on. For a bar that
 * `useScrollInsets` is not told of, as one in a box that scrolls by itself: the toasts keep off those it
 * is told of already. Null while there is none, so an element's state can be handed on as it is
 * (`const [bar, setBar] = useState<HTMLElement | null>(null)`, `ref={setBar}`).
 */
export function useKeepClear(element: HTMLElement | null): void {
  useLayoutEffect(
    () => (element === null ? undefined : keepClear(element)),
    [element],
  );
}

/** Between the toasts and what they stand over. */
const GAP = 12;
/** sonner's own, between two toasts, and what each one behind the first shows of itself. */
const STACK_GAP = 14;
/** sonner's stylesheet moves the list by `transform` alone, and beats every layer. */
const MOVES = "transform 0.4s ease, translate 0.2s ease";
/** How many frames in a row nothing has to move before it is taken to be at rest. */
const AT_REST = 10;

/**
 * How far up `style` puts the list. By `getPropertyValue`: an app's tests may run in a DOM whose styles
 * have no `translate` of their own, where reading it threw at every toast (UI-652).
 */
function liftIn(style: CSSStyleDeclaration): number {
  const [, y = "0"] = style.getPropertyValue("translate").split(" ");
  return -(Number.parseFloat(y) || 0);
}

/** How tall the toasts stand from the list's foot, the pointer off them. */
function heightOf(list: HTMLElement, toasts: HTMLElement[]): number {
  const [front] = toasts;
  if (!front) return 0;
  const spread =
    front.dataset.expanded === "true" && !list.matches(":hover, :focus-within");
  return spread
    ? toasts.reduce((sum, { offsetHeight }) => sum + offsetHeight, 0) +
        STACK_GAP * (toasts.length - 1)
    : front.offsetHeight + STACK_GAP * (toasts.length - 1);
}

/** What a dialog or a side sheet lays over the page, and over what was opened before it. */
const SCRIM = `:is(${sel("orz-dialog-overlay")}, ${sel("orz-sheet-overlay")})[data-state="open"]`;

/** How far up a list has to stand to be off all that is kept clear, and what that was read from. */
function liftOf(list: HTMLElement): number {
  const toasts = [
    ...list.querySelectorAll<HTMLElement>(
      '[data-sonner-toast][data-visible="true"]:not([data-removed="true"])',
    ),
  ].sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index));
  const [front] = toasts;
  if (!front) return 0;
  const box = list.getBoundingClientRect();
  // As it is drawn this moment, halfway through a move too.
  const foot = box.bottom + liftIn(getComputedStyle(list));
  const height = heightOf(list, toasts);
  const left = box.left + front.offsetLeft;
  const right = left + front.offsetWidth;
  const scrims = [...list.ownerDocument.querySelectorAll(SCRIM)];
  /** What can be pressed, and what a scrim lies over, which comes after it on the page. */
  const inReach: DOMRect[] = [];
  const behind: DOMRect[] = [];
  for (const element of kept.keys()) {
    // One on its way out is let go of already, and so is a page with another open over it.
    if (
      element.ownerDocument !== list.ownerDocument ||
      element.closest('[data-state="closed"], [inert]') !== null
    )
      continue;
    const rect = element.getBoundingClientRect();
    if (rect.height === 0 || rect.left >= right || rect.right <= left) continue;
    const isBehind = scrims.some(
      (scrim) =>
        scrim.compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_PRECEDING,
    );
    (isBehind ? behind : inReach).push(rect);
  }
  // Over the on-screen keyboard, which covers the window's foot and leaves its size alone.
  const { layout, shown } = viewportStrips(windowOf(list));
  const start =
    shown.foot < layout.foot ? Math.min(foot, shown.foot - GAP) : foot;
  /** From `start` up, past each of `off` in the way. */
  const climb = (off: DOMRect[]) => {
    let bottom = start;
    // Over one, it may stand on another: a menu open over the buttons of its dialog.
    for (let i = 0; i < off.length; i++) {
      const met = off.filter(
        (rect) => rect.top < bottom && rect.bottom > bottom - height,
      );
      if (met.length === 0) break;
      bottom = Math.min(...met.map(({ top }) => top)) - GAP;
    }
    return bottom;
  };
  // A bar behind a dialog cannot be pressed, and they keep off it only so as not to move as the dialog
  // opens and closes: not where that has them on something in front.
  const over = climb(behind);
  const bottom =
    climb([...inReach, ...behind]) === over ? over : climb(inReach);
  // As high as they go: over one as tall as the window there is no room.
  return Math.round(foot - Math.max(bottom, Math.min(foot, height)));
}

const placed = new WeakSet<HTMLElement>();

/** Puts a list where it should stand, and says where that is. */
function place(list: HTMLElement): number {
  const now = liftIn(list.style);
  const isNew = !placed.has(list);
  // Under the pointer, or with the focus in them, they stay: a press on Undo is on its way.
  if (!isNew && list.matches(":hover, :focus-within")) return now;
  const lift = liftOf(list);
  if (isNew) list.style.transition = "none";
  if (lift !== now)
    if (lift === 0) list.style.removeProperty("translate");
    else list.style.setProperty("translate", `0 ${-lift}px`);
  if (isNew) {
    // New ones come up where they stand, with no move there.
    placed.add(list);
    list.getBoundingClientRect();
  }
  const still = windowOf(list).matchMedia?.("(prefers-reduced-motion: reduce)");
  list.style.transition = still?.matches ? "none" : MOVES;
  return lift;
}

/**
 * For the `Toaster`: keeps the toasts in its region off what is to stay clear, until the returned
 * function is called. What it stands over is placed a moment after it opens, slides in, is moved by a
 * scroll or a keyboard, so it is looked at each frame until it is at rest. With no toast on the page
 * nothing is listened to: a page's bar is there all the time, and scrolls by for as long.
 */
export function keepToastsClear(region: HTMLElement): () => void {
  const view = windowOf(region);
  let frame = 0;
  let still = 0;
  let last = "";
  /** While there are toasts. */
  let listening: AbortController | null = null;
  let letGo = () => {};
  const look = () => {
    view.cancelAnimationFrame(frame);
    frame = 0;
    const lists = [
      ...region.querySelectorAll<HTMLElement>(
        '[data-sonner-toaster][data-y-position="bottom"]',
      ),
    ];
    if (lists.length === 0) {
      stop();
      return;
    }
    if (listening === null) listen();
    const now = lists.map(place).join();
    still = now === last ? still + 1 : 0;
    last = now;
    if (kept.size > 0 && still < AT_REST)
      frame = view.requestAnimationFrame(look);
  };
  const wake = () => {
    still = 0;
    if (frame === 0) frame = view.requestAnimationFrame(look);
  };
  // Without one, in an old engine or a test's DOM, a menu that changes its size is not followed.
  const sizes = view.ResizeObserver ? new view.ResizeObserver(wake) : null;
  const follow = () => {
    sizes?.disconnect();
    for (const element of kept.keys())
      if (element.ownerDocument === region.ownerDocument)
        sizes?.observe(element);
  };
  const watch = () => {
    follow();
    wake();
  };
  function listen() {
    listening = new AbortController();
    const { signal } = listening;
    letGo = holdLayoutProbe(view);
    watchers.add(watch);
    follow();
    view.addEventListener("resize", wake, { signal });
    view.addEventListener("scroll", wake, {
      signal,
      capture: true,
      passive: true,
    });
    for (const type of ["resize", "scroll"])
      view.visualViewport?.addEventListener(type, wake, { signal });
    region.addEventListener("mouseleave", wake, { signal });
    region.addEventListener("focusout", wake, { signal });
  }
  function stop() {
    listening?.abort();
    listening = null;
    letGo();
    letGo = () => {};
    watchers.delete(watch);
    sizes?.disconnect();
  }
  // Before the frame that first draws a new toast.
  const toasts = new view.MutationObserver(() => {
    still = 0;
    look();
  });
  toasts.observe(region, { childList: true, subtree: true });
  look();
  return () => {
    stop();
    toasts.disconnect();
    view.cancelAnimationFrame(frame);
  };
}
