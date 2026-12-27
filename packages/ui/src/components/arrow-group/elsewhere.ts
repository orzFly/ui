import type * as React from "react";
import { isElement, otherDocument } from "../../lib/other-window.ts";

/**
 * A group the arrow keys walk (tabs, radios, toggles, a toolbar) in another
 * window's document. Radix gives the focus to one item after another until
 * this window's `document.activeElement` changes, which nothing there
 * changes: every move ran on to the last item, and Tab came in at it
 * (UI-623). These make the same moves in the group's own document.
 */

const ITEM = "[data-radix-collection-item]";
const CHOSEN =
  '[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"]';

// A group may stand in another, a strip of tabs on a toolbar: an item is the nearest one's.
const groups = new WeakSet<Element>();

/** For a group's `ref`: what stands in it is its own, not a group's around it. */
export function arrowGroup(group: HTMLElement | null): void {
  if (group !== null) groups.add(group);
}

function groupOf(item: Element): Element | null {
  let at = item.parentElement;
  while (at !== null && !groups.has(at)) at = at.parentElement;
  return at;
}

const itemsOf = (group: HTMLElement) =>
  [...group.querySelectorAll<HTMLElement>(ITEM)].filter(
    (item) =>
      groupOf(item) === group && !item.matches(":disabled, [data-disabled]"),
  );

/** Focuses the first of `candidates` that takes the focus, and returns it. */
function focusFirstOf(
  candidates: readonly HTMLElement[],
  preventScroll = false,
): HTMLElement | undefined {
  return candidates.find((candidate) => {
    candidate.focus({ preventScroll });
    return candidate.ownerDocument.activeElement === candidate;
  });
}

/**
 * For the focus Tab gives the group itself: goes on to its chosen item, else
 * the one the focus was last on, else its first. False in this window, where
 * Radix does it.
 */
export function enterElsewhere(group: HTMLElement): boolean {
  if (otherDocument(group) === null) return false;
  const items = itemsOf(group);
  const first = [CHOSEN, '[tabindex="0"]'].flatMap(
    (which) => items.find((item) => item.matches(which)) ?? [],
  );
  focusFirstOf([...first, ...items]);
  return true;
}

const ARROWS: Record<string, "x" | "y"> = {
  ArrowLeft: "x",
  ArrowRight: "x",
  ArrowUp: "y",
  ArrowDown: "y",
};

/** Where Radix has a key go from an item, in a group that runs `orientation`, right to left or not. */
function intentOf(
  key: string,
  orientation: string | null,
  rtl: boolean,
): "first" | "last" | "next" | "prev" | undefined {
  if (key === "Home" || key === "PageUp") return "first";
  if (key === "End" || key === "PageDown") return "last";
  const axis = ARROWS[key];
  if (axis === undefined) return undefined;
  if (orientation === "vertical" && axis === "x") return undefined;
  if (orientation === "horizontal" && axis === "y") return undefined;
  const forward =
    key === "ArrowDown" || key === (rtl ? "ArrowLeft" : "ArrowRight");
  return forward ? "next" : "prev";
}

/**
 * For the group's `onKeyDownCapture`: the arrow keys, Home, End, Page Up and
 * Down, on one of its items. In this window it does nothing, and Radix moves
 * the focus. `loop` is the group's own; `picks` that an arrow chooses the
 * item it goes to, as it does a radio, which Radix does on hearing the key in
 * this window alone.
 */
export function arrowsElsewhere(
  event: React.KeyboardEvent<HTMLElement>,
  { loop = true, picks = false }: { loop?: boolean; picks?: boolean } = {},
): void {
  const group = event.currentTarget;
  const { target, key } = event;
  if (otherDocument(group) === null || event.defaultPrevented) return;
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  if (!isElement(target) || !target.matches(ITEM) || groupOf(target) !== group)
    return;
  const rtl = target.closest("[dir]")?.getAttribute("dir") === "rtl";
  const intent = intentOf(key, target.getAttribute("data-orientation"), rtl);
  if (intent === undefined) return;
  event.preventDefault();
  let candidates = itemsOf(group);
  if (intent === "last" || intent === "prev") candidates.reverse();
  if (intent === "next" || intent === "prev") {
    const from = candidates.indexOf(target) + 1;
    candidates = loop
      ? [...candidates.slice(from), ...candidates.slice(0, from)]
      : candidates.slice(from);
  }
  const at = focusFirstOf(candidates);
  if (picks && key in ARROWS && at !== target) at?.click();
}
