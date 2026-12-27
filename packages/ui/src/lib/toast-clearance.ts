import { useLayoutEffect } from "react";
import { windowOf } from "./other-window.ts";

/**
 * Keeps the toasts off what is pressed at the foot of an open overlay (UI-632).
 *
 * The Toaster stands over every overlay, at the foot of the window, where a phone's menu has its last
 * rows and a dialog or a sheet its buttons: a toast lay on them until it left. Now the toasts move up
 * and stand over it: over a menu, a list or a popover whole, and a sheet from the bottom edge, and over
 * the row of buttons of a dialog or a side sheet, on the body, which scrolls. They go back down as it
 * closes. The overlay itself never moves: a row that did would slip from under the finger.
 *
 * Kept here rather than in the Toaster's own module, as toast-region.ts is, so no overlay brings sonner
 * into a bundle.
 */
const kept = new Set<HTMLElement>();
const watchers = new Set<() => void>();
const changed = () => {
  for (const watcher of watchers) watcher();
};

/** For what is not to be covered, while it is there: an overlay's surface, or its row of buttons. */
export function useKeepClear(element: HTMLElement | null): void {
  useLayoutEffect(() => {
    if (element === null) return;
    kept.add(element);
    changed();
    return () => {
      kept.delete(element);
      changed();
    };
  }, [element]);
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
  const off = [...kept].flatMap((element) => {
    // One on its way out is let go of already.
    if (
      element.ownerDocument !== list.ownerDocument ||
      element.closest('[data-state="closed"]') !== null
    )
      return [];
    const rect = element.getBoundingClientRect();
    return rect.height > 0 && rect.left < right && rect.right > left
      ? rect
      : [];
  });
  let bottom = foot;
  // Over one, it may stand on another: a menu open over the buttons of its dialog.
  for (let i = 0; i < off.length; i++) {
    const met = off.filter(
      (rect) => rect.top < bottom && rect.bottom > bottom - height,
    );
    if (met.length === 0) break;
    bottom = Math.min(...met.map(({ top }) => top)) - GAP;
  }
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
 * scroll or a keyboard, so it is looked at each frame until it is at rest.
 */
export function keepToastsClear(region: HTMLElement): () => void {
  const view = windowOf(region);
  let frame = 0;
  let still = 0;
  let last = "";
  const look = () => {
    view.cancelAnimationFrame(frame);
    frame = 0;
    const lists = [
      ...region.querySelectorAll<HTMLElement>(
        '[data-sonner-toaster][data-y-position="bottom"]',
      ),
    ];
    if (lists.length === 0) return;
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
  // Before the frame that first draws a new toast.
  const toasts = new view.MutationObserver(() => {
    still = 0;
    look();
  });
  toasts.observe(region, { childList: true, subtree: true });
  // Without one, in an old engine or a test's DOM, a menu that changes its size is not followed.
  const sizes = view.ResizeObserver ? new view.ResizeObserver(wake) : null;
  const watch = () => {
    sizes?.disconnect();
    for (const element of kept)
      if (element.ownerDocument === region.ownerDocument)
        sizes?.observe(element);
    wake();
  };
  watchers.add(watch);
  watch();
  const over = new AbortController();
  const { signal } = over;
  view.addEventListener("resize", wake, { signal });
  view.addEventListener("scroll", wake, {
    signal,
    capture: true,
    passive: true,
  });
  view.visualViewport?.addEventListener("resize", wake, { signal });
  region.addEventListener("mouseleave", wake, { signal });
  region.addEventListener("focusout", wake, { signal });
  return () => {
    over.abort();
    watchers.delete(watch);
    toasts.disconnect();
    sizes?.disconnect();
    view.cancelAnimationFrame(frame);
  };
}
