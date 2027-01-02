import "#base/selection-action.css";
import "#look/selection-action.css";
import { clsx } from "clsx";
import * as React from "react";
import { createPortal } from "react-dom";

import { usableViewport } from "../hooks/scroll-insets.ts";
import { POINTER_FINE } from "../hooks/use-media-query.ts";
import { followViewport, viewportStrips } from "../hooks/viewport-chrome.ts";
import { directionIn } from "../lib/direction.ts";
import {
  documentOf,
  isCharacterData,
  isElement,
  isShadowRoot,
  windowOf,
} from "../lib/other-window.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { isInSelectable, isSelectableIn } from "../lib/selectable.ts";
import { useOverlayDirection } from "../lib/standing-direction.ts";
import { useKeepClear } from "../lib/toast-clearance.ts";
import { partClass, slotOf } from "../names/index.ts";
import {
  keepToParagraphs,
  type Press,
  pressOf,
  type Read,
  release,
} from "./selection-action/paragraphs.ts";
import {
  boxesAround,
  boxOf,
  drawnAt,
  edgeOf,
  hostsOf,
  isDrawnAfter,
  kidsOf,
  parentOf,
  placeOf,
  type SelectionPoint,
  seenIn,
  UNREAD,
  within,
} from "./selection-action/seen.ts";

export type { SelectionPoint } from "./selection-action/seen.ts";

/** Marks the action's own box, so a press on it is not a new selection. */
const OWN = "data-selection-action";

/** How long a touch press on the action may hold on to a selection it collapsed. */
const PRESS_MS = 300;

/**
 * How long a selection holds still before it is read with a finger down, which may be no longer. An iPhone tells
 * of a selection's handle being dragged with one `pointerdown`, and iOS 27.3 of its being let go with nothing at
 * all: the `touchend` comes with the next tap (UI-801).
 */
const REST_MS = 250;

/**
 * The gap between the selection's last line and the action under it, or its
 * first line and the action over it, which the point stands in.
 */
const GAP = 10;

/** How far in from its start the action has its point, where nothing is in the way. */
const LEAD = 32;

/**
 * Half of the widest letter: the point aims at the middle of one, and this far in from the edge of
 * a picture.
 */
const LETTER = 16;

/** The least room the floating action keeps from the window's edges. */
const EDGE = 8;

/** What a region does with a selection that runs past its edge. */
export type SelectionOverflow = "none" | "clamp";

type Region = { value: () => unknown; overflow: () => SelectionOverflow };

const RegionsContext = React.createContext<Map<Element, Region> | null>(null);

/** The text selected inside one region, which a `SelectionAction`'s children act on. */
export type TextSelection<T> = {
  /**
   * The selected text, as `Selection.toString()` gives it, with no empty line before it or after it, as
   * three clicks on a paragraph have in some browsers: those between its lines stay, and so does what the first
   * is indented by. Of empty lines alone it is `""`. Of a selection clamped to its region it is the region's part alone, and of one that
   * runs into a shadow root (a code block's lines), out of it or across it all of it, both read off the
   * page with a line break between blocks.
   */
  text: string;
  /**
   * The selected range. A range cannot cross into a shadow root (a code block's lines): where
   * one end of the selection lies in one and the other does not, it takes in the whole host.
   */
  range: Range;
  /**
   * Where the selection starts, seen into shadow roots, which `range` cannot reach: an end in a
   * code block's lines is that point in them. It is the end drawn first, though a note that a slot
   * takes in between two lines comes after both in the document. A clamped start is the region's own,
   * before its first child.
   */
  start: SelectionPoint;
  /** Where it ends, the same way; a clamped end is after the region's last child. */
  end: SelectionPoint;
  /**
   * Which ends ran past the region's edge and were moved to it, for a region registered with
   * `overflow: "clamp"`. An end moved there lies between the region's blocks, never in a
   * block's text.
   */
  clamped: { start: boolean; end: boolean };
  /** The value the region was registered with. */
  value: T;
  /** The region's element. */
  region: Element;
  /** Clears the selection, and with it the action. */
  dismiss: () => void;
};

/**
 * Holds the regions a selection may be acted on in, for the `SelectionAction` inside it. Mount
 * one around the regions and the action, a page or a timeline.
 */
function SelectionActionProvider({ children }: { children: React.ReactNode }) {
  const [regions] = React.useState(() => new Map<Element, Region>());
  return <RegionsContext value={regions}>{children}</RegionsContext>;
}

/**
 * Registers the element the returned ref lands on as a region: text selected wholly inside it
 * brings up the `SelectionAction`, with `value` (a comment, say) for its children. A callback
 * ref, so a region that comes and goes while its owner stays mounted (a body swapped for an
 * editor) comes and goes with it.
 *
 * `overflow` is what the region does with a selection that runs past its edge: `"none"` (the
 * default) offers nothing for it; `"clamp"` takes it with its outer end moved to that edge, and a
 * select-all around the region with both ends moved, while the selection touches no other
 * region. One that lies wholly before or after the region it never takes.
 */
function useSelectionRegion<T>(
  value: T,
  { overflow = "none" }: { overflow?: SelectionOverflow } = {},
): (element: Element | null) => void {
  const regions = React.useContext(RegionsContext);
  const latest = React.useRef({ value, overflow });
  React.useLayoutEffect(() => {
    latest.current = { value, overflow };
  });
  const registered = React.useRef<Element | null>(null);
  return React.useCallback(
    (element: Element | null) => {
      if (!regions) return;
      if (registered.current) regions.delete(registered.current);
      registered.current = element;
      if (element) {
        regions.set(element, {
          value: () => latest.current.value,
          overflow: () => latest.current.overflow,
        });
      }
    },
    [regions],
  );
}

type Found = { el: Element; region: Region };

/** The innermost region `node` lies in, shadow roots included. */
function regionAround(regions: Map<Element, Region>, node: Node): Found | null {
  for (
    let el: Element | null = isElement(node) ? node : parentOf(node);
    el !== null;
    el = parentOf(el)
  ) {
    const region = regions.get(el);
    if (region !== undefined) return { el, region };
  }
  return null;
}

