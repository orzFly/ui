import { type PointerEvent, useCallback, useEffect, useRef } from "react";

import {
  edgeScrollBy,
  scrollerEdges,
  tallScrollerOf,
} from "../lib/edge-scroll.ts";
import { isElement } from "../lib/other-window.ts";

/** Marks what a sweep may start on: a row's checkbox, or the label around it. */
export const SWEEP_START = "data-sweep-start";
/** Marks what a sweep paints as the pointer crosses it, a row, with its key as the value. */
export const SWEEP_KEY = "data-sweep-key";
/** Set on the element the handler is on from the press that starts a sweep to its release. */
const SWEEPING = "data-sweeping";

// Fine enough that a fast flick across 32px rows still lands in each one,
// coarse enough that a long one stays a handful of hit tests.
const STEP = 8;
const MAX_STEPS = 200;
/** How far the pointer goes from the press before an edge scrolls: a card's drag starts there. */
const START_PX = 4;
/** How long the pointer rests at either end before the sideways scroll, as a board's drag. */
const DWELL_MS = 250;

export type SweepSelectOptions<K> = {
  isSelected: (key: K) => boolean;
  /** Sets the rows crossed to `on`; `useSelection`'s `paint`. */
  paint: (keys: readonly K[], on: boolean) => void;
  /** A row's key from its `data-sweep-key`; leave it out where the keys are strings. */
  parse?: (raw: string) => K;
  /**
   * Whether a press at this point, on this element, starts a sweep. By default, a press on an
   * element marked `data-sweep-start`; a `Tree`'s box is drawn over an icon and is no element.
   */
  startsAt?: (target: Element, x: number, y: number) => boolean;
  /**
   * Also scroll the element the handler is on sideways, at its left and right ends once the
   * pointer has rested there, as a board's columns do. Default false.
   */
  scrollSideways?: boolean;
};

type Box = { left: number; top: number; right: number; bottom: number };
type Scrolled = { left: number; top: number };

/** What a scroller shows, inside its border, in the viewport's coordinates. */
function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  const left = r.left + el.clientLeft;
  const top = r.top + el.clientTop;
  return {
    left,
    top,
    right: left + el.clientWidth,
    bottom: top + el.clientHeight,
  };
}

/** The points from `(x0, y0)` to `(x1, y1)`, `STEP` apart, without the first. */
function* along(x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.min(
    MAX_STEPS,
    Math.max(1, Math.ceil(Math.hypot(dx, dy) / STEP)),
  );
  for (let i = 1; i <= steps; i++)
    yield [x0 + (dx * i) / steps, y0 + (dy * i) / steps] as const;
}

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

/**
 * Drag across checkboxes to select many rows: a press on a row's box that moves off it paints
 * every row the pointer crosses with the state opposite to the first box's, so starting on an
 * unchecked box adds and on a checked one removes; a row already so stays. Anywhere on a row
 * counts, under whatever covers it (a table's sticky header). A press that never leaves its box
 * stays an ordinary click, and a release anywhere in the first row after a sweep clicks nothing.
 * Near a scroller's top or foot the scroller under the last row crossed scrolls, or the page,
 * and every row the scroll carries under the pointer, or a wheel's, counts too.
 *
 * `Board`, `Tree`, `AttachmentList`, and a `Table` or `List` given a `selection`, sweep on their
 * own; this is for a view an app draws itself. Spread the handler on the element that holds the
 * rows, mark each row `data-sweep-key` and each box (or its label) `data-sweep-start`. That
 * element carries `data-sweeping` from the press to the release. Mouse and pen only: on touch
 * the same motion is a scroll. A press with Shift, Ctrl, ⌘ or Alt is left to the click it makes.
 */
