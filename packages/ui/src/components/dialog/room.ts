import { type RefObject, useCallback, useInsertionEffect, useRef } from "react";
import { finePointer } from "../../lib/fine-pointer.ts";
import { holdFocusInPlace, showFieldIn } from "../../lib/focus-in-place.ts";
import { bringsKeyboard } from "../../lib/keyboard.ts";
import { windowOf } from "../../lib/other-window.ts";
import { isTouchWebKit } from "../../lib/platform.ts";
import { keptMoved } from "../../lib/toast-clearance.ts";
import { followViewport, viewportStrips } from "../../lib/viewport-strips.ts";
import { sel } from "../../names/index.ts";

/** Where an overlay stands: in the middle of the window, or on an edge of it. */
type Place = "middle" | "top" | "right" | "bottom" | "left";

const BODY = `${sel("orz-dialog-body")}, ${sel("orz-sheet-body")}`;

/** The least a body is left to scroll in: a field and its label, with room round them. */
const LEAST = 96;

/** What the base files leave of what is in sight, over and under a dialog, and beside a sheet from an edge. */
const LEFT = { middle: 16, edge: 8 };

/**
 * Keeps an open dialog or sheet in what an on-screen keyboard leaves of the window (UI-777), as
 * menu-sheet/room.ts does a phone's menu. The keyboard shrinks only the visual viewport: a dialog in the
 * middle of the layout viewport has its lower half behind the keys, a sheet on its foot all but its title.
 * Safari showed a field that was tapped there by scrolling the page behind, and left it there for good; one
 * that had the focus as the dialog opened it did not show at all, nor does Chrome on Android.
 *
 * While one is up the surface is marked `data-over-keyboard`, and told how much of the window is out of sight
 * at its top and at its foot, `--orz-overlay-top` and `--orz-overlay-bottom`: css/dialog.base.css and
 * css/sheet.base.css place it by them. With no keyboard none of it is there. A size or a place of an app's
 * own that has it reach out of sight still gives way, by the surface's inline style.
 *
 * As it closes the surface keeps what it had: the focus goes back to the page then, and the keyboard with it.
 *
 * Returned is the surface's ref. What there is to be heard is heard before the surface is on the page, as
 * React gives an `autoFocus` in it before it hands the surface to anyone.
 */
export function useKeyboardRoom(
  open: boolean,
  place: Place,
  trigger: RefObject<Element | null> | undefined,
  /** What the overlay is portalled into, `<body>` when undefined. */
  into: Element | DocumentFragment | null | undefined,
): (surface: HTMLElement | null) => void {
  const surface = useRef<HTMLElement | null>(null);
  const look = useRef(() => {});
  useInsertionEffect(() => {
    // A mouse's window has no keyboard over it, and may have a scroll bar at its foot.
    if (!open || !(isTouchWebKit() || !finePointer(trigger?.current ?? null)))
      return;
    const view = windowOf(into);
    let last = "";
    let field: Element | null = null;
    let isOver = false;
    const read = () => {
      const el = surface.current;
      if (el === null || isOver) return;
      const { layout, shown } = viewportStrips(view);
      const now = `${shown.top - layout.top}/${layout.foot - shown.foot}/${layout.foot - layout.top}/${view.innerWidth}`;
      const { activeElement } = view.document;
      const isOther = activeElement !== field && bringsKeyboard(activeElement);
      if (isOther) field = activeElement;
      // Another field may be in another scroller, which has as little left.
      if (now === last && !(isOther && scrollersIn(el).some(isTight))) return;
      last = now;
      layOut(el, place, view, () => {
        last = "";
        read();
      });
    };
    look.current = () => {
      last = "";
      read();
    };
    const stop = followViewport(view, read);
    // Safari would scroll the page behind for a field, which rises with the surface.
    const letFocusGo = holdFocusInPlace(view.document);
    // Opened again before it had gone, with what it closed with.
    look.current();
    return () => {
      isOver = true;
      look.current = () => {};
      stop();
      letFocusGo();
    };
  }, [open, place, into, trigger]);
  return useCallback((el) => {
    surface.current = el;
    if (el !== null) look.current();
  }, []);
}

/**
 * What has a scroller in a column as tall as all it holds. The first does it, in every browser. A `min-height`
 * of `min-content` alone is the same as none on what scrolls in a flex column, by the specification and in
 * Safari 26 (RenderFlexibleBox::computeFlexItemMinMaxSizes): there the body was a slit over the buttons, its
 * field out of sight, while Safari 27 and Chrome went by it. It is for an app's own grid.
 */
const WHOLE = [
  ["flex", "none"],
  ["max-height", "none"],
  ["min-height", "min-content"],
] as const;

interface Fitted {
  /** What was written over in the inline style of the surface and of what is in it, the last first. */
  written: [HTMLElement, name: string, value: string][];
  /** What shows whole in the surface, that would have had next to nothing left to scroll in. */
  loose: HTMLElement | undefined;
}

/** For as long as a keyboard is up. */
const fitted = new WeakMap<Element, Fitted>();