type Taken = Found & {
  start: SelectionPoint;
  end: SelectionPoint;
  clamped: { start: boolean; end: boolean };
};

/**
 * The region that takes the selection `ends`, and its ends in it; null for none. One with both
 * ends in a region is that region's. One that runs past the edge of a region registered to
 * clamp is taken with its outer end at that edge, and one around such a region, both ends
 * outside every region, with both; so long as it touches no other region, as there it would no
 * longer be one region's words. A region around or inside the one taking it does not count.
 *
 * An end may lie past the region's edge with nothing picked beyond it: three clicks on a region's last
 * paragraph end at the start of the next block, wherever that is. So one is judged by the letters
 * picked, and such an end is moved back to the last of them, or forward to the first.
 */
function take(
  regions: Map<Element, Region>,
  ends: AbstractRange,
): Taken | null {
  const start = { node: ends.startContainer, offset: ends.startOffset };
  const end = { node: ends.endContainer, offset: ends.endOffset };
  const from = regionAround(regions, start.node);
  if (from !== null && within(from.el, end.node)) {
    return { ...from, start, end, clamped: { start: false, end: false } };
  }
  const page = documentOf(start.node).documentElement;
  const first = edgeOf(seenIn(page, start, end, true), "start");
  const last = edgeOf(seenIn(page, start, end), "end");
  // None is seen where nothing is laid out, in an app's own tests: there it goes by the ends.
  const picked = first === null ? null : regionAround(regions, first.node);
  if (
    first !== null &&
    last !== null &&
    picked !== null &&
    within(picked.el, last.node)
  ) {
    return {
      ...picked,
      start: within(picked.el, start.node) ? start : first,
      end: within(picked.el, end.node) ? end : last,
      clamped: { start: false, end: false },
    };
  }
  const to = regionAround(regions, end.node);
  if (from !== null && to !== null) return null;
  const { whole } = spansOf(ends);
  const touched = [...regions.keys()].filter((el) => whole.intersectsNode(el));
  const takes = ({ el, region }: Found) =>
    region.overflow() === "clamp" &&
    touched.every(
      (other) => other === el || within(el, other) || within(other, el),
    );
  let taker = from ?? to;
  if (taker === null) {
    // Around a region: of those that could take it, the outermost.
    const could = touched
      .map((el) => ({ el, region: regions.get(el) as Region }))
      .filter(takes);
    taker =
      could.find(({ el }) => could.every((o) => within(el, o.el))) ?? null;
  }
  if (taker === null || !takes(taker)) return null;
  const clamped = { start: from === null, end: to === null };
  return {
    ...taker,
    start: clamped.start ? { node: taker.el, offset: 0 } : start,
    end: clamped.end
      ? { node: taker.el, offset: taker.el.childNodes.length }
      : end,
    clamped,
  };
}

/** Line breaks a block-level box asks for at each side; a paragraph's are two, as `innerText`'s. */
function breaksOf(el: Element, display: string): number {
  if (/^(inline|contents|ruby|table-cell|table-column)/.test(display)) return 0;
  return el.localName === "p" ? 2 : 1;
}

/**
 * The text between `from` and `to` in `scope`, as a reader sees it: shadow roots included,
 * what is not drawn or not selectable left out, spaces collapsed where the page collapses them,
 * and a line break between blocks. `Selection.toString()` gives this only for the whole
 * selection, and in Chrome only for one in a single tree; for one clamped to a region, which a
 * select-all runs far past, or one that a shadow root is in or holds an end of, it is built here.
 */
function textOf(
  scope: Element,
  from: SelectionPoint,
  to: SelectionPoint,
): string {
  const start = drawnAt(from);
  const end = drawnAt(to);
  // Everything before the start is passed over but for the boxes holding it.
  const holding = boxesAround(start.node);
  const holdingEnd = boxesAround(end.node);
  let inside = false;
  let done = false;
  let text = "";
  /** The last letter of it: looked for in a long text, it has all of that gone through for each piece. */
  let last = "";
  let owed = 0;
  /** Whether the text ends on a line feed the page keeps. */
  let feeds = false;
  const owe = (breaks: number) => {
    if (inside) owed = Math.max(owed, breaks);
  };
  const write = (chunk: string, keep: boolean) => {
    let piece = keep ? chunk : chunk.replace(/[\t\n\f\r ]+/g, " ");
    const fresh = text === "" || owed > 0 || last === " " || last === "\n";
    if (!keep && fresh) piece = piece.replace(/^ /, "");
    if (piece === "") return;
    if (owed > 0 && text !== "") {
      if (last === " ") text = text.replace(/ +$/, "");
      text += "\n".repeat(owed);
    }
    owed = 0;
    text += piece;
    last = piece.at(-1) as string;
    feeds = keep && piece.endsWith("\n");
  };
  /** Goes by what no reader selects, an end of the selection perhaps. */
  const pass = (node: Node) => {
    if (holding.has(node)) inside = true;
    if (holdingEnd.has(node)) done = true;
  };
  const at = (node: Node, offset: number, point: SelectionPoint) =>
    point.node === node && point.offset === offset;
  const visit = (node: Node, keep: boolean, isIn: boolean) => {
    if (done || (!inside && !holding.has(node))) return;
    if (node.nodeType === 3) {
      const text = node as Text;
      const from = node === start.node ? start.offset : 0;
      if (node === start.node) inside = true;
      const to = node === end.node ? end.offset : text.length;
      if (isIn) write(text.data.slice(from, to), keep);
      if (node === end.node) done = true;
      return;
    }
    let breaks = 0;
    let cell = false;
    let content: Node = node;
    const was = { text, owed };
    if (isElement(node)) {
      if (UNREAD.has(node.localName)) return pass(node);
      const style = getComputedStyle(node);
      if (style.display === "none") return pass(node);
      isIn = isSelectableIn(node, style, isIn);
      keep = /^(pre|break-spaces)/.test(style.whiteSpace);
      if (node.localName === "br") {
        if (inside && isIn) write("\n", true);
        return;
      }
      breaks = breaksOf(node, style.display);
      cell = style.display === "table-cell" && node.nextElementSibling !== null;
      if (node.shadowRoot !== null) content = node.shadowRoot;
    }
    owe(breaks);
    // An end in a host itself is before what its shadow root holds.
    if (content !== node && node === end.node) done = true;
    const kids = kidsOf(content);
    for (let i = 0; i <= kids.length; i++) {
      if (at(content, i, start)) inside = true;
      if (at(content, i, end)) done = true;
      const kid = kids[i];
      if (done || kid === undefined) break;
      visit(kid, keep, isIn);
    }
    // What cannot be selected is as good as not there, but for what in it can.
    if (!isIn && text === was.text) {
      owed = was.owed;
      return;
    }
    // A row's cells apart by a tab, as `innerText` has them.
    if (cell && inside && !done) write("\t", true);
    // A line feed at a block's end begins no line of its own: an empty line
    // of code is one line, not two.
    if (breaks > 0 && feeds && !done) {
      text = text.slice(0, -1);
      last = text.at(-1) ?? "";
      feeds = false;
    }
    owe(breaks);
  };
  visit(scope, false, isInSelectable(scope));
  return text.replace(/ +$/, "");
}