export function useSweepSelect<K = string>(
  options: SweepSelectOptions<K>,
): { onPointerDownCapture: (event: PointerEvent<HTMLElement>) => void } {
  // Read when the pointer moves, long after the render that handed it in.
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const onPointerDownCapture = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === "touch" || event.button !== 0) return;
      if (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const root = event.currentTarget;
      const target = event.target as Element;
      const first = target.closest(`[${SWEEP_KEY}]`);
      const raw = first?.getAttribute(SWEEP_KEY);
      if (!first || raw == null || !root.contains(first)) return;
      const { startsAt, scrollSideways = false } = latest.current;
      if (startsAt) {
        if (!startsAt(target, event.clientX, event.clientY)) return;
      } else {
        const start = target.closest(`[${SWEEP_START}]`);
        if (!start || !root.contains(start)) return;
      }
      stop.current?.();

      const doc = root.ownerDocument;
      const win = doc.defaultView ?? window;
      const parse = (value: string) =>
        latest.current.parse ? latest.current.parse(value) : (value as K);
      const on = !latest.current.isSelected(parse(raw));
      const pointerId = event.pointerId;
      const crossed = new Set<string>([raw]);
      let swept = false;
      let x = event.clientX;
      let y = event.clientY;
      const pressX = x;
      const pressY = y;
      // Past START_PX from the press, so a hand steadying itself on the box scrolls nothing.
      let moved = false;
      // The scroller up and down is the one around the row the pointer last crossed.
      let last: Element = first;
      let frame: number | undefined;
      // When the pointer came to rest at either end, so passing by them scrolls nothing.
      let entered: number | undefined;
      // Where each scroller around the rows crossed stood, to tell how far a scroll took it.
      const scrolled = new Map<Element | Document, Scrolled>();
      const positionOf = (el: Element | Document): Scrolled =>
        el === doc
          ? { left: win.scrollX, top: win.scrollY }
          : {
              left: (el as Element).scrollLeft,
              top: (el as Element).scrollTop,
            };
      const remember = (el: Element) => {
        for (let up: Element | null = el; up; up = up.parentElement)
          if (!scrolled.has(up)) scrolled.set(up, positionOf(up));
      };
      remember(first);
      scrolled.set(doc, positionOf(doc));

      // Through whatever lies over the rows, as a sticky header or a pinned copy does. A DOM
      // with no layout, an app's tests', may have no hit testing at all.
      const rowAt = (px: number, py: number) => {
        for (const el of doc.elementsFromPoint?.(px, py) ?? []) {
          const row = el.closest(`[${SWEEP_KEY}]`);
          if (row && root.contains(row)) return row;
        }
        return null;
      };

      const visit = (points: Iterable<readonly [number, number]>) => {
        const fresh: string[] = [];
        for (const [px, py] of points) {
          const row = rowAt(px, py);
          const key = row?.getAttribute(SWEEP_KEY);
          if (!row || key == null) continue;
          last = row;
          if (crossed.has(key)) continue;
          crossed.add(key);
          fresh.push(key);
          remember(row);
        }
        if (fresh.length === 0) return;
        // The first box joins the sweep only once the pointer leaves it,
        // so a press that stays put is still the box's own click.
        if (!swept) fresh.unshift(raw);
        swept = true;
        win.getSelection()?.removeAllRanges();
        latest.current.paint(fresh.map(parse), on);
      };

      const step = (now: number) => {
        frame = undefined;
        let going = false;
        const scroller = tallScrollerOf(last.isConnected ? last : root);
        if (scroller) {
          const box = boxOf(scroller);
          // Only while the pointer is still over it across: one beside it, over another
          // column, is on its way elsewhere.
          const by =
            x >= box.left && x <= box.right
              ? edgeScrollBy(y, box.top, box.bottom)
              : 0;
          if (by !== 0) {
            const before = scroller.scrollTop;
            scroller.scrollTop += by;
            going ||= scroller.scrollTop !== before;
          }
        } else {
          const { top, bottom } = scrollerEdges(root, undefined);
          const by = edgeScrollBy(y, top, bottom);
          if (by !== 0) {
            const before = win.scrollY;
            win.scrollBy({ top: by, behavior: "instant" });
            going ||= win.scrollY !== before;
          }
        }
        if (scrollSideways) {
          const box = boxOf(root);
          const by = edgeScrollBy(x, box.left, box.right);
          const room =
            by < 0
              ? root.scrollLeft > 0
              : root.scrollLeft + root.clientWidth < root.scrollWidth - 1;
          if (by === 0 || !room) entered = undefined;
          else {
            entered ??= now;
            if (now - entered >= DWELL_MS) root.scrollLeft += by;
            going = true;
          }
        }
        if (going) frame = win.requestAnimationFrame(step);
      };

      const move = (e: globalThis.PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        visit(along(x, y, e.clientX, e.clientY));
        x = e.clientX;
        y = e.clientY;
        moved ||= Math.hypot(x - pressX, y - pressY) > START_PX;
        if (moved && frame === undefined)
          frame = win.requestAnimationFrame(step);
      };

      // A scroll, the edge's or a wheel's, carries rows under the pointer as a move does: the
      // content that stood under it before now runs from there to the pointer.
      const scroll = (e: Event) => {
        const target = e.target;
        const el = target === doc ? doc : isElement(target) ? target : null;
        if (!el) return;
        const before = scrolled.get(el);
        const now = positionOf(el);
        scrolled.set(el, now);
        if (!before) return;
        const dx = now.left - before.left;
        const dy = now.top - before.top;
        if (dx === 0 && dy === 0) return;
        const box =
          el !== doc
            ? boxOf(el as Element)
            : {
                left: 0,
                top: 0,
                right: win.innerWidth,
                bottom: win.innerHeight,
              };
        // The pointer sees what scrolls along its line: over the scroller across for a scroll
        // up or down, and past the edge it scrolls toward as if at that edge.
        if (dx === 0 && (x < box.left || x > box.right)) return;
        if (dy === 0 && (y < box.top || y > box.bottom)) return;
        const px = clamp(x, box.left, box.right - 1);
        const py = clamp(y, box.top, box.bottom - 1);
        const shown = function* () {
          for (const [qx, qy] of along(px - dx, py - dy, px, py))
            if (
              qx >= box.left &&
              qx < box.right &&
              qy >= box.top &&
              qy < box.bottom
            )
              yield [qx, qy] as const;
        };
        visit(shown());
      };

      // The press began on a box, so any text it would drag out is the
      // titles it passes, which nobody meant to copy; and a row that is a
      // link would drag its address out, which ends the pointer's events.
      const hold = (e: Event) => e.preventDefault();

      const end = (e: globalThis.PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        stop.current?.();
        // The browser clicks what the press and the release share: released
        // anywhere in the first row, the row itself, which may open its
        // item, or the box, which would flip back what the sweep painted.
        // Released in another row, it is no row.
        if (!swept || e.type !== "pointerup") return;
        const row = isElement(e.target)
          ? e.target.closest(`[${SWEEP_KEY}]`)
          : null;
        if (!row || row.getAttribute(SWEEP_KEY) !== raw) return;
        const swallow = (c: MouseEvent) => {
          c.preventDefault();
          c.stopPropagation();
        };
        win.addEventListener("click", swallow, {
          capture: true,
          once: true,
        });
        // The click follows its pointerup within the same input task; a
        // guard still up after that would eat the next deliberate click.
        setTimeout(
          () => win.removeEventListener("click", swallow, { capture: true }),
          0,
        );
      };

      win.addEventListener("pointermove", move);
      win.addEventListener("pointerup", end);
      win.addEventListener("pointercancel", end);
      doc.addEventListener("selectstart", hold);
      doc.addEventListener("dragstart", hold, true);
      doc.addEventListener("scroll", scroll, { capture: true, passive: true });
      root.setAttribute(SWEEPING, "");
      stop.current = () => {
        win.removeEventListener("pointermove", move);
        win.removeEventListener("pointerup", end);
        win.removeEventListener("pointercancel", end);
        doc.removeEventListener("selectstart", hold);
        doc.removeEventListener("dragstart", hold, true);
        doc.removeEventListener("scroll", scroll, { capture: true });
        if (frame !== undefined) win.cancelAnimationFrame(frame);
        root.removeAttribute(SWEEPING);
        stop.current = null;
      };
    },
    [],
  );

  return { onPointerDownCapture };
}
