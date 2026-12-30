import { documentOf, isElement, isShadowRoot } from "../../lib/other-window.ts";
import { isFirefox } from "../../lib/platform.ts";
import {
  boxesAround,
  drawnIn,
  edgeOf,
  hostsOf,
  isUnselectable,
  kidsOf,
  PICTURES,
  parentOf,
  placeOf,
  type SelectionPoint,
  seenIn,
  UNREAD,
  within,
} from "./seen.ts";

/** Where the mouse was as its button went down, or came up. */
type MouseAt = { node: Node; y: number };

type Ends = { start: SelectionPoint; end: SelectionPoint };

/** A selection's two ends as it tells them itself, enough to see that it has changed. */
type Marks = readonly [Node | null, number, Node | null, number];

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

const marksOf = (selection: Selection | null): Marks => [
  selection?.anchorNode ?? null,
  selection?.anchorOffset ?? 0,
  selection?.focusNode ?? null,
  selection?.focusOffset ?? 0,
];

const isSame = (a: Marks, b: Marks) => a.every((mark, i) => mark === b[i]);

/** Where `event` was, seen into shadow roots. */
function mouseAt(event: MouseEvent): MouseAt | null {
  const node = event.composedPath()[0] as Node | undefined;
  return node?.nodeType === undefined ? null : { node, y: event.clientY };
}

