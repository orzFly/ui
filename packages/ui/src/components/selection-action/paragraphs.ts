import { documentOf, isElement, isShadowRoot } from "../../lib/other-window.ts";
import { isFirefox } from "../../lib/platform.ts";
import {
  drawnIn,
  isInSelectable,
  isSelectableIn,
} from "../../lib/selectable.ts";
import {
  besideOf,
  boxesAround,
  boxOf,
  edgeOf,
  hostsOf,
  isDrawnAfter,
  kidsOf,
  nodeOf,
  PICTURES,
  parentOf,
  type SelectionPoint,
  seenIn,
  UNREAD,
  within,
} from "./seen.ts";

/** Where the mouse was as its button went down, or came up. */
type MouseAt = { node: Node; x: number; y: number };

type Ends = { start: SelectionPoint; end: SelectionPoint };

/** A selection's ends, the one drawn first as the start. */
export type Read = {
  ends: AbstractRange;
  /** Whether that is not the one the document has first. */
  isTurned: boolean;
};

/**
 * A selection's two ends as it tells them itself, and as `ends` does: enough to see that it has changed. In a shadow
 * root it tells of the host alone, for one word of a line as for all of it.
 */
type Marks = readonly (Node | number | null)[];

/** One press of the mouse's button, until the selection it made has been read. */
export type Press = {
  /** Where the button went down; of a Shift click that goes on from three clicks, where it did for those. */
  from: MouseAt;
  /** Where it came up, until the selection is read. */
  to: MouseAt | null;
  /** Whether it selects by the paragraph: three clicks do, and a Shift click that goes on from them. */
  byParagraph: boolean;
  /** The selection as the press found it. */
  found: Marks;
  /** What three clicks took, for a Shift click to go on from by the paragraph; in Firefox it goes by the letter. */
  taken: Taken | null;
};

/** The paragraphs of three clicks. */
type Taken = Ends & {
  /** The selection as it was last read, which only a press of the mouse goes on from. */
  left: Marks;
  /** Whether it was set here, and the browser no longer knows that it goes by the paragraph. */
  isSet: boolean;
};

const marksOf = (
  selection: Selection | null,
  ends: AbstractRange | null,
): Marks => [
  selection?.anchorNode ?? null,
  selection?.anchorOffset ?? 0,
  selection?.focusNode ?? null,
  selection?.focusOffset ?? 0,
  ends?.startContainer ?? null,
  ends?.startOffset ?? 0,
  ends?.endContainer ?? null,
  ends?.endOffset ?? 0,
];

const isSame = (a: Marks, b: Marks) => a.every((mark, i) => mark === b[i]);

/** Where `event` was, seen into shadow roots. */
function mouseAt(event: MouseEvent): MouseAt | null {
  const node = event.composedPath()[0] as Node | undefined;
  return node?.nodeType === undefined
    ? null
    : { node, x: event.clientX, y: event.clientY };
}

/** The press `down` begins, `before` being the one before it. `ends` are the selection's then. */
export function pressOf(
  down: MouseEvent,
  selection: Selection | null,
  ends: AbstractRange | null,
  before: Press | null,
): Press | null {
  const from = mouseAt(down);
  if (from === null) return null;
  const found = marksOf(selection, ends);
  const taken = down.shiftKey ? (before?.taken ?? null) : null;
  if (before === null || taken === null || !isSame(taken.left, found))
    return { from, to: null, byParagraph: false, found, taken: null };
  return { ...before, to: null, byParagraph: true, found };
}

/** Notes where `press` came up, and that it was the third click, or a later one, in one place. */
export function release(press: Press, up: MouseEvent): void {
  if (up.button !== 0) return;
  if (up.detail > 2 && !up.shiftKey) press.byParagraph = true;
  press.to = mouseAt(up);
}

/** Whether a box of this style is in no line, whatever it stands among: hidden, or placed by itself. */
const isOutOfLine = ({ display, position, cssFloat }: CSSStyleDeclaration) =>
  display === "none" ||
  /^(absolute|fixed)$/.test(position) ||
  /^(left|right|inline-)/.test(cssFloat);

/** Whether something of this `display` runs on in the line it stands in, or is a box in it. */
const isInLine = (display: string) => /^(inline|contents|ruby)/.test(display);

/**
 * The line feed that ends the line at `from` in `text`, or, not `isEnd`, begins the one at `to`: null for none
 * between the two, or for one the page draws as a space.
 */
