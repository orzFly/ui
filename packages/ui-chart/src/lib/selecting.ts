import { edgeScrollBy } from "@orz/ui/lib/edge-scroll";
import { windowOf } from "@orz/ui/lib/other-window";
import * as React from "react";
import type { Selection } from "./link.ts";
import { type KeyLayout, keyTarget, type Reading } from "./reading.tsx";
import { across, rowNearTime, type Span, sameSpan } from "./spans.ts";

/** How far a mouse goes before a press on a chart is a drag, as on a list's rows. */
const START_PX = 4;
/** How long a finger rests on a chart before it selects, as on a board's card. */
const HOLD_MS = 400;
/** How far a resting finger may wander meanwhile; past it, it reads as it goes, or scrolls. */
export const HOLD_SLOP_PX = 8;
/** How long a drag stays by either end of a scroller before that scrolls, as a board's does. */
const DWELL_MS = 250;

/** A point, or an event at one. */
export interface Point {
  clientX: number;
  clientY: number;
  target: EventTarget | null;
}

interface Press {
  /** Whether it selects by now, and is no click or tap any more. */
  dragging: boolean;
  touch: boolean;
  /** Ends it, and draws again what was selected before it. */
  callOff: () => void;
}

/** What a chart's inputs hand on, so the reader can select with them. */
export interface Selecting {
  /** Whether a press is selecting: it reads the rows it goes over itself. */
  dragging: () => boolean;
  /**
   * A press on a row, or by it, where a drag may begin but a click selects nothing: a mouse's or a
   * pen's, or a finger's on a chart it can select a stretch of.
   */
  press: (event: React.PointerEvent, row: number | null) => void;
  /** A click or a tap on a row, with Shift or without. Whether anything is selected after it. */
  tap: (row: number, extend: boolean) => boolean;
  /** Whether it took the key. */
  keyDown: (event: React.KeyboardEvent) => boolean;
  /** A key let go, or the focus gone. */
  settle: () => void;
  /** Whether it took an Escape: it calls a selection off, or clears it. */
  escape: () => boolean;
}

/**
 * How a reader selects a stretch of time on a chart, whole rows of it: a click or a tap selects a
 * row and the same again clears it, a drag selects the rows it goes over, Shift goes on from where
 * the last one began, by a click or by the keys, and Escape goes one step back. The app hears of it
 * once, as the press or the key is let go. `rowAt` finds the row under a point, `rowNear` the one
 * nearest to it off the plot too, and `scroller` what a drag to either end scrolls, with the ends
 * of what it shows.
 */
