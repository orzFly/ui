import "#base/selection-action.css";
import "#look/selection-action.css";
import { clsx } from "clsx";
import * as React from "react";
import { createPortal } from "react-dom";

import { usableViewport } from "../hooks/scroll-insets.ts";
import { POINTER_FINE } from "../hooks/use-media-query.ts";
import { viewportStrips } from "../hooks/viewport-chrome.ts";
import { directionIn } from "../lib/direction.ts";
import {
  documentOf,
  isCharacterData,
  isElement,
  isShadowRoot,
} from "../lib/other-window.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { useOverlayDirection } from "../lib/standing-direction.ts";
import { cls, partClass, slotOf } from "../names/index.ts";
import { Pane } from "./pane.tsx";

/** Marks the action's own box, so a press on it is not a new selection. */
const OWN = "data-selection-action";

/** How long a touch press on the action may hold on to a selection it collapsed. */
const PRESS_MS = 300;

/**
 * The gap between the selection's last line and the action under it, or its
 * first line and the action over it.
 */
const GAP = 6;

/** The least room the floating action keeps from the window's edges. */
const EDGE = 8;

/** What a region does with a selection that runs past its edge. */
export type SelectionOverflow = "none" | "clamp";

type Region = { value: () => unknown; overflow: () => SelectionOverflow };

const RegionsContext = React.createContext<Map<Element, Region> | null>(null);

/** One end of a selection: a boundary point, as a `Range`'s start or end is. */
export type SelectionPoint = { node: Node; offset: number };