/**
 * `text` with no empty line at its start or its end, where a line of nothing but spaces is one. Chrome and WebKit end
 * three clicks at the start of the next paragraph, and have the line breaks up to there in the text (UI-802).
 */
function withoutEmptyEnds(text: string): string {
  const from = text.length - text.trimStart().length;
  const feed = text.indexOf("\n", text.trimEnd().length);
  return text.slice(
    text.lastIndexOf("\n", from - 1) + 1,
    feed === -1 ? undefined : feed,
  );
}

/** Every open shadow root in `scope`, nested ones too. */
function addShadowRoots(scope: Element | ShadowRoot, into: Set<ShadowRoot>) {
  const own = isElement(scope) ? scope.shadowRoot : null;
  if (own !== null) {
    into.add(own);
    addShadowRoots(own, into);
  }
  for (const el of scope.querySelectorAll("*")) {
    if (el.shadowRoot === null) continue;
    into.add(el.shadowRoot);
    addShadowRoots(el.shadowRoot, into);
  }
}

type Ends = Read & {
  /** The shadow roots in the regions it touches. */
  roots: ShadowRoot[];
};

/** Whether two ranges, live or not, have the same ends. */
function isSame(a: AbstractRange, b: AbstractRange): boolean {
  return (
    a.startContainer === b.startContainer &&
    a.startOffset === b.startOffset &&
    a.endContainer === b.endContainer &&
    a.endOffset === b.endOffset
  );
}

/** The selection's ends with those in `roots` told as they are, and those in any other shadow root as its host's place. */
function composedOf(
  selection: Selection,
  roots: ShadowRoot[],
): AbstractRange | undefined {
  try {
    return selection.getComposedRanges({ shadowRoots: roots })[0];
  } catch {
    // The API's first form takes the roots as arguments of their own.
    try {
      return Reflect.apply(selection.getComposedRanges, selection, roots)[0];
    } catch {
      return undefined;
    }
  }
}

/**
 * `ends` with the one first that is drawn first. They are told in the document's order, by which a line of code
 * comes before the note that stands over it in a slot (UI-798): read from there, a selection of the note runs on
 * to the region's end.
 */
function asDrawn(ends: AbstractRange): AbstractRange {
  const { startContainer, startOffset, endContainer, endOffset } = ends;
  const start = { node: startContainer, offset: startOffset };
  const end = { node: endContainer, offset: endOffset };
  return isDrawnAfter(start, end)
    ? {
        startContainer: endContainer,
        startOffset: endOffset,
        endContainer: startContainer,
        endOffset: startOffset,
        collapsed: false,
      }
    : ends;
}

/** Whether a range is round one field and nothing else, as a caret or a selection in it is told. */
function isRoundField({
  startContainer,
  startOffset,
  endContainer,
  endOffset,
}: AbstractRange): boolean {
  if (startContainer !== endContainer || endOffset !== startOffset + 1)
    return false;
  const only = startContainer.childNodes[startOffset];
  return isElement(only) && UNREAD.has(only.localName);
}

/**
 * The selection's ends where the reader put them, null for none. `getRangeAt` and `toString()` are
 * no guide where a shadow root is about (a code block's lines), into it, out of it or across it:
 * Chrome gives a range collapsed at its host, Firefox one collapsed where the drag ended, with no
 * text, and WebKit no range at all (UI-763). `getComposedRanges` tells the ends in each of them, so it
 * is asked first. Only the regions the selection touches are searched for the shadow roots it wants
 * named, as that walks every element.
 */
function endsOf(
  selection: Selection,
  regions: Map<Element, Region>,
): Ends | null {
  const live = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  if (typeof selection.getComposedRanges !== "function")
    return live === null || selection.toString() === ""
      ? null
      : { ends: live, isTurned: false, roots: [] };
  const around = composedOf(selection, []) ?? live ?? undefined;
  if (around === undefined || around.collapsed || isRoundField(around))
    return null;
  const touching = documentOf(around.startContainer).createRange();
  touching.setStart(around.startContainer, around.startOffset);
  touching.setEnd(around.endContainer, around.endOffset);
  const found = new Set<ShadowRoot>();
  // Those a region stands in itself, by a slot: of a note's words, with the lines of code round it no part of it.
  const outer = new Set<ShadowRoot>();
  for (const el of regions.keys()) {
    if (!touching.intersectsNode(el)) continue;
    addShadowRoots(el, found);
    for (const box of boxesAround(el)) if (isShadowRoot(box)) outer.add(box);
  }
  const roots = [...found];
  const named = [...new Set([...roots, ...outer])];
  const told =
    named.length === 0 ? around : (composedOf(selection, named) ?? around);
  if (told.collapsed) return null;
  const ends = asDrawn(told);
  // A live range follows its text through a change of the page.
  return {
    ends: live !== null && isSame(ends, live) ? live : ends,
    isTurned: ends !== told,
    roots,
  };
}

/**
 * Whether the browser's own text of a selection is all of it: not where it runs into or out of a shadow
 * root, or has one between its ends, whose text no `toString()` takes in, and in Firefox not where its
 * range is short of the selection's ends.
 */