export function useSelecting<T extends HTMLElement>(options: {
  selection: Selection;
  spans: readonly Span[];
  layout: KeyLayout;
  reading: Reading;
  rowAt: (point: Point) => number | null;
  rowNear: (point: Point) => number | null;
  /** What the presses are made on. */
  ref: React.RefObject<T | null>;
  scroller?: () => { el: HTMLElement; left: number; right: number } | null;
}): Selecting | undefined {
  const { selection, ref } = options;
  const { selectable, link } = selection;
  // Read as the pointer moves, long after the draw that handed it in.
  const latest = React.useRef(options);
  latest.current = options;
  const press = React.useRef<Press | null>(null);
  /** Whether what is being selected is the keys', to be settled as one is let go. */
  const keyed = React.useRef(false);

  React.useEffect(
    () => () => {
      press.current?.callOff();
      if (keyed.current) link.drop();
    },
    [link],
  );

  // A finger that selects takes the page along no more, and what it rests on opens no menu.
  React.useEffect(() => {
    const el = ref.current;
    if (!selectable || !el) return;
    const move = (event: Event) => {
      if (press.current?.dragging) event.preventDefault();
    };
    const menu = (event: Event) => {
      if (press.current?.touch) event.preventDefault();
    };
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("contextmenu", menu);
    return () => {
      el.removeEventListener("touchmove", move);
      el.removeEventListener("contextmenu", menu);
    };
  }, [selectable, ref]);

  const [selecting] = React.useState((): Selecting => {
    const now = () => latest.current;
    const settle = (span: Span | null) => {
      keyed.current = false;
      const { link, me, selected } = now().selection;
      if (sameSpan(span, selected)) link.drop();
      else link.settle(span, me);
    };
    const pick = (from: Span, row: number) => {
      const { spans, selection } = now();
      const to = spans[row];
      const span = to && across(from, to);
      if (span) selection.link.draft(span);
    };

    const tap = (row: number, extend: boolean) => {
      const { selection, spans } = now();
      const { link, selected } = selection;
      const at = spans[row];
      if (at === undefined || at[0] === at[1]) return selected !== null;
      if (extend && selected) {
        const { anchor } = link;
        const began =
          anchor !== null && anchor >= selected[0] && anchor < selected[1]
            ? anchor
            : selected[0];
        const from = spans[rowNearTime(began, spans)] as Span;
        settle(across(from, at));
        return true;
      }
      if (sameSpan(selected, at)) {
        settle(null);
        return false;
      }
      link.anchor = at[0];
      settle(at);
      return true;
    };

    return {
      dragging: () => press.current?.dragging === true,
      tap,
      settle: () => {
        const { draft } = now().selection.link.state;
        if (keyed.current) settle(draft);
      },
      press: (event, row) => {
        if (row === null || press.current) return;
        if (!event.isPrimary || event.button !== 0) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const { pointerId, shiftKey } = event;
        const touch = event.pointerType === "touch";
        const via = touch ? "touch" : "pointer";
        const view = windowOf(event.currentTarget);
        const doc = view.document;
        const pressed = { x: event.clientX, y: event.clientY };
        const { link } = now().selection;
        const anchor = link.anchor;
        // The row the drag sets out from: a mouse's is the one it pressed, and a finger's the one it
        // is on as it selects, having rolled over a narrow bucket or two as it came to rest.
        let from: Span | undefined;
        let at: Point = event;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let frame: number | undefined;
        // When the drag came to either end, so one that passes by scrolls nothing.
        let rested: number | undefined;

        const follow = () => {
          const { rowNear, reading } = now();
          const near = rowNear(at);
          if (near === null || !from) return;
          pick(from, near);
          reading.read(near, via);
        };
        const step = (time: number) => {
          frame = undefined;
          const box = now().scroller?.();
          const by = box ? edgeScrollBy(at.clientX, box.left, box.right) : 0;
          if (!box || by === 0) {
            rested = undefined;
            return;
          }
          rested ??= time;
          if (time - rested >= DWELL_MS) {
            const before = box.el.scrollLeft;
            box.el.scrollLeft += by;
            // At its end: the next move looks again.
            if (box.el.scrollLeft === before) return;
            follow();
          }
          frame = view.requestAnimationFrame(step);
        };
        const begin = () => {
          const { spans, rowNear } = now();
          from = spans[(touch ? rowNear(at) : null) ?? row];
          if (!from) return;
          me.dragging = true;
          keyed.current = false;
          link.anchor = from[0];
          follow();
        };
        const move = (e: PointerEvent) => {
          if (e.pointerId !== pointerId) return;
          at = e;
          if (!me.dragging) {
            const far = Math.hypot(
              e.clientX - pressed.x,
              e.clientY - pressed.y,
            );
            if (touch) {
              if (far > HOLD_SLOP_PX) stop();
              return;
            }
            if (far <= START_PX) return;
            begin();
          } else follow();
          if (now().scroller) frame ??= view.requestAnimationFrame(step);
        };
        const up = (e: PointerEvent) => {
          if (e.pointerId !== pointerId) return;
          stop();
          const { reading, rowAt } = now();
          if (me.dragging) {
            settle(link.state.draft);
            if (!touch && rowAt(e) === null) reading.read(null, via);
          } else if (rowAt(event) !== null) {
            const on = touch ? (reading.index ?? row) : row;
            if (!tap(on, shiftKey) && touch) reading.read(null, via);
          }
        };
        const callOff = () => {
          stop();
          if (!me.dragging) return;
          link.anchor = anchor;
          link.drop();
        };
        const cancel = (e: PointerEvent) => {
          if (e.pointerId === pointerId) callOff();
        };
        // The focus may be anywhere while a mouse drags.
        const key = (e: KeyboardEvent) => {
          if (e.key !== "Escape" || !me.dragging) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          callOff();
        };
        // A wheel takes the rows from under the pointer as a move does.
        const scroll = () => {
          if (me.dragging) follow();
        };
        // The words past the chart, which a drag off it would select.
        const hold = (e: Event) => e.preventDefault();
        const stop = () => {
          clearTimeout(timer);
          if (frame !== undefined) view.cancelAnimationFrame(frame);
          view.removeEventListener("pointermove", move);
          view.removeEventListener("pointerup", up);
          view.removeEventListener("pointercancel", cancel);
          view.removeEventListener("keydown", key, true);
          doc.removeEventListener("scroll", scroll, true);
          doc.removeEventListener("selectstart", hold);
          press.current = null;
        };
        const me: Press = { dragging: false, touch, callOff };
        view.addEventListener("pointermove", move);
        view.addEventListener("pointerup", up);
        view.addEventListener("pointercancel", cancel);
        view.addEventListener("keydown", key, true);
        doc.addEventListener("scroll", scroll, {
          capture: true,
          passive: true,
        });
        doc.addEventListener("selectstart", hold);
        if (touch) timer = setTimeout(begin, HOLD_MS);
        press.current = me;
      },
      keyDown: (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return false;
        const { selection, spans, reading, layout } = now();
        const { index } = reading;
        const { link, selected } = selection;
        if (event.key === "Enter" || event.key === " ") {
          if (index === null) return false;
          event.preventDefault();
          if (!event.repeat) tap(index, event.shiftKey);
          return true;
        }
        if (!event.shiftKey) return false;
        const next = keyTarget(event.key, index, spans.length, layout);
        if (next === undefined) return false;
        event.preventDefault();
        // It goes on from where it began for as long as what is selected runs from there to the row
        // read; anything else selected or read in between, and it begins anew at that row.
        const read = spans[index ?? spans.length - 1] as Span;
        const began =
          link.anchor === null
            ? undefined
            : spans[rowNearTime(link.anchor, spans)];
        const from =
          began && sameSpan(across(began, read), link.state.draft ?? selected)
            ? began
            : read;
        link.anchor = from[0];
        keyed.current = true;
        pick(from, next);
        reading.read(next, "keys");
        return true;
      },
      escape: () => {
        const { selected, link } = now().selection;
        if (press.current) {
          press.current.callOff();
          return true;
        }
        if (keyed.current) {
          keyed.current = false;
          link.drop();
          return true;
        }
        if (selected === null) return false;
        settle(null);
        return true;
      },
    };
  });
  return selectable ? selecting : undefined;
}