function feedIn(
  text: Text,
  from: number,
  to: number,
  isEnd: boolean,
): SelectionPoint | null {
  const words = text.data.slice(from, to);
  const at = isEnd ? words.indexOf("\n") : words.lastIndexOf("\n") + 1;
  if (at === (isEnd ? -1 : 0)) return null;
  const box = parentOf(text);
  const { whiteSpace } = getComputedStyle(box as Element);
  return /^(pre|break-spaces)/.test(whiteSpace)
    ? { node: text, offset: from + at }
    : null;
}

/** Whether there are letters to pick in `el`, and not only a picture. */
function hasWords(el: Element): boolean {
  const start = { node: el, offset: 0 };
  const end = { node: el, offset: el.childNodes.length };
  return [true, false].some((first) => {
    const seen = seenIn(el, start, end, first);
    return seen !== null && !isElement(seen);
  });
}

/** Whether `node` is a box that stands in a line, as a letter does. */
const isBoxInLine = (node: Node | null) =>
  isElement(node) && /^inline-/.test(getComputedStyle(node).display);

/**
 * Where a paragraph that runs into `node` ends in it, or, not `isEnd`, begins, coming from after it; null
 * where it goes on past it. A box in the line that has rows in it is come to as a whole, unless `isInside`: then
 * the first of them is the paragraph's, as the browsers have it. `isIn` is whether the words straight in what is
 * round it can be selected.
 */
function breakIn(
  node: Node,
  isEnd: boolean,
  isInside: boolean,
  isIn: boolean,
): SelectionPoint | null {
  if (node.nodeType === 3)
    return feedIn(node as Text, 0, (node as Text).length, isEnd);
  if (!isElement(node) || UNREAD.has(node.localName)) return null;
  const style = getComputedStyle(node);
  if (isOutOfLine(style)) return null;
  const beside = besideOf(node, !isEnd);
  if (node.localName === "br") return beside;
  // A tag's icon is a block by its style and stands beside the tag's words: an item with words of its own is a
  // paragraph of its own there, in every browser.
  if (!isInLine(style.display))
    return isBoxInLine(drawnIn(node)) && !hasWords(node) ? null : beside;
  if (PICTURES.has(node.localName)) return null;
  isIn = isSelectableIn(node, style, isIn);
  const kids = kidsOf(node);
  for (const kid of isEnd ? kids : kids.reverse()) {
    const stop = breakIn(kid, isEnd, isInside, isIn);
    if (stop === null) continue;
    // Of what cannot be selected a row is only one once there is something in it that can.
    if (!isIn && !hasWords(node)) return null;
    return !isInside && isBoxInLine(node) ? beside : stop;
  }
  return null;
}

/**
 * Where the paragraph `seen` is in ends, or begins, and no further than the edge of `region`. One that comes
 * from `other`, outside a box that is placed by itself, is not that box's own. `isInside` is `breakIn`'s.
 */
function edgeOfParagraph(
  seen: Range | Element,
  isEnd: boolean,
  region: Element,
  other: Node,
  isInside = false,
): SelectionPoint {
  let at: Node = seen as Element;
  if (!isElement(seen)) {
    const { startContainer, startOffset, endOffset } = seen as Range;
    const text = startContainer as Text;
    const feed = isEnd
      ? feedIn(text, endOffset, text.length, true)
      : feedIn(text, 0, startOffset, false);
    if (feed !== null) return feed;
    at = text;
  }
  for (;;) {
    const box = drawnIn(at) as Node;
    // A shadow root has nothing beside it.
    const kids = isShadowRoot(at) ? [at] : kidsOf(box);
    const here = kids.indexOf(at);
    const isIn = isInSelectable(at);
    for (const kid of isEnd
      ? kids.slice(here + 1)
      : kids.slice(0, here).reverse()) {
      const stop = breakIn(kid, isEnd, isInside, isIn);
      if (stop !== null) return stop;
    }
    if (isElement(box)) {
      const style = getComputedStyle(box);
      const isPassed = isOutOfLine(style) && !within(box, other);
      if (box === region || !(isPassed || isInLine(style.display))) {
        const node = box.shadowRoot ?? box;
        return { node, offset: isEnd ? kidsOf(box).length : 0 };
      }
    }
    at = box;
  }
}

/** The outermost box `node` is in that has nothing of `around` in it, or `node` itself. */
function apartFrom(node: Node, around: ReadonlySet<Node>): Node {
  let box = node;
  for (let up = drawnIn(node); up !== null && !around.has(up); up = drawnIn(up))
    box = up;
  return box;
}