function hasOwnText(
  selection: Selection,
  { ends, roots }: Ends,
  whole: Range,
): boolean {
  const root = ends.startContainer.getRootNode();
  if (root !== ends.endContainer.getRootNode()) return false;
  if (roots.some(({ host }) => whole.intersectsNode(host))) return false;
  if (isShadowRoot(root)) {
    // Nor what a slot between its ends takes in, a note between two lines of code: it is picked and copied with them.
    for (const slot of root.querySelectorAll("slot"))
      if (slot.assignedNodes().length > 0 && whole.intersectsNode(slot))
        return false;
    return selection.toString() !== "";
  }
  return selection.rangeCount > 0 && isSame(selection.getRangeAt(0), ends);
}

/** The offset of the end of `node`'s content. */
function lengthOf(node: Node): number {
  return isCharacterData(node) ? node.length : node.childNodes.length;
}

/**
 * `ends` as ranges: `whole`, one range around all of it in the outermost tree it passes
 * through, which takes in the whole host where an end lies in a shadow root, and `pieces`, the
 * ranges its box is measured on, as a range cannot cross a shadow root's edge. Where it does
 * cross one, each end is measured by its own text alone, the first line and the last being all
 * the placing needs: a range out to the shadow root's edge takes in the whole box of every
 * element it holds, a gutter as tall as all the lines, and in Firefox one up to the host takes
 * in a box as tall as the host and every line inside it.
 */
function spansOf(ends: AbstractRange): { pieces: Range[]; whole: Range } {
  // A live range, of any realm, as `getRangeAt` gives; not a static one.
  if (typeof (ends as Range).getClientRects === "function")
    return { pieces: [ends as Range], whole: ends as Range };
  const { startContainer, startOffset, endContainer, endOffset } = ends;
  const from = hostsOf(startContainer);
  const to = hostsOf(endContainer);
  const toRoots = to.map((node) => node.getRootNode());
  // The tree both ends reach, and the ancestor of each end that lies in it.
  let i = 0;
  let j = -1;
  for (; i < from.length; i++) {
    j = toRoots.indexOf((from[i] as Node).getRootNode());
    if (j !== -1) break;
  }
  const doc = startContainer.ownerDocument ?? document;
  const whole = doc.createRange();
  // Only ends in two documents share no tree.
  if (j === -1) return { pieces: [whole], whole };
  if (i === 0) whole.setStart(startContainer, startOffset);
  else whole.setStartBefore(from[i] as Node);
  if (j === 0) whole.setEnd(endContainer, endOffset);
  else whole.setEndAfter(to[j] as Node);
  // Two notes in slots whose lines stand the other way round than the notes were written: no range runs backwards.
  const isTurned = whole.collapsed;
  if (isTurned) {
    if (j === 0) whole.setStart(endContainer, endOffset);
    else whole.setStartBefore(to[j] as Node);
    if (i === 0) whole.setEnd(startContainer, startOffset);
    else whole.setEndAfter(from[i] as Node);
  }
  if (i === 0 && j === 0 && !isTurned) return { pieces: [whole], whole };
  const first = doc.createRange();
  first.setStart(startContainer, startOffset);
  first.setEnd(startContainer, lengthOf(startContainer));
  const last = doc.createRange();
  last.setStart(endContainer, 0);
  last.setEnd(endContainer, endOffset);
  return { pieces: [first, last], whole };
}

/** Has `selection` be the paragraphs `press` asked for, if it did and has not been read yet. */
function readPress(
  press: Press | null,
  selection: Selection,
  regions: Map<Element, Region>,
) {
  if (press === null) return;
  keepToParagraphs(
    press,
    selection,
    () => endsOf(selection, regions),
    (ends) => spansOf(ends).whole,
    (node) => regionAround(regions, node)?.el ?? null,
  );
}

type Shown = {
  text: string;
  range: Range;
  start: SelectionPoint;
  end: SelectionPoint;
  clamped: { start: boolean; end: boolean };
  value: unknown;
  region: Element;
  /** The selection, measured again as a scroll or a resize moves it. */
  measured: Measured;
  /** The boxes that clip it, measured again the same way. */
  clippers: Clippers;
  /** Where a mouse's action may float, in viewport coordinates; null for the bar on touch. */
  at: Places | null;
};

type Measured = {
  /** The ranges the selection's box is measured on. */
  pieces: Range[];
  /** The first and the last letter picked that a reader sees, or a picture; null where there is none. */
  first: Range | Element | null;
  last: Range | Element | null;
};

/** The line one end of a selection stands on, and how far across the letter at that end is. */
type Spot = { x: number; top: number; bottom: number };

type Places = {
  /** The action goes over the first, or under the last. */
  first: Spot;
  last: Spot;
  /** The region's edges, which the action stays between. */
  left: number;
  right: number;
  /** The selection's own top and bottom. */
  top: number;
  bottom: number;
};

/**
 * The line `seen` stands on: its letter's box, and as much over it and under it as the line is set
 * wider, as a line is highlighted to its whole height and the point keeps off that. Null where
 * nothing of it is drawn.
 */
function lineOf(seen: Range | Element | null, fromRight: boolean) {
  const box = seen === null ? undefined : boxOf(seen);
  if (seen === null || box === undefined) return null;
  const { left, right, top, bottom, height } = box;
  const text = isElement(seen) ? null : parentOf(placeOf(seen) as Node);
  // `normal` is no higher than the letter.
  const line =
    text === null
      ? 0
      : Number.parseFloat(getComputedStyle(text).lineHeight) || 0;
  const leading = Math.max(0, (line - height) / 2);
  const inset = Math.min((right - left) / 2, LETTER);
  const start = fromRight ? right - inset : left + inset;
  const end = fromRight ? left + inset : right - inset;
  return { box, start, end, top: top - leading, bottom: bottom + leading };
}

