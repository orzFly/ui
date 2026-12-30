import { type RefObject, useInsertionEffect, useLayoutEffect } from "react";
import { usableViewport } from "../../hooks/scroll-insets.ts";
import { scrollPageBy } from "../../hooks/viewport-chrome.ts";
import { finePointer } from "../../lib/fine-pointer.ts";
import { holdFocusInPlace, showFieldIn } from "../../lib/focus-in-place.ts";
import { bringsKeyboard, focusedIn } from "../../lib/keyboard.ts";
import { windowOf } from "../../lib/other-window.ts";
import { isPinned, isWithin } from "../../lib/pinned.ts";
import { isTouchWebKit } from "../../lib/platform.ts";
import {
  followViewport,
  type ViewportStrips,
  viewportStrips,
} from "../../lib/viewport-strips.ts";
import { giveWay, WrittenOver } from "../dialog/gives-way.ts";

/** Between the popover and the edge of what is in sight, as Radix keeps by `collisionPadding`. */
const EDGE = 8;

/** The least a popover is left beside its trigger: a field and its label, with room round them. */
const LEAST = 96;

/** How Radix tells a popover the room on its side of the trigger, which its height goes by, and a caller's own. */
const ROOM = "--radix-popover-content-available-height";

type Strip = ViewportStrips["shown"];

/**
 * Has a popover on a phone show over the on-screen keyboard with its trigger, or its field at the least
 * (UI-779). Radix gives the first field in one the focus with `preventScroll`, as the popover is not placed
 * yet, and neither Safari nor Chrome on Android scrolls to a field given it so: one that opened low stayed
 * behind the keys. For a finger Safari scrolls once, by where the field was then, and a tall popover that
 * Radix makes shorter for the keyboard after that has it somewhere else.
 *
 * So Safari is told to leave the page (lib/focus-in-place.ts), and what the popover is placed against
 * decides. In the page, it is the page that is scrolled, once for each time a keyboard comes, and not where
 * the reader has scrolled it meanwhile. Pinned to the window, a bar at its foot, it goes nowhere by that. The
 * popover comes up over the keys by itself then, and is no taller than what they leave; so it does where the
 * page has not that far to go, and on a phone on its side, where its trigger beside it would leave it no room.
 * It lies over the trigger then, if it has to.
 * Either way it is placed by Radix still, again as anything moves, and only what
 * is left to do is written on it.
 */