/** The text selected inside one region, which a `SelectionAction`'s children act on. */
export type TextSelection<T> = {
  /**
   * The selected text, as `Selection.toString()` gives it. Of a selection clamped to its region
   * it is the region's part alone, and of one that runs into or out of a shadow root (a code
   * block's lines) all of it, both read off the page with a line break between blocks.
   */
  text: string;
  /**
   * The selected range. A range cannot cross into a shadow root (a code block's lines): where
   * one end of the selection lies in one and the other does not, it takes in the whole host.
   */
  range: Range;
  /**
   * Where the selection starts, seen into shadow roots, which `range` cannot reach: an end in a
   * code block's lines is that point in them. A clamped start is the region's own, before its
   * first child.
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

/** The element `node` hangs from: a shadow root's host for the root and the nodes at its top. */
// By node type throughout, never `instanceof`: a region in another window's
// document (a Picture-in-Picture window, a frame) is of that window's realm.
function parentOf(node: Node): Element | null {
  const parent = isShadowRoot(node) ? node : node.parentNode;
  if (isShadowRoot(parent)) return parent.host;
  return isElement(parent) ? parent : null;
}

/** Whether `node` is `el` or inside it, shadow roots included. */
function within(el: Element, node: Node): boolean {
  for (let at: Node | null = node; at !== null; at = parentOf(at)) {
    if (at === el) return true;
  }
  return false;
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

/** Elements whose text a reader never selects: a form control's value, a script, a stylesheet. */
const UNREAD = new Set([
  "input",
  "textarea",
  "select",
  "script",
  "style",
  "template",
]);

/**
 * The text between `start` and `end` in `scope`, as a reader sees it: shadow roots included,
 * what is not drawn or not selectable left out, spaces collapsed where the page collapses them,
 * and a line break between blocks. `Selection.toString()` gives this only for the whole
 * selection, and in Chrome only for one in a single tree; for one clamped to a region, which a
 * select-all runs far past, or one across a shadow root's edge, it is built here.
 */
function textOf(
  scope: Element,
  start: SelectionPoint,
  end: SelectionPoint,
): string {
  // Everything before the start is passed over but for the boxes holding it.
  const holding = new Set<Node>();
  for (let at: Node | null = start.node; at !== null; ) {
    holding.add(at);
    at = isShadowRoot(at) ? at.host : at.parentNode;
  }
  let inside = false;
  let done = false;
  let text = "";
  let owed = 0;
  const owe = (breaks: number) => {
    if (inside) owed = Math.max(owed, breaks);
  };
  const write = (chunk: string, keep: boolean) => {
    let piece = keep ? chunk : chunk.replace(/[\t\n\f\r ]+/g, " ");
    const fresh = text === "" || owed > 0 || /[ \n]$/.test(text);
    if (!keep && fresh) piece = piece.replace(/^ /, "");
    if (piece === "") return;
    if (owed > 0 && text !== "")
      text = `${text.replace(/ +$/, "")}${"\n".repeat(owed)}`;
    owed = 0;
    text += piece;
  };
  const at = (node: Node, offset: number, point: SelectionPoint) =>
    point.node === node && point.offset === offset;
  const visit = (node: Node, keep: boolean) => {
    if (done || (!inside && !holding.has(node))) return;
    if (node.nodeType === 3) {
      const text = node as Text;
      const from = node === start.node ? start.offset : 0;
      if (node === start.node) inside = true;
      const to = node === end.node ? end.offset : text.length;
      write(text.data.slice(from, to), keep);
      if (node === end.node) done = true;
      return;
    }
    let breaks = 0;
    let cell = false;
    let content: Node = node;
    if (isElement(node)) {
      if (UNREAD.has(node.localName)) return;
      const style = getComputedStyle(node);
      if (style.display === "none" || style.userSelect === "none") return;
      keep = /^(pre|break-spaces)/.test(style.whiteSpace);
      if (node.localName === "br") {
        if (inside) write("\n", true);
        return;
      }
      breaks = breaksOf(node, style.display);
      cell = style.display === "table-cell" && node.nextElementSibling !== null;
      if (node.shadowRoot !== null) content = node.shadowRoot;
    }
    owe(breaks);
    const kids =
      isElement(content) && content.localName === "slot"
        ? (content as HTMLSlotElement).assignedNodes({ flatten: true })
        : [...content.childNodes];
    for (let i = 0; i <= kids.length; i++) {
      if (at(content, i, start)) inside = true;
      if (at(content, i, end)) done = true;
      const kid = kids[i];
      if (done || kid === undefined) break;
      visit(kid, keep);
    }
    // A row's cells apart by a tab, as `innerText` has them.
    if (cell && inside && !done) write("\t", true);
    owe(breaks);
  };
  visit(scope, false);
  return text.replace(/ +$/, "");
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

/**
 * The selection's ends where the reader put them. `getRangeAt` cannot reach into a shadow root
 * (a code block's lines): Chrome reports a selection in one as a range collapsed at its host,
 * with no box to place the action by. Only the regions the selection touches are searched for
 * them, as that walks every element.
 */
function endsOf(
  selection: Selection,
  range: Range,
  regions: Map<Element, Region>,
): AbstractRange {
  if (typeof selection.getComposedRanges !== "function") return range;
  const roots = new Set<ShadowRoot>();
  for (const el of regions.keys()) {
    if (range.intersectsNode(el)) addShadowRoots(el, roots);
  }
  if (roots.size === 0) return range;
  const shadowRoots = [...roots];
  let ends: StaticRange | undefined;
  try {
    ends = selection.getComposedRanges({ shadowRoots })[0];
  } catch {
    // The API's first form takes the roots as arguments of their own.
    try {
      ends = Reflect.apply(
        selection.getComposedRanges,
        selection,
        shadowRoots,
      )[0];
    } catch {}
  }
  if (
    ends === undefined ||
    (ends.startContainer === range.startContainer &&
      ends.startOffset === range.startOffset &&
      ends.endContainer === range.endContainer &&
      ends.endOffset === range.endOffset)
  ) {
    return range;
  }
  return ends;
}

/** `node`, then the host of each shadow root around it, innermost first. */
function hostsOf(node: Node): Node[] {
  const chain = [node];
  for (
    let root = node.getRootNode();
    isShadowRoot(root);
    root = root.host.getRootNode()
  ) {
    chain.push(root.host);
  }
  return chain;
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
  if (i === 0 && j === 0) return { pieces: [whole], whole };
  const first = doc.createRange();
  first.setStart(startContainer, startOffset);
  first.setEnd(startContainer, lengthOf(startContainer));
  const last = doc.createRange();
  last.setStart(endContainer, 0);
  last.setEnd(endContainer, endOffset);
  return { pieces: [first, last], whole };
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
  pieces: Range[];
  /** The boxes that clip it, measured again the same way. */
  clippers: Clippers;
  /** Where a mouse's action may float, in viewport coordinates; null for the bar on touch. */
  at: Places | null;
};

type Places = {
  /** The top of the place under the selection's last line. */
  below: number;
  /** The bottom of the place over its first line. */
  above: number;
  /** The edges the action lines up to, one or the other by where the region is read from: its own. */
  left: number;
  right: number;
  /** The selection's own top and bottom. */
  top: number;
  bottom: number;
};

/** The places beside the selection that `pieces` make up, inside `region`. */
function placesOf(pieces: Range[], region: Element): Places {
  let first: DOMRect | undefined;
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const piece of pieces) {
    for (const rect of piece.getClientRects()) {
      if (rect.width === 0 && rect.height === 0) continue;
      first ??= rect;
      top = Math.min(top, rect.top);
      bottom = Math.max(bottom, rect.bottom);
    }
  }
  if (first === undefined) {
    // A range with no box of its own, as one collapsed at an element is:
    // the element its end lies in stands in for it.
    const last = pieces.at(-1)?.endContainer;
    const el =
      last === undefined
        ? region
        : isElement(last)
          ? last
          : (parentOf(last) ?? region);
    first = el.getBoundingClientRect();
    top = first.top;
    bottom = first.bottom;
  }
  const frame = region.getBoundingClientRect();
  // A region that scrolls holds more than its box shows: its edges are its
  // content's.
  const scrolls = region.scrollHeight > region.clientHeight;
  const start = frame.top + region.clientTop - region.scrollTop;
  return {
    // Never past the region: a selection ending on a block's last
    // character can report the empty line after it.
    below:
      Math.min(bottom, scrolls ? start + region.scrollHeight : frame.bottom) +
      GAP,
    above: Math.max(first.top, scrolls ? start : frame.top) - GAP,
    left: frame.left,
    right: frame.right,
    top,
    bottom,
  };
}

type Band = { top: number; bottom: number };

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

/** What `clippers` leave in sight, top to bottom; null for none. */
function bandOf(clippers: Element[]): Band | null {
  let top = Number.NEGATIVE_INFINITY;
  let bottom = Number.POSITIVE_INFINITY;
  for (const el of clippers) {
    const inner = el.getBoundingClientRect().top + el.clientTop;
    top = Math.max(top, inner);
    bottom = Math.min(bottom, inner + el.clientHeight);
  }
  return clippers.length === 0 ? null : { top, bottom };
}

/**
 * The boxes that clip each part of the selection from `start` to `end`: its last line those
 * around its end, its first those around its start, and the selection as a whole those around
 * both. A selection from a code block's lines out into the prose below is not cut off at the
 * code block's foot. Read once a selection is, as a scroll moves the boxes, not which they are.
 */
function clippersAround(start: Node, end: Node): Clippers {
  const first = clippersOf(start);
  const last = clippersOf(end);
  return { first, last, whole: last.filter((el) => first.includes(el)) };
}

type Clippers = { first: Element[]; last: Element[]; whole: Element[] };

type Clips = { first: Band | null; last: Band | null; whole: Band | null };

/**
 * The action's top and its edge at the region's end, the right one or, `fromRight`, the left: under the selection's last line, over its first when the
 * window, short of the page's sticky bars (`inset`, its `scroll-padding`), ends below, and,
 * when neither fits while the selection is in sight, as far down as it lets it. A line counts
 * where it can be seen: below the bars and inside every box around it that clips (`clips`). A
 * selection out of sight takes the action along: out of the window, or, `hidden`, under a bar or
 * out of a box, as the action would cover what is outside it.
 */
function place(
  at: Places,
  size: { width: number; height: number },
  view: { width: number; height: number },
  inset: Band,
  clips: Clips,
  fromRight: boolean,
): { top: number; edge: number; hidden: boolean } {
  const within = (clip: Band | null): Band => ({
    top: Math.max(inset.top, clip?.top ?? Number.NEGATIVE_INFINITY),
    bottom: Math.min(
      view.height - inset.bottom,
      clip?.bottom ?? Number.POSITIVE_INFINITY,
    ),
  });
  const seenLast = within(clips.last);
  const seenFirst = within(clips.first);
  const seen = within(clips.whole);
  const upper = Math.max(EDGE, inset.top);
  const lower = view.height - Math.max(EDGE, inset.bottom);
  const last = at.below - GAP;
  const first = at.above + GAP;
  let top = at.below;
  let hidden = false;
  if (
    last > seenLast.top &&
    last <= seenLast.bottom &&
    top + size.height <= lower
  ) {
    // Under the last line.
  } else if (
    first >= seenFirst.top &&
    first < seenFirst.bottom &&
    at.above - size.height >= upper
  ) {
    top = at.above - size.height;
  } else if (at.bottom > seen.top && at.top < seen.bottom) {
    top = Math.max(
      Math.max(upper, seen.top),
      Math.min(at.below, Math.min(lower, seen.bottom) - size.height),
    );
  } else {
    hidden = seen.top > 0 || seen.bottom < view.height;
  }
  const edge = fromRight
    ? Math.max(Math.min(at.left, view.width - EDGE - size.width), EDGE)
    : Math.min(Math.max(at.right, size.width + EDGE), view.width - EDGE);
  return { top, edge, hidden };
}

/**
 * An action over text the reader selected inside one region (`useSelectionRegion`): a Quote
 * reply, a Comment, a Copy link to here. With a mouse it floats under the selection's last line
 * at the region's end (its right edge, or its left one read from the right), or over its first line when the window ends below it, and stays
 * inside the window and off the page's sticky bars, as far as `scroll-padding` on `<html>` tells
 * them (`useScrollInsets` sets it). A selection scrolled under a bar, or out of a box it scrolls
 * in, takes it out of sight. On touch, where the platform's own bubble floats against the
 * selection, it is a bar along the window's foot. It stays away while a drag is still selecting,
 * and when the selection runs out of its region (unless the region clamps it) or across two. A
 * press on it keeps the selection it would collapse, so the action still has it. Its window is
 * the one its portal container stands in (`PortalContainerContext`), or else its regions'.
 *
 * `children` draws the action from the selection: a `Button`, or several, or `null` for a
 * selection it has nothing for, which brings up nothing at all. It is the only way to the action
 * for a pointer; give it another way too (a row's menu), as a keyboard user selecting text has no
 * pointer to reach it with.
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
  const dragging = React.useRef(false);
  const pressingOwn = React.useRef(false);

  const decide = React.useCallback(() => {
    if (!regions) return;
    const owner = ownerOf();
    const view = owner.defaultView ?? window;
    const selection = view.getSelection();
    if (
      selection === null ||
      selection.rangeCount === 0 ||
      selection.toString() === ""
    ) {
      if (!pressingOwn.current) setShown(null);
      return;
    }
    // Mid-drag the action would sit under the words still being selected;
    // the release reads the selection again.
    if (dragging.current) return;
    const ends = endsOf(selection, selection.getRangeAt(0), regions);
    const taken = take(regions, ends);
    if (taken === null) {
      setShown(null);
      return;
    }
    const { el, region, start, end, clamped } = taken;
    const moved = clamped.start || clamped.end;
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
    // Chrome's toString() of a selection running into or out of a shadow
    // root (a code block's lines) keeps only the part inside it.
    const crossing = start.node.getRootNode() !== end.node.getRootNode();
    setShown({
      text: moved || crossing ? textOf(el, start, end) : selection.toString(),
      range: whole,
      start,
      end,
      clamped,
      value: region.value(),
      region: el,
      pieces,
      clippers: clippersAround(start.node, end.node),
      at: fine ? placesOf(pieces, el) : null,
    });
  }, [regions, ownerOf]);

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
    const schedule = (read = true) => {
      if (read) reading = true;
      if (frame !== null) return;
      frame = view.requestAnimationFrame(() => {
        frame = null;
        if (reading) {
          reading = false;
          decide();
        } else {
          setShown((was) =>
            was?.at ? { ...was, at: placesOf(was.pieces, was.region) } : was,
          );
        }
      });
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
    owner.addEventListener("selectionchange", () => schedule(), { signal });
    owner.addEventListener(
      "pointerdown",
      (event) => {
        const own =
          isElement(event.target) && event.target.closest(`[${OWN}]`) !== null;
        if (!own) {
          dragging.current = true;
          return;
        }
        pressingOwn.current = true;
        // A press that slides off the action fires neither a click nor a
        // pointercancel, and must not leave a dead action on screen.
        pressTimer = view.setTimeout(releaseOwn, PRESS_MS);
      },
      { capture: true, signal },
    );
    owner.addEventListener(
      "pointerup",
      () => {
        dragging.current = false;
        schedule();
      },
      { signal },
    );
    owner.addEventListener(
      "pointercancel",
      () => {
        dragging.current = false;
        releaseOwn();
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
      endPress();
    };
  }, [decide, ownerOf]);

  const dir = useOverlayDirection(
    shown !== null,
    () => shown?.region,
    container,
  );

  // Placed once drawn, before it is painted: where it fits takes its size.
  const floating = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const el = floating.current;
    const at = shown?.at;
    if (!el || !at) return;
    const box = el.getBoundingClientRect();
    // The window the action floats in, which is the selection's.
    const owner = el.ownerDocument;
    const view = owner.defaultView ?? window;
    const root = owner.documentElement;
    const usable = usableViewport(owner);
    // Where the window ends: with a keyboard up, an iPhone's page is panned past `clientHeight`.
    const { layout } = viewportStrips(view);
    const { foot } = layout;
    const { top, edge, hidden } = place(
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
        first: bandOf(shown.clippers.first),
        last: bandOf(shown.clippers.last),
        whole: bandOf(shown.clippers.whole),
      },
      directionIn(el) === "rtl",
    );
    // Fixed, so from the layout viewport's top, wherever client coordinates start.
    el.style.top = `${top - layout.top}px`;
    el.style.left = `${edge}px`;
    el.style.visibility = hidden ? "hidden" : "";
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
  // On touch the frame alone is a visible bar along the window's foot.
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
    shown.at ? (
      <div
        {...keep}
        ref={floating}
        data-slot={slotOf("selection-action")}
        dir={dir}
        // Moved left by its own width (selection-action.base.css), so `left`
        // is its right edge; read from the right it is not, and `left` is its left one.
        className={clsx(partClass("selection-action"), className)}
      >
        {content}
      </div>
    ) : (
      // The bar is this family's part on the Pane: its look over the Pane's is in
      // selection-action.css, which tells the two forms apart by the Pane's own class.
      <Pane
        {...keep}
        dir={dir}
        variant="toolbar"
        edge="top"
        data-slot={slotOf("selection-action")}
        className={clsx(cls("orz-selection-action"), className)}
      >
        {content}
      </Pane>
    ),
    container ?? document.body,
  );
}

export { SelectionAction, SelectionActionProvider, useSelectionRegion };