/** Where the selection is, and `region`. Reads the page and writes nothing, so all of it takes one layout. */
function placesOf({ pieces, first, last }: Measured, region: Element): Places {
  const fromRight = directionIn(region) === "rtl";
  const from = lineOf(first, fromRight);
  const to = lineOf(last, fromRight);
  let one: DOMRect | undefined;
  let other: DOMRect | undefined;
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const piece of pieces)
    for (const rect of piece.getClientRects()) {
      if (rect.width === 0 && rect.height === 0) continue;
      one ??= rect;
      other = rect;
      top = Math.min(top, rect.top);
      bottom = Math.max(bottom, rect.bottom);
      // As much of its line as is picked: a letter smaller than the rest, a
      // footnote's mark, ends higher. Not a block around several lines.
      for (const line of [from, to]) {
        if (line === null || rect.height > 2 * line.box.height) continue;
        if (rect.top >= line.box.bottom || rect.bottom <= line.box.top)
          continue;
        line.top = Math.min(line.top, rect.top);
        line.bottom = Math.max(line.bottom, rect.bottom);
      }
    }
  if (one === undefined || other === undefined) {
    // A range with no box of its own, as one collapsed at an element is:
    // the element its end lies in stands in for it.
    const end = pieces.at(-1)?.endContainer;
    const el =
      end === undefined
        ? region
        : isElement(end)
          ? end
          : (parentOf(end) ?? region);
    one = el.getBoundingClientRect();
    other = one;
    top = one.top;
    bottom = one.bottom;
  }
  // A line with no letter picked on it has its break at its start.
  const atBreak = (rect: DOMRect): Spot => {
    const inset = Math.min(rect.width / 2, LETTER);
    const x = fromRight ? rect.right - inset : rect.left + inset;
    return { x, top: rect.top, bottom: rect.bottom };
  };
  const { left, right } = region.getBoundingClientRect();
  return {
    first: from === null ? atBreak(one) : { ...from, x: from.start },
    last: to === null ? atBreak(other) : { ...to, x: to.end },
    left,
    right,
    top,
    bottom,
  };
}

type Band = { top: number; bottom: number };

/** What is in sight of a box: its band of the window, and from where to where across. */
type Port = Band & { left: number; right: number };

/** The `overflow` values that clip what runs past the box. */
const CLIPS = /^(hidden|clip|auto|scroll|overlay)$/;

/**
 * The elements around `node` that clip their overflow (a scroll box, `overflow: hidden` or
 * `clip`), shadow hosts included. `<html>` and `<body>` are the window's, which the placing
 * takes on its own.
 */
function clippersOf(node: Node): Element[] {
  const doc = node.ownerDocument;
  const found: Element[] = [];
  for (
    let el: Element | null = isElement(node) ? node : parentOf(node);
    el !== null && el !== doc?.documentElement && el !== doc?.body;
    el = parentOf(el)
  ) {
    if (CLIPS.test(getComputedStyle(el).overflowY)) found.push(el);
  }
  return found;
}

/** What `clippers` leave in sight; everything where there are none. */
function portOf(clippers: Element[]): Port {
  const port = {
    top: Number.NEGATIVE_INFINITY,
    bottom: Number.POSITIVE_INFINITY,
    left: Number.NEGATIVE_INFINITY,
    right: Number.POSITIVE_INFINITY,
  };
  for (const el of clippers) {
    const box = el.getBoundingClientRect();
    const top = box.top + el.clientTop;
    const left = box.left + el.clientLeft;
    port.top = Math.max(port.top, top);
    port.bottom = Math.min(port.bottom, top + el.clientHeight);
    port.left = Math.max(port.left, left);
    port.right = Math.min(port.right, left + el.clientWidth);
  }
  return port;
}

/**
 * The boxes that clip each part of the selection from `start` to `end`, the first and the last of
 * it a reader sees: its last line those around its end, its first those around its start, and the
 * selection as a whole those around both. A selection from a code block's lines out into the prose below is not cut off at the
 * code block's foot. Read once a selection is, as a scroll moves the boxes, not which they are.
 */
function clippersAround(start: Node, end: Node): Clippers {
  const first = clippersOf(start);
  const last = clippersOf(end);
  return { first, last, whole: last.filter((el) => first.includes(el)) };
}

type Clippers = { first: Element[]; last: Element[]; whole: Element[] };

type Clips = { first: Port; last: Port; whole: Port };

/** `value`, or the end of `from` to `to` it lies past; `from` where the two cross. */
const between = (from: number, value: number, to: number) =>
  Math.max(from, Math.min(value, to));

type Placed = {
  top: number;
  left: number;
  /** Which side of the words it stands on, as Radix names it; undefined where it lies on them. */
  side: "bottom" | "top" | undefined;
  /** How far across the window what it is about stands. */
  x: number;
  hidden: boolean;
};

/**
 * Where the action goes: under the selection's last line, over its first when the
 * window, short of the page's sticky bars (`inset`, its `scroll-padding`), ends below, and,
 * when neither fits while the selection is in sight, as far down as it lets it. A line counts
 * where it can be seen: below the bars and inside every box around it that clips (`clips`). A
 * selection out of sight takes the action along: out of the window, or, `hidden`, under a bar or
 * out of a box, as the action would cover what is outside it.
 *
 * Across, it goes with the letter that line ends on, or starts with: that stands `LEAD` in from
 * the action's start, its right end where it is read `fromRight`, or in the middle of a small one.
 * The action keeps between the region's edges, over all of a region narrower than itself, and
 * before that inside the window.
 */