/** How far down the window `box` goes, or begins: by `seen`, what is seen in it there, where it has no box itself. */
function edgeOfBox(
  box: Node,
  seen: Range | Element,
  edge: "top" | "bottom",
): number {
  if (isElement(box) && box.getClientRects().length > 0)
    return box.getBoundingClientRect()[edge];
  return boxOf(seen)?.[edge] ?? 0;
}

/** The last letter seen before `box` from `start` on, whatever pictures stand between the two; null for none. */
function wordsBefore(box: Node, start: SelectionPoint): Range | null {
  const page = documentOf(start.node).documentElement;
  for (let at = box; ; ) {
    const seen = seenIn(page, start, besideOf(at, false));
    if (!isElement(seen)) return seen as Range | null;
    at = seen;
  }
}

/**
 * Whether the mouse was on `box`, or past it. `box` is in what is selected from `start` to `end`, all of it `picked`,
 * after its first paragraph.
 */
function isReached(
  box: Node,
  mouse: MouseAt,
  ends: Ends,
  picked: Range,
): boolean {
  const { start, end } = ends;
  const root = box.getRootNode();
  // What it was on in the tree of `box`: over a note that stands in a slot between two lines, the slot.
  const at = [...boxesAround(mouse.node)].find(
    (place) => place.getRootNode() === root,
  );
  if (at === undefined || at === box) return true;
  if (isDrawnAfter(besideOf(at, false), besideOf(box, false))) return true;
  const page = documentOf(start.node).documentElement;
  const first = seenIn(page, besideOf(box, false), end, true);
  const above = wordsBefore(box, start);
  if (first === null || above === null) return true;
  // Beside the words, on what holds them all, or off them altogether, on a
  // sidebar written before them: there only how far down it was tells.
  const isBeside = at.contains(box) || !picked.intersectsNode(at);
  const top = edgeOfBox(box, first, "top");
  // WebKit has no place for a mouse in a shadow root but on its words themselves.
  if (nodeOf(first).getRootNode() !== root) return isBeside && mouse.y >= top;
  // Between two paragraphs, in the gap or on a button there, browsers take it to be on the lower one.
  const upper = apartFrom(nodeOf(above), boxesAround(nodeOf(first)));
  if (!isBeside)
    return !isDrawnAfter(besideOf(upper, true), besideOf(at, false));
  const bottom = edgeOfBox(upper, above, "bottom");
  if (mouse.y >= Math.min(top, bottom)) return true;
  // Of what stands side by side any may be the nearest.
  return top < bottom && isReached(upper, mouse, ends, picked);
}

/**
 * Where the last paragraph the mouse was on ends, if the browser has the selection of `ends` run on past it: null
 * where it does not.
 *
 * Browsers end a selection made by the paragraph at the next place a caret can be, and pick whatever they pass
 * on the way there: Chrome and WebKit a picture, a row's icon, and WebKit words too, those in a shadow root, a
 * code block's (UI-783), and those in what is `display: contents` (UI-797). Its ends are those of a drag over all
 * that, and only where the mouse was tells the two apart.
 */
function reachedOf(
  ends: Ends,
  picked: Range,
  mouse: MouseAt[],
): SelectionPoint | null {
  const { start, end } = ends;
  const page = documentOf(start.node).documentElement;
  const first = seenIn(page, start, end, true);
  let last = seenIn(page, start, end);
  if (first === null || last === null) return null;
  // An end among a shadow root's own letters is where the mouse was taken to be, in the gap above them: WebKit,
  // which passes them, ends in none.
  const { host } = end.node.getRootNode() as ShadowRoot;
  if (
    host !== undefined &&
    !isElement(last) &&
    nodeOf(last).getRootNode() === end.node.getRootNode()
  )
    return null;
  const holding = boxesAround(nodeOf(first));
  const roots = new Set(
    mouse.flatMap(({ node }) => hostsOf(node).map((at) => at.getRootNode())),
  );
  const isOff = (box: Node) =>
    !mouse.some((at) => isReached(box, at, ends, picked));
  let reached: SelectionPoint | null = null;
  for (;;) {
    let seen = last;
    // From outside a shadow root the mouse is on all of what that is in, or on none of it.
    for (
      let root = nodeOf(last).getRootNode();
      isShadowRoot(root) && !roots.has(root) && !holding.has(root);
      root = root.host.getRootNode()
    )
      seen = root.host;
    const from = edgeOfParagraph(seen, false, page, start.node);
    const above = seenIn(page, start, from);
    // The paragraph it starts with is the reader's, wherever the mouse was.
    if (above === null) return reached;
    let box = apartFrom(nodeOf(seen), boxesAround(nodeOf(above)));
    if (!isOff(box)) return reached;
    // As much at once as the mouse was not on: a list, not an item of it.
    for (
      let up = drawnIn(box);
      up !== null && !holding.has(up) && isOff(up);
      up = drawnIn(up)
    )
      box = up;
    last = seenIn(page, start, besideOf(box, false));
    if (last === null) return reached;
    reached = edgeOf(last, "end");
  }
}