export function useOverKeyboard(
  surface: HTMLElement | null,
  active: boolean,
  anchor: RefObject<Element | null> | undefined,
  trigger: RefObject<Element | null> | undefined,
): void {
  // Before React gives an `autoFocus`, as a dialog does (dialog/room.ts).
  useInsertionEffect(() => (active ? holdFocusInPlace() : undefined), [active]);
  useLayoutEffect(() => {
    const wrapper = surface?.parentElement;
    if (!active || !surface || !wrapper) return;
    const against = anchor?.current ?? trigger?.current ?? null;
    if (!isTouchWebKit() && finePointer(against)) return;
    const view = windowOf(surface);
    const written = new WrittenOver();
    let isOver = false;
    /** Where the page stood before the keyboard was up. */
    let from = view.scrollY;
    /** Whether the page has had its scroll for this keyboard, or needs none. */
    let isSettled = false;
    let isHeld = false;
    let last = "";
    let frame = 0;

    const read = () => {
      if (isOver) return;
      const { layout, shown } = viewportStrips(view);
      if (layout.foot - layout.top - (shown.foot - shown.top) <= 1) {
        from = view.scrollY;
        isSettled = false;
        isHeld = false;
        last = "";
        written.undo();
        return;
      }
      const field = focusedIn(surface.ownerDocument);
      const isTyped = bringsKeyboard(field) && isWithin(surface, field);
      const now = `${isTyped}/${shown.top}/${shown.foot}/${wrapper.style.cssText}`;
      if (now === last) return;
      last = now;
      if (!isTyped) return;
      if (!isSettled) {
        settle();
        return;
      }
      written.undo();
      if (isHeld) {
        const strip = { top: shown.top + EDGE, foot: shown.foot - EDGE };
        const most = strip.foot - strip.top;
        giveRoom(surface, most, written);
        giveWay(surface, most, strip, written.write, readAgain);
      }
      showFieldIn(surface);
    };
    const readAgain = () => {
      last = "";
      read();
    };
    /**
     * Once Radix has it where it is to be: it may turn the popover over the trigger for the keyboard, or make it
     * shorter, some frames one after another, and have all of it in sight.
     */
    const settle = () => {
      if (frame !== 0) return;
      let was = "";
      const look = () => {
        // Over the window until it is known how tall it is.
        const isPlaced = surface.style.animation !== "none";
        const now = `${isPlaced}/${wrapper.style.cssText}/${surface.offsetHeight}`;
        if (now !== was || !isPlaced) {
          was = now;
          frame = view.requestAnimationFrame(look);
          return;
        }
        frame = 0;
        isSettled = true;
        const { shown } = viewportStrips(view);
        const isLeft = Math.abs(view.scrollY - from) > 1;
        const way =
          against === null || isPinned(against)
            ? null
            : isLeft
              ? 0
              : wayTo(surface, against, shown);
        isHeld = way === null || (!isTouchWebKit() && way > leftToScroll(view));
        if (!isHeld && way !== null && Math.abs(way) >= 1)
          scrollPageBy(way, view);
        readAgain();
      };
      frame = view.requestAnimationFrame(look);
    };
    const stop = followViewport(view, read);
    // As Radix places it again, for a scroll, a new size, or a bar that rides the keys.
    const placed = new view.MutationObserver(read);
    placed.observe(wrapper, { attributes: true, attributeFilter: ["style"] });
    read();
    return () => {
      isOver = true;
      view.cancelAnimationFrame(frame);
      placed.disconnect();
      stop();
    };
  }, [surface, active, anchor, trigger]);
}

/**
 * Has `surface` as tall as all of what is in sight where Radix left it next to nothing: between the window's
 * upper edge and a trigger in a pinned bar there were 43 of 90 pixels, and its button was cut off (UI-784). It
 * is the room that is told anew, so a height of the caller's own still holds.
 */
function giveRoom(
  surface: HTMLElement,
  most: number,
  written: WrittenOver,
): void {
  const beside = surface.offsetHeight;
  written.write(surface, ROOM, `${most}px`);
  if (beside >= Math.min(surface.offsetHeight, LEAST)) written.undo();
}

/**
 * How far the page has to go for `surface` to show with `against`, by the page's own bars; null where that
 * would leave the popover no room, a phone on its side.
 */
function wayTo(
  surface: HTMLElement,
  against: Element,
  shown: Strip,
): number | null {
  const usable = usableViewport(surface.ownerDocument);
  const top = Math.max(shown.top, usable.top);
  const foot = Math.min(shown.foot, usable.top + usable.height);
  const box = surface.getBoundingClientRect();
  const from = against.getBoundingClientRect();
  const isCut = surface.scrollHeight > surface.clientHeight + 1;
  const isIn =
    Math.min(box.top, from.top) >= top &&
    Math.max(box.bottom, from.bottom) <= foot;
  if (isIn && !isCut) return 0;
  // As tall as it would be with room for all of it.
  const tall = box.height + surface.scrollHeight - surface.clientHeight;
  const isOver = box.top < from.top;
  const gap = isOver ? from.top - box.bottom : box.top - from.bottom;
  const all = tall + gap + from.height;
  const spare = foot - top - all;
  // Both, midway, as Safari has a field; or all the room there is under the trigger.
  if (spare < 2 * EDGE)
    return foot - top - from.height - 3 * EDGE < Math.min(tall, LEAST)
      ? null
      : from.top - top - EDGE;
  return from.top - (isOver ? tall + gap : 0) - top - spare / 2;
}

/** How far down the page can still be scrolled. */
function leftToScroll({ document: doc, scrollY }: Window): number {
  const { scrollHeight, clientHeight } = doc.scrollingElement ?? doc.body;
  return scrollHeight - clientHeight - scrollY;
}