/** Has `el` stand in what is in sight. `again` is called where that is to be looked at once more. */
function layOut(
  el: HTMLElement,
  place: Place,
  view: Window,
  again: () => void,
) {
  const { layout, shown } = viewportStrips(view);
  const isUp = layout.foot - layout.top - (shown.foot - shown.top) > 1;
  const before = fitted.get(el);
  if (!isUp && before === undefined) return;
  const scrollers = scrollersIn(el);
  const tops = [el, ...scrollers].map((at) => [at, at.scrollTop] as const);

  for (const [at, name, value] of before?.written ?? [])
    at.style.setProperty(name, value);
  fitted.delete(el);
  if (!isUp) {
    el.removeAttribute("data-over-keyboard");
    el.style.removeProperty("--orz-overlay-top");
    el.style.removeProperty("--orz-overlay-bottom");
  }
  const loose = isUp ? squeeze(el, place, view, scrollers, again) : undefined;

  // What the reader has come to is where it was, whichever of the two scrolls it now.
  for (const [at, top] of tops) at.scrollTop = top;
  const topOf = (at: HTMLElement) => tops.find(([of]) => of === at)?.[1] ?? 0;
  if (loose !== undefined && before?.loose === undefined)
    el.scrollTop = topOf(el) + topOf(loose);
  else if (loose === undefined && before?.loose !== undefined)
    before.loose.scrollTop = topOf(el) - before.loose.offsetTop;
  if (isUp) showFieldIn(el);
  keptMoved();
}

/** Lays `el` out in what is in sight, and says what shows whole in it for that. */
function squeeze(
  el: HTMLElement,
  place: Place,
  view: Window,
  scrollers: HTMLElement[],
  again: () => void,
): HTMLElement | undefined {
  const { layout, shown } = viewportStrips(view);
  const room = shown.foot - shown.top;
  el.removeAttribute("data-over-keyboard");
  const heights = scrollers.map((at) => at.clientHeight);

  const written: Fitted["written"] = [];
  const write = (at: HTMLElement, name: string, value: string) => {
    written.unshift([at, name, at.style.getPropertyValue(name)]);
    at.style.setProperty(name, value);
  };
  const isAtSide = place === "left" || place === "right";
  const setFoot = (px: number) =>
    el.style.setProperty("--orz-overlay-bottom", `${px}px`);
  el.style.setProperty("--orz-overlay-top", `${shown.top - layout.top}px`);
  setFoot(isAtSide ? 0 : layout.foot - shown.foot);
  el.setAttribute("data-over-keyboard", "");

  // As tall as the window, an app's own viewer or a sheet from the side, it takes all that is in sight.
  const isWhole = el.offsetHeight >= layout.foot - layout.top - 1;
  if (isAtSide && isWhole) setFoot(layout.foot - shown.foot);
  else {
    const most =
      room - (isWhole ? 0 : place === "middle" ? LEFT.middle : LEFT.edge);
    if (el.offsetHeight > most + 1) write(el, "max-height", `${most}px`);
    if (el.offsetHeight > most + 1) write(el, "min-height", "0");
    const off = outOfSight(el, shown, again);
    if (off !== 0) write(el, "translate", movedUp(el, off));
  }

  // With next to nothing left to scroll in, a phone on its side, what scrolls shows whole, and the surface
  // scrolls for all that is in it, its title and its buttons too.
  const loose = scrollers.find(
    (at, i) => isTight(at) && at.clientHeight < (heights[i] ?? 0) - 1,
  );
  let at: HTMLElement | null | undefined = loose;
  for (; at && at !== el; at = at.parentElement)
    for (const [name, value] of WHOLE) write(at, name, value);
  fitted.set(el, { written, loose });
  return loose;
}

/** Whether `at` has more to scroll to than it could show with a field in sight. */
const isTight = (at: HTMLElement) =>
  at.clientHeight < LEAST && at.scrollHeight > at.clientHeight + 1;

/** What scrolls in `el`, from the outside in: its body, or an app's own scroller round what has the focus. */
function scrollersIn(el: HTMLElement): HTMLElement[] {
  const found = [...el.querySelectorAll<HTMLElement>(BODY)];
  const { activeElement } = el.ownerDocument;
  if (activeElement === null || !el.contains(activeElement)) return found;
  let at = activeElement.parentElement;
  for (; at !== null && at !== el; at = at.parentElement)
    if (/^(?:auto|scroll)$/.test(getComputedStyle(at).overflowY))
      found.push(at);
  return [...new Set(found)].sort((a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );
}

/**
 * How far a surface that an app placed itself, a palette in the window's upper third, reaches out of sight:
 * under the foot of it, or, less than nothing, over its top. On its way in it is somewhere else for a moment,
 * and is looked at once it is there.
 */
function outOfSight(
  el: HTMLElement,
  shown: { top: number; foot: number },
  again: () => void,
): number {
  const { top, bottom } = el.getBoundingClientRect();
  const off = Math.min(top - shown.top, Math.max(0, bottom - shown.foot));
  if (Math.abs(off) <= 1) return 0;
  const motion = el
    .getAnimations?.()
    .find(({ playState }) => playState === "running");
  if (motion === undefined) return off;
  motion.finished.then(again, () => {});
  return 0;
}

/** The `translate` that has `el` stand `px` higher than its own does. */
function movedUp(el: HTMLElement, px: number): string {
  const { translate } = getComputedStyle(el);
  const [, x = "0px", y = "0px"] =
    /^(calc\(.*?\)|\S+)(?: (.+))?$/.exec(translate.replace("none", "")) ?? [];
  return `${x} calc(${y} - ${px}px)`;
}