/**
 * Where the paragraph three clicks were on ends, if the browser has the selection of them run on past it: null
 * where it does not. With the mouse let go of on the one it went down on, that is the one the selection starts in,
 * whatever comes after it.
 */
function clickedOf(
  { start, end }: Ends,
  { node }: MouseAt,
): SelectionPoint | null {
  const page = documentOf(start.node).documentElement;
  const first = seenIn(page, start, end, true);
  if (first === null) return null;
  const to = edgeOfParagraph(first, true, page, node, true);
  const own = edgeOf(seenIn(page, start, to), "end");
  return own !== null && seenIn(page, own, end) !== null ? own : null;
}

/** The box whose lines `node` is in: the first round it, or it itself, that is in no line. */
function blockOf(node: Node): Node | null {
  let at: Node | null = node;
  while (
    at !== null &&
    (!isElement(at) || isInLine(getComputedStyle(at).display))
  )
    at = drawnIn(at);
  return at;
}

/** Whether the mouse was let go of on the paragraph it went down on, the one `start` is in: the hand shook. */
function isOnOne({ start, end }: Ends, from: MouseAt, to: MouseAt): boolean {
  if (from.node === to.node && from.x === to.x && from.y === to.y) return true;
  const page = documentOf(start.node).documentElement;
  const first = seenIn(page, start, end, true);
  if (first === null) return false;
  const block = blockOf(nodeOf(first));
  if ([from, to].some(({ node }) => blockOf(node) !== block)) return false;
  // Several stand in one block where a `br` parts them.
  const edge = edgeOfParagraph(first, true, page, from.node, true);
  const last = seenIn(page, start, edge) ?? first;
  const top = boxOf(first)?.top ?? 0;
  const bottom = boxOf(last)?.bottom ?? 0;
  return to.y >= top && to.y <= bottom;
}

/**
 * A letter of the paragraph `ends` stop short of, where the mouse was on that one all along; null where it was not.
 * WebKit ends three clicks at the paragraph written next. Where a slot has that one drawn above, the two ends the
 * right way round have all between them, and nothing of the paragraph clicked.
 */
function missedOf({ start, end }: Ends, mouse: MouseAt[]): Ends | null {
  const page = documentOf(start.node).documentElement;
  const foot = { node: page, offset: kidsOf(page).length };
  const first = seenIn(page, start, end, true);
  const seen = seenIn(page, end, foot, true);
  if (first === null || seen === null) return null;
  const box = apartFrom(nodeOf(seen), boxesAround(nodeOf(first)));
  return mouse.every(({ node }) => boxesAround(node).has(box))
    ? {
        start: edgeOf(seen, "start") as SelectionPoint,
        end: edgeOf(seen, "end") as SelectionPoint,
      }
    : null;
}

/** Whether a selection may be changed at `node`: in a region, and not in what is written in, which keeps its own. */
function isOurs(node: Node, regionOf: (node: Node) => Element | null): boolean {
  return (
    regionOf(node) !== null &&
    !(parentOf(node) as HTMLElement | null)?.isContentEditable
  );
}

/**
 * The end of `ends`, or, not `isEnd`, its start, moved out to that of its paragraph: Chrome and WebKit
 * have a paragraph end at the first box that is no part of the line's own text, though it breaks no line
 * (UI-786). A person's initials and a link's own button are such boxes, as they are placed by themselves,
 * and in Chrome so is whatever cannot be selected.
 */
function reachOf(
  { start, end }: Ends,
  isEnd: boolean,
  regionOf: (node: Node) => Element | null,
): SelectionPoint {
  const now = isEnd ? end : start;
  const page = documentOf(now.node).documentElement;
  const seen = seenIn(page, start, end, !isEnd);
  const here = edgeOf(seen, isEnd ? "end" : "start");
  if (seen === null || here === null || !isOurs(here.node, regionOf))
    return now;
  const region = regionOf(here.node) as Element;
  const other = isEnd ? start.node : end.node;
  const edge = edgeOfParagraph(seen, isEnd, region, other);
  const more = isEnd
    ? seenIn(page, here, edge)
    : seenIn(page, edge, here, true);
  return edgeOf(more, isEnd ? "end" : "start") ?? now;
}