/** The press `down` begins, `before` being the one before it. */
export function pressOf(
  down: MouseEvent,
  selection: Selection | null,
  before: Press | null,
): Press | null {
  const from = mouseAt(down);
  if (from === null) return null;
  const found = marksOf(selection);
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

/** Whether an edge of a block stands between `node` and the first box around it that is in `shared`. */
function isSetApart(node: Node, shared: ReadonlySet<Node>): boolean {
  let apart = false;
  for (
    let el = isElement(node) ? node : parentOf(node);
    el !== null && !shared.has(el);
    el = parentOf(el)
  ) {
    const { display } = getComputedStyle(el);
    // A box that stands in a line keeps the blocks in it to itself.
    if (/^(inline-|ruby)/.test(display)) apart = false;
    else if (!/^(inline|contents)/.test(display)) apart = true;
  }
  return apart;
}

/** Whether the mouse was on `box`, or past it. */
function isReached(box: Element, { node, y }: MouseAt, picked: Range): boolean {
  const root = box.getRootNode();
  const at = hostsOf(node).find((el) => el.getRootNode() === root);
  if (at === undefined || at === box) return true;
  if (box.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING)
    return true;
  // Beside the words, on what holds them all, or off them altogether, on a
  // sidebar written before them: there only how far down it was tells.
  return (
    (at.contains(box) || !picked.intersectsNode(at)) &&
    y >= box.getBoundingClientRect().top
  );
}

/**
 * Where a selection made by the paragraph ends for its reader, if the browser has it run on: null
 * where it does not.
 *
 * WebKit ends one at the start of the paragraph after it, and looks for that outside shadow roots
 * alone. So with a code block next, whose lines are in one, the whole block is picked with the
 * paragraph above it (UI-783). Its ends are those of a drag over the block, and only where the
 * mouse was tells the two apart: a block it reached is the reader's.
 */
function overrunOf(
  start: SelectionPoint,
  end: SelectionPoint,
  picked: Range,
  mouse: MouseAt[],
): SelectionPoint | null {
  const doc = documentOf(start.node);
  const page = doc.documentElement;
  const walker = doc.createTreeWalker(
    picked.commonAncestorContainer,
    NodeFilter.SHOW_ELEMENT,
  );
  while (walker.nextNode() !== null) {
    const host = walker.currentNode as Element;
    const parent = host.parentNode;
    if (host.shadowRoot === null || parent === null) continue;
    if (!picked.intersectsNode(host) || within(host, start.node)) continue;
    if (mouse.some((at) => isReached(host, at, picked))) continue;
    const before = {
      node: parent,
      offset: [...parent.childNodes].indexOf(host),
    };
    const next = placeOf(seenIn(page, before, end, true));
    // Nothing is picked from here on: the end is at the start of what comes next.
    if (next === null) return null;
    const last = seenIn(page, start, before);
    const own = placeOf(last);
    if (own === null) continue;
    const around = boxesAround(own);
    // In one line with the words before it, it is of their paragraph.
    if (!isSetApart(next, around) && !isSetApart(own, boxesAround(next)))
      continue;
    // As much of the block as stands apart from those words: a code block's frame.
    let box = host;
    for (
      let up = parentOf(box);
      up !== null && !around.has(up);
      up = parentOf(up)
    )
      box = up;
    if (mouse.some((at) => isReached(box, at, picked))) continue;
    // An end among the block's own letters is where the mouse was taken to be, in the gap above it.
    if (
      within(host, end.node) &&
      !isElement(seenIn(page, before, end) as Range | Element)
    )
      continue;
    return edgeOf(last, "end");
  }
  return null;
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
 * where it goes on past it.
 */
function breakIn(node: Node, isEnd: boolean): SelectionPoint | null {
  if (node.nodeType === 3)
    return feedIn(node as Text, 0, (node as Text).length, isEnd);
  if (!isElement(node) || UNREAD.has(node.localName)) return null;
  const style = getComputedStyle(node);
  if (isOutOfLine(style)) return null;
  const parent = node.parentNode as Node;
  const at = [...parent.childNodes].indexOf(node);
  const beside = { node: parent, offset: isEnd ? at : at + 1 };
  if (node.localName === "br") return beside;
  // A tag's icon is a block by its style and stands beside the tag's words: an item with words of its own is a
  // paragraph of its own there, in every browser.
  if (!isInLine(style.display))
    return isBoxInLine(drawnIn(node)) && !hasWords(node) ? null : beside;
  if (PICTURES.has(node.localName) || isUnselectable(style)) return null;
  const kids = kidsOf(node);
  for (const kid of isEnd ? kids : kids.reverse()) {
    const stop = breakIn(kid, isEnd);
    // A box with rows in it is come to as a whole.
    if (stop !== null) return isBoxInLine(node) ? beside : stop;
  }
  return null;
}

/**
 * Where the paragraph `seen` is in ends, or begins, and no further than the edge of `region`. One that comes
 * from `other`, outside a box that is placed by itself, is not that box's own.
 */
function edgeOfParagraph(
  seen: Range | Element,
  isEnd: boolean,
  region: Element,
  other: Node,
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
    for (const kid of isEnd
      ? kids.slice(here + 1)
      : kids.slice(0, here).reverse()) {
      const stop = breakIn(kid, isEnd);
      if (stop !== null) return stop;
    }
    if (isElement(box)) {
      const style = getComputedStyle(box);
      const isPassed = isOutOfLine(style) && !within(box, other);
      if (box === region || !(isPassed || isInLine(style.display))) {
        const node = box.shadowRoot ?? box;
        return { node, offset: isEnd ? node.childNodes.length : 0 };
      }
    }
    at = box;
  }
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
  const region = here && regionOf(here.node);
  if (seen === null || here === null || region === null) return now;
  // What is written in keeps its own selection.
  if ((parentOf(here.node) as HTMLElement | null)?.isContentEditable)
    return now;
  const other = isEnd ? start.node : end.node;
  const edge = edgeOfParagraph(seen, isEnd, region, other);
  const more = isEnd
    ? seenIn(page, here, edge)
    : seenIn(page, edge, here, true);
  return edgeOf(more, isEnd ? "end" : "start") ?? now;
}

/**
 * The paragraphs the mouse took, where the browser may have the selection of them, `now`, end elsewhere:
 * past them, or short of them. `regionOf` tells the region a place is in, outside of which nothing is changed.
 */
function askedOf(
  now: Ends,
  picked: Range,
  mouse: MouseAt[],
  regionOf: (node: Node) => Element | null,
): Ends {
  const back = overrunOf(now.start, now.end, picked, mouse);
  const isBack = back !== null && regionOf(back.node) !== null;
  const ends = { start: now.start, end: isBack ? back : now.end };
  return {
    start: reachOf(ends, false, regionOf),
    end: reachOf(ends, true, regionOf),
  };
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
 * Has `selection` be the paragraphs `press` asked for, no less and no more, once its button is up, and says
 * whether that took a change: `ends` are the selection's, null for none, `rangeOf` gives a range round
 * them, and `regionOf` the region a place is in, null for one a selection may not be changed in.
 *
 * Not while the button is down, as a selection set by a script goes on by the letter: the next
 * paragraph the mouse is dragged to would be cut off under it. A Shift click after it would be
 * too, so there the paragraph clicked is taken whole again.
 */
export function keepToParagraphs(
  press: Press,
  selection: Selection,
  ends: AbstractRange | null,
  rangeOf: (ends: AbstractRange) => Range,
  regionOf: (node: Node) => Element | null,
): boolean {
  const { from, to, taken } = press;
  // Read once, whatever comes of it: a select-all after it is the keyboard's.
  press.to = null;
  // A press that left the selection alone, on a button beside it, says nothing about it.
  if (!press.byParagraph || to === null || ends === null) return false;
  if (isSame(press.found, marksOf(selection))) return false;
  const now = {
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
    taken.left = marksOf(selection);
    return true;
  }
  const asked = askedOf(now, rangeOf(ends), [from, to], regionOf);
  const isSet = asked.start !== now.start || asked.end !== now.end;
  if (isSet) setTo(selection, now, asked);
  const left = marksOf(selection);
  if (taken !== null) press.taken = { ...taken, left, isSet };
  else if (!isFirefox()) press.taken = { ...asked, left, isSet };
  return isSet;
}
