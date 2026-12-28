import { isShadowRoot, windowOf } from "../../lib/other-window.ts";

/** A box as the browser reports it; along the line, only the two ends are read. */
export interface Box {
  left: number;
  right: number;
  top: number;
  width: number;
  height: number;
}

/** One line's piece of a chip, from the mark after it: how far on along the line, how far down. */
export interface Piece {
  start: number;
  top: number;
  width: number;
  height: number;
}

export interface Placement {
  /** Line by line; the action stands at the end of the last. */
  pieces: Piece[];
  /** No room for the action past the chip: it stands over the chip's own end. */
  tucked: boolean;
}

/** How far a chip's ground reaches past it (link-chip.css). */
const REACH = 4;

/**
 * Where a chip's pieces stand, from the empty `mark` after it, which their ground and the action are
 * placed from. Not from the mark's own place in the line: with no width, it may be put at the head
 * of the line after the chip's. `null` for a chip with no box.
 */
export function place({
  pieces,
  mark,
  action,
  within,
  rtl,
}: {
  pieces: readonly Box[];
  mark: Box;
  /** The action's width. */
  action: number;
  /** What a reader can see of the line without scrolling. */
  within: { left: number; right: number };
  rtl: boolean;
}): Placement | null {
  const drawn = pieces.filter(({ width, height }) => width > 0 && height > 0);
  const last = drawn.at(-1);
  if (last === undefined) return null;
  const needed = action + REACH;
  return {
    pieces: drawn.map((piece) => ({
      start: rtl ? mark.right - piece.right : piece.left - mark.left,
      top: piece.top - mark.top,
      width: piece.width,
      height: piece.height,
    })),
    tucked: rtl
      ? last.left - needed < within.left
      : last.right + needed > within.right,
  };
}

/** Whether two placements draw the same, so a chip pointed at again renders nothing. */
export function samePlacement(a: Placement | null, b: Placement | null) {
  if (a === null || b === null) return a === b;
  return (
    a.tucked === b.tucked &&
    a.pieces.length === b.pieces.length &&
    a.pieces.every((piece, i) => {
      const other = b.pieces[i] as Piece;
      return (
        piece.start === other.start &&
        piece.top === other.top &&
        piece.width === other.width &&
        piece.height === other.height
      );
    })
  );
}

function parentOf(el: Element): Element | null {
  if (el.parentElement) return el.parentElement;
  const root = el.getRootNode();
  return isShadowRoot(root) ? root.host : null;
}

/**
 * The ends of what is seen of the line `el` stands in: the inner edges of the nearest box around it
 * that clips or scrolls sideways, or the window's. Past them an action would be cut off, or would
 * have a scroller scroll to it.
 */
export function visibleEnds(el: Element): { left: number; right: number } {
  const { body, documentElement } = el.ownerDocument;
  const view = windowOf(el);
  const page = { left: 0, right: documentElement.clientWidth };
  // The body's own overflow is the window's.
  for (
    let at = parentOf(el);
    at !== null && at !== body && at !== documentElement;
    at = parentOf(at)
  ) {
    const { display, overflowX } = view.getComputedStyle(at);
    if (!/^(?:auto|scroll|hidden|clip)$/.test(overflowX)) continue;
    // Neither has a box to clip with, whatever it says.
    if (display === "inline" || display === "contents") continue;
    const left = at.getBoundingClientRect().left + at.clientLeft;
    return {
      left: Math.max(page.left, left),
      right: Math.min(page.right, left + at.clientWidth),
    };
  }
  return page;
}