/** `ends`, both moved out to those of their paragraphs. */
const wholeOf = (
  ends: Ends,
  regionOf: (node: Node) => Element | null,
): Ends => ({
  start: reachOf(ends, false, regionOf),
  end: reachOf(ends, true, regionOf),
});

/**
 * The paragraphs the mouse took, `from` where it went down, `to` where it came up, where the browser may have the
 * selection of them, `now`, end elsewhere: past them, or short of them. `regionOf` tells the region a place is
 * in, outside of which nothing is changed.
 */
function askedOf(
  now: Ends,
  picked: Range,
  { from, to }: { from: MouseAt; to: MouseAt },
  regionOf: (node: Node) => Element | null,
): Ends {
  const own = isOnOne(now, from, to)
    ? clickedOf(now, from)
    : reachedOf(now, picked, [from, to]);
  const isMoved = own !== null && isOurs(own.node, regionOf);
  return wholeOf({ start: now.start, end: isMoved ? own : now.end }, regionOf);
}

/** Selects from `start` to `end`, the arrow keys going on from `end`, or, `isUp`, from `start`. */
function select(selection: Selection, { start, end }: Ends, isUp: boolean) {
  const [from, to] = isUp ? [end, start] : [start, end];
  selection.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
}

/**
 * Sets `selection`, now from `now.start`, to `asked`, and leaves it the direction it has. Three
 * clicks on a Mac have none: there each arrow key moves the end it points to, and goes on doing so
 * for a range that is added, not for one set by its ends.
 */
function setTo(selection: Selection, now: Ends, asked: Ends) {
  const { start, end } = asked;
  if (
    selection.direction === "none" &&
    start.node.getRootNode() === end.node.getRootNode()
  ) {
    const range = documentOf(start.node).createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }
  select(
    selection,
    asked,
    selection.focusNode === now.start.node &&
      selection.focusOffset === now.start.offset,
  );
}

/**
 * Has `selection` be the paragraphs `press` asked for, no less and no more, once its button is up: `read` reads
 * the selection's ends, null for none, `rangeOf` gives a range round them, and `regionOf` the region a place is
 * in, null for one a selection may not be changed in.
 *
 * Not while the button is down, as a selection set by a script goes on by the letter: the next
 * paragraph the mouse is dragged to would be cut off under it. A Shift click after it would be
 * too, so there the paragraph clicked is taken whole again.
 */
export function keepToParagraphs(
  press: Press,
  selection: Selection,
  read: () => Read | null,
  rangeOf: (ends: AbstractRange) => Range,
  regionOf: (node: Node) => Element | null,
): void {
  const { from, to, taken } = press;
  // Read once, whatever comes of it: a select-all after it is the keyboard's.
  press.to = null;
  // A press that left the selection alone, on a button beside it, says nothing about it.
  if (!press.byParagraph || to === null) return;
  const { ends = null, isTurned = false } = read() ?? {};
  if (ends === null || isSame(press.found, marksOf(selection, ends))) return;
  let now: Ends = {
    start: { node: ends.startContainer, offset: ends.startOffset },
    end: { node: ends.endContainer, offset: ends.endOffset },
  };
  if (taken?.isSet) {
    const isUp =
      now.start.node !== taken.start.node ||
      now.start.offset !== taken.start.offset;
    const clicked = isUp
      ? { start: now.start, end: taken.end }
      : { start: taken.start, end: now.end };
    // A region ends no paragraph that is outside of all.
    const edge = reachOf(
      clicked,
      !isUp,
      (node) => regionOf(node) ?? documentOf(node).documentElement,
    );
    select(
      selection,
      isUp ? { ...clicked, start: edge } : { ...clicked, end: edge },
      isUp,
    );
    taken.left = marksOf(selection, read()?.ends ?? null);
    return;
  }
  const missed = isTurned ? missedOf(now, [from, to]) : null;
  if (missed !== null) {
    if (!isOurs(missed.start.node, regionOf)) return;
    now = missed;
  }
  const asked =
    missed === null
      ? askedOf(now, rangeOf(ends), { from, to }, regionOf)
      : wholeOf(missed, regionOf);
  const isSet =
    missed !== null || asked.start !== now.start || asked.end !== now.end;
  if (isSet) setTo(selection, now, asked);
  const left = marksOf(selection, isSet ? (read()?.ends ?? null) : ends);
  if (taken !== null) press.taken = { ...taken, left, isSet };
  else if (!isFirefox()) press.taken = { ...asked, left, isSet };
}