function place(
  at: Places,
  size: { width: number; height: number },
  view: { width: number; height: number },
  inset: Band,
  clips: Clips,
  fromRight: boolean,
): Placed {
  const within = (clip: Port): Band => ({
    top: Math.max(inset.top, clip.top),
    bottom: Math.min(view.height - inset.bottom, clip.bottom),
  });
  const seenLast = within(clips.last);
  const seenFirst = within(clips.first);
  const seen = within(clips.whole);
  const upper = Math.max(EDGE, inset.top);
  const lower = view.height - Math.max(EDGE, inset.bottom);
  const below = at.last.bottom + GAP;
  const above = at.first.top - GAP - size.height;
  let top = below;
  let side: Placed["side"];
  let hidden = false;
  if (
    at.last.bottom > seenLast.top &&
    at.last.bottom <= seenLast.bottom + 1 &&
    below + size.height <= lower
  ) {
    side = "bottom";
  } else if (
    at.first.top >= seenFirst.top - 1 &&
    at.first.top < seenFirst.bottom &&
    above >= upper
  ) {
    top = above;
    side = "top";
  } else if (at.bottom > seen.top && at.top < seen.bottom) {
    top = Math.max(
      Math.max(upper, seen.top),
      Math.min(below, Math.min(lower, seen.bottom) - size.height),
    );
  } else {
    hidden = seen.top > 0 || seen.bottom < view.height;
  }
  const [spot, clip] =
    side === "top" ? [at.first, clips.first] : [at.last, clips.last];
  // A line that runs on past the edge of its box is about what shows of it.
  const x = between(
    Math.max(0, clip.left),
    spot.x,
    Math.min(view.width, clip.right),
  );
  const lead = Math.min(LEAD, size.width / 2);
  const edges = [at.left, at.right - size.width];
  const left = between(
    EDGE,
    between(
      Math.min(...edges),
      fromRight ? x + lead - size.width : x - lead,
      Math.max(...edges),
    ),
    view.width - EDGE - size.width,
  );
  return { top, left, side, x, hidden };
}

/**
 * An action over text the reader selected inside one region (`useSelectionRegion`): a Quote
 * reply, a Comment, a Copy link to here. With a mouse it is a bar that floats under the
 * selection's last line with its point at the last letter picked, or over the first line, at the
 * first letter, when the window ends below it. It stays between the region's edges, inside the
 * window and off the page's sticky bars, as far as `scroll-padding` on `<html>` tells them
 * (`useScrollInsets` sets it), and lies on the words, with no point, where neither side has room.
 * A selection scrolled under a bar, or out of a box it scrolls in, takes it out of sight. On
 * touch, where the platform's own bubble floats against the selection, it stands in the middle of
 * the window's foot, over a keyboard and the home indicator, with no point. The toasts keep off
 * it. It stays away while a drag is still selecting, under a finger until the words picked hold still for a
 * moment, as an iPhone may not tell that a handle was let go, and when the selection runs out of its region
 * (unless the region clamps it) or across two. That of the words before stays up meanwhile, and the drag goes
 * through it to those under it. A press on it keeps the selection it would
 * collapse, so the action still has it. Three clicks are the paragraph clicked, all of it and no
 * more: where the browser stops at a picture of a person in it, or a link's own button, as Chrome and
 * WebKit do, or goes on into what comes after it, a row's icon, or in WebKit a code block or a name in a
 * `display: contents`, the selection itself is set anew.
 * Its window is the one its portal container stands in (`PortalContainerContext`), or else its
 * regions'.
 *
 * `children` draws the action from the selection: a `Button` in its `ghost` variant, as the bar is
 * the block already, or two, which a hairline parts; or `null` for a selection it has nothing for,
 * which brings up nothing at all. It is the only way to the action for a pointer; give it another
 * way too (a row's menu), as a keyboard user selecting text has no pointer to reach it with.
 *
 * An app's own look draws the point as the part `selection-action-point`, which stands where it
 * should with the default look off. How far in from the bar's start its middle belongs, in pixels,
 * is `--orz-selection-action-tip`, set on it as it is placed; `--orz-selection-action-corner` is
 * the bar's corner, which the point stops at.
 */
function SelectionAction<T>({
  children,
  className,
}: {
  children: (selection: TextSelection<T>) => React.ReactNode;
  className?: string;
}) {
  const regions = React.useContext(RegionsContext);
  const container = usePortalContainer();
  /**
   * The document the regions and the action stand in, whose selection and
   * events these are: the portal container's, as an app gives a part it
   * draws in another window (a Picture-in-Picture window, a frame), or else
   * the regions' own, or this one.
   */
  const ownerOf = React.useCallback((): Document => {
    if (container) return container.ownerDocument;
    const first = regions?.keys().next().value;
    return documentOf(first);
  }, [container, regions]);
  const [shown, setShown] = React.useState<Shown | null>(null);
  const shownRef = React.useRef(shown);
  shownRef.current = shown;
  /** What is down beside the action and may be selecting: a finger, or for all the page is told, one that was. */
  const dragging = React.useRef<"finger" | "other" | null>(null);
  const pressingOwn = React.useRef(false);
  /** Whether the action lets what is down through to the words: a mouse, or a finger until they hold still. */
  const isPassed = React.useRef(false);
  /** The mouse's last press, but on the action itself. */
  const pressed = React.useRef<Press | null>(null);
  const floating = React.useRef<HTMLElement>(null);
  /** Reads the selection again before the next frame, or measures the one read already. */
  const again = React.useRef<(read?: boolean) => void>(() => {});

  const decide = React.useCallback(
    (isAtRest = false) => {
      if (!regions) return;
      const owner = ownerOf();
      const view = owner.defaultView ?? window;
      const selection = view.getSelection();
      // Mid-drag the action would sit under the words still being selected;
      // the release reads the selection again, or its holding still under a
      // finger. A press that lets go of one takes its action along.
      if (dragging.current !== null && !isAtRest) {
        if (selection === null || selection.toString() === "") setShown(null);
        return;
      }
      if (selection !== null) readPress(pressed.current, selection, regions);
      const found = selection === null ? null : endsOf(selection, regions);
      if (selection === null || found === null) {
        if (!pressingOwn.current) setShown(null);
        return;
      }
      const { ends, isTurned } = found;
      const taken = take(regions, ends);
      if (taken === null) {
        setShown(null);
        return;
      }
      const { el, region, start, clamped } = taken;
      // Of a note above it a line of code may be the end with nothing of the line picked, as Chrome leaves three
      // clicks. A range to there would have every note under this one, so it ends with the last letter picked.
      const last =
        isTurned && !clamped.end ? seenIn(el, start, taken.end) : null;
      const end = edgeOf(last, "end") ?? taken.end;
      const moved =
        start.node !== ends.startContainer ||
        start.offset !== ends.startOffset ||
        end.node !== ends.endContainer ||
        end.offset !== ends.endOffset;
      const fine =
        typeof view.matchMedia !== "function" ||
        view.matchMedia(POINTER_FINE).matches;
      const { pieces, whole } = spansOf(
        moved
          ? {
              startContainer: start.node,
              startOffset: start.offset,
              endContainer: end.node,
              endOffset: end.offset,
              collapsed: false,
            }
          : ends,
      );
      const text =
        moved || !hasOwnText(selection, found, whole)
          ? textOf(el, start, end)
          : selection.toString();
      // A picture alone, or what cannot be selected.
      if (text === "") {
        setShown(null);
        return;
      }
      const measured = {
        pieces,
        first: fine ? seenIn(el, start, end, true) : null,
        last: fine ? seenIn(el, start, end) : null,
      };
      setShown({
        text: withoutEmptyEnds(text),
        range: whole,
        start,
        end,
        clamped,
        value: region.value(),
        region: el,
        measured,
        clippers: clippersAround(
          placeOf(measured.first) ?? start.node,
          placeOf(measured.last) ?? end.node,
        ),
        at: fine ? placesOf(measured, el) : null,
      });
    },
    [regions, ownerOf],
  );

  // Every way a selection changes: the keyboard, a drag released anywhere,
  // a touch's long press.
  React.useEffect(() => {
    const owner = ownerOf();
    const view = owner.defaultView ?? window;
    const controller = new AbortController();
    const { signal } = controller;
    let frame: number | null = null;
    let reading = false;
    let pressTimer: number | null = null;
    let restTimer: number | null = null;
    /** Reads the selection a while from now, if a finger is what is down then, and has the action be pressed again. */
    const awaitRest = () => {
      if (restTimer !== null) view.clearTimeout(restTimer);
      restTimer = view.setTimeout(() => {
        restTimer = null;
        if (dragging.current !== "finger") return;
        letPass(false);
        decide(true);
      }, REST_MS);
    };
    const schedule = (read = true) => {
      if (read) reading = true;
      if (frame !== null) return;
      frame = view.requestAnimationFrame(() => {
        frame = null;
        if (reading) {
          reading = false;
          decide();
          // Words of the page that change while the selection stays, as a comment being written does.
          if (dragging.current === "finger" && restTimer === null) awaitRest();
        } else {
          setShown((was) =>
            was?.at ? { ...was, at: placesOf(was.measured, was.region) } : was,
          );
        }
      });
    };
    again.current = schedule;
    // The action of the words before stays up while more are selected, over the lines a mouse or a selection's
    // handle goes on to. The drag goes to those, not to the action, which is at the end of the page: all of it
    // would be selected.
    const letPass = (isPassing: boolean) => {
      isPassed.current = isPassing;
      const el = floating.current;
      if (el !== null) el.style.pointerEvents = isPassing ? "none" : "";
    };
    const isOwn = (target: EventTarget | null) =>
      isElement(target) && target.closest(`[${OWN}]`) !== null;
    /**
     * Whether a press is on the action while a finger is let through it. That one has let go by now, told or not,
     * and the new one means what it sees, not the link under it (UI-804).
     */
    const isOnPassed = (event: PointerEvent) => {
      if (!isPassed.current || dragging.current !== "finger") return false;
      letPass(false);
      return isOwn(owner.elementFromPoint(event.clientX, event.clientY));
    };
    const endPress = () => {
      pressingOwn.current = false;
      if (pressTimer !== null) {
        view.clearTimeout(pressTimer);
        pressTimer = null;
      }
    };
    // What the press held back is "the selection is gone", so its end reads
    // the selection again.
    const releaseOwn = () => {
      endPress();
      schedule();
    };
    owner.addEventListener(
      "selectionchange",
      () => {
        schedule();
        if (dragging.current !== "finger") return;
        letPass(true);
        awaitRest();
      },
      { signal },
    );
    owner.addEventListener(
      "pointerdown",
      (event) => {
        const isPassedOwn = isOnPassed(event);
        if (!isPassedOwn && !isOwn(event.target)) {
          const isFinger = event.pointerType === "touch";
          dragging.current = isFinger ? "finger" : "other";
          letPass(
            isFinger || (event.pointerType === "mouse" && event.button === 0),
          );
          if (isFinger) awaitRest();
          const selection = view.getSelection();
          // The one before may wait for its frame still, on a busy machine: this one would find what the browser
          // picked by it, not what is made of that, and picking the same again seem to have changed nothing.
          if (selection !== null && regions !== null)
            readPress(pressed.current, selection, regions);
          pressed.current = pressOf(
            event,
            selection,
            selection === null || regions === null
              ? null
              : (endsOf(selection, regions)?.ends ?? null),
            pressed.current,
          );
          return;
        }
        // What lies under the action is not what was pressed. The click finds the action by itself.
        if (isPassedOwn) event.stopPropagation();
        pressingOwn.current = true;
        // The finger has let go of the words by now, told or not, and they may not have been read yet.
        if (dragging.current === "finger") {
          dragging.current = null;
          decide();
        }
        // A press that slides off the action fires neither a click nor a
        // pointercancel, and must not leave a dead action on screen.
        pressTimer = view.setTimeout(releaseOwn, PRESS_MS);
      },
      { capture: true, signal },
    );
    owner.addEventListener(
      "pointerup",
      () => {
        dragging.current = null;
        letPass(false);
        schedule();
      },
      { signal },
    );
    // It alone counts the clicks: a `pointerup` does not, and after a drag there may be no `click`.
    owner.addEventListener(
      "mouseup",
      (event) => {
        if (pressed.current !== null && !pressingOwn.current)
          release(pressed.current, event);
      },
      { capture: true, signal },
    );
    const stop = () => {
      dragging.current = null;
      letPass(false);
      releaseOwn();
    };
    owner.addEventListener("pointercancel", stop, { signal });
    // The words picked are being dragged somewhere themselves. The others cancel the pointer for that; WebKit
    // tells nothing more of it, not even that the button came up.
    owner.addEventListener(
      "dragstart",
      (event) => {
        if (!event.defaultPrevented) stop();
      },
      { signal },
    );
    owner.addEventListener("click", releaseOwn, { signal });
    // A resize or a scroll moves the layout, not the selection: the one
    // already read is measured again, as reading it walks the regions it
    // touches for shadow roots.
    const follow = () => {
      if (shownRef.current?.at) schedule(false);
    };
    view.addEventListener("resize", follow, { signal });
    owner.addEventListener("scroll", follow, {
      capture: true,
      passive: true,
      signal,
    });
    return () => {
      controller.abort();
      if (frame !== null) view.cancelAnimationFrame(frame);
      if (restTimer !== null) view.clearTimeout(restTimer);
      endPress();
      letPass(false);
      again.current = () => {};
    };
  }, [regions, decide, ownerOf]);

  const dir = useOverlayDirection(
    shown !== null,
    () => shown?.region,
    container,
  );

  const [bar, setBar] = React.useState<HTMLElement | null>(null);
  const region = shown?.region;
  const isAtFoot = shown !== null && shown.at === null;
  useKeepClear(bar);

  // What moves the words with neither a scroll nor a window of a new size: larger type, a picture
  // that loads above them, a comment that changes. Each box around them is watched, as one that
  // keeps its height hides that what is in it has grown.
  React.useEffect(() => {
    if (bar === null || region === undefined || isAtFoot) return;
    const view = windowOf(region);
    let isFirst = true;
    // Without one, in an old engine or a test's DOM, only a scroll and the window's size are followed.
    const sizes = view.ResizeObserver
      ? new view.ResizeObserver(() => {
          // As it begins to watch it tells of all of them, which are placed already.
          if (!isFirst) again.current(false);
          isFirst = false;
        })
      : null;
    for (let el: Element | null = region; el !== null; el = parentOf(el))
      sizes?.observe(el);
    sizes?.observe(bar);
    const words = new view.MutationObserver(() => again.current());
    words.observe(region, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => {
      sizes?.disconnect();
      words.disconnect();
    };
  }, [bar, region, isAtFoot]);

  // A phone's keyboard covers the window's foot and leaves its size alone.
  React.useLayoutEffect(() => {
    if (bar === null || !isAtFoot) return;
    const view = windowOf(bar);
    const publish = () => {
      const { layout, shown } = viewportStrips(view);
      bar.style.setProperty(
        "--orz-selection-action-lift",
        `${Math.max(0, layout.foot - shown.foot)}px`,
      );
    };
    const stop = followViewport(view, publish);
    publish();
    return stop;
  }, [bar, isAtFoot]);

  const pointRef = React.useRef<HTMLSpanElement>(null);
  const hold = React.useCallback((el: HTMLElement | null) => {
    floating.current = el;
    // A quick third click is down before the action of the second is drawn.
    if (el !== null && isPassed.current) el.style.pointerEvents = "none";
    setBar(el);
  }, []);
  // Placed once drawn, before it is painted: where it fits takes its size.
  React.useLayoutEffect(() => {
    const el = floating.current;
    const at = shown?.at;
    if (!el || !at) return;
    const box = el.getBoundingClientRect();
    const border = el.clientLeft;
    // The window the action floats in, which is the selection's.
    const owner = el.ownerDocument;
    const view = owner.defaultView ?? window;
    const root = owner.documentElement;
    const usable = usableViewport(owner);
    // Where the window ends: with a keyboard up, an iPhone's page is panned past `clientHeight`.
    const { layout } = viewportStrips(view);
    const { foot } = layout;
    const fromRight = directionIn(el) === "rtl";
    const placed = place(
      at,
      box,
      {
        width: root.clientWidth || view.innerWidth,
        height: Math.min(root.clientHeight || foot, foot),
      },
      {
        top: usable.top,
        bottom: foot - usable.top - usable.height,
      },
      {
        first: portOf(shown.clippers.first),
        last: portOf(shown.clippers.last),
        whole: portOf(shown.clippers.whole),
      },
      fromRight,
    );
    // On the screen's own pixels, or its edges are drawn across two.
    const scale = view.devicePixelRatio || 1;
    const snap = (px: number) => Math.round(px * scale) / scale;
    const left = snap(placed.left);
    const tip = fromRight ? left + box.width - placed.x : placed.x - left;
    // Fixed, so from the layout viewport's top, wherever client coordinates start.
    el.style.top = `${snap(placed.top - layout.top)}px`;
    el.style.left = `${left}px`;
    el.style.visibility = placed.hidden ? "hidden" : "";
    // On the point alone: a variable on the bar has all it holds styled afresh each time it moves.
    pointRef.current?.style.setProperty(
      "--orz-selection-action-tip",
      `${tip - border}px`,
    );
    if (placed.side !== el.dataset.side) {
      if (placed.side === undefined) delete el.dataset.side;
      else el.dataset.side = placed.side;
    }
  });

  if (shown === null) return null;

  const dismiss = () => {
    setShown(null);
    (ownerOf().defaultView ?? window).getSelection()?.removeAllRanges();
  };
  const content = children({
    text: shown.text,
    range: shown.range,
    start: shown.start,
    end: shown.end,
    clamped: shown.clamped,
    value: shown.value as T,
    region: shown.region,
    dismiss,
  });
  // The bar alone is in sight, with nothing in it to press.
  if (content == null || typeof content === "boolean" || content === "")
    return null;
  const keep = {
    [OWN]: "",
    // A mouse press would collapse the selection before the click lands; a
    // touch press is left to the press window above.
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === "mouse") event.preventDefault();
    },
    onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
  };

  return createPortal(
    <div
      // Each form anew, as the one beside the words is placed by its own style.
      key={isAtFoot ? "foot" : "beside"}
      {...keep}
      ref={hold}
      data-slot={slotOf("selection-action")}
      data-form={isAtFoot ? "foot" : undefined}
      dir={dir}
      className={clsx(partClass("selection-action"), className)}
    >
      {!isAtFoot && (
        <span
          ref={pointRef}
          aria-hidden
          data-slot={slotOf("selection-action-point")}
          className={partClass("selection-action-point")}
        />
      )}
      {content}
    </div>,
    container ?? document.body,
  );
}

export { SelectionAction, SelectionActionProvider, useSelectionRegion };
