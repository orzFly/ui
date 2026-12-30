import { documentOf, isElement } from "../../lib/other-window.ts";
import {
  boxesAround,
  edgeOf,
  hostsOf,
  parentOf,
  placeOf,
  type SelectionPoint,
  seenIn,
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
  /** Whether it selects by the paragraph: three clicks do, and a Shift click after them. */
  byParagraph: boolean;
  /** The selection as the press found it. */
  found: Marks;
  /** The paragraphs of the clicks this goes on from, where their selection was set here, and `left` as this. */
  cut: (Ends & { left: Marks }) | null;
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
  if (!down.shiftKey || !before?.byParagraph)
    return { from, to: null, byParagraph: false, found, cut: null };
  const isAsLeft = before.cut !== null && isSame(before.cut.left, found);
  return { ...before, to: null, found, cut: isAsLeft ? before.cut : null };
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

/** The paragraphs the mouse took, where the browser may have the selection of them, `ends`, end elsewhere. */
function askedOf({ start, end }: Ends, picked: Range, mouse: MouseAt[]): Ends {
  return { start, end: overrunOf(start, end, picked, mouse) ?? end };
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
 * Takes back what the browser selected past the paragraphs `press` asked for, once its button is
 * up, and says whether it did: `ends` are the selection's, null for none, `rangeOf` gives a range
 * round them, and `isOurs` tells the places a selection may be changed in.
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
  isOurs: (node: Node) => boolean,
): boolean {
  const { from, to, cut } = press;
  // Read once, whatever comes of it: a select-all after it is the keyboard's.
  press.to = null;
  // A press that left the selection alone, on a button beside it, says nothing about it.
  if (!press.byParagraph || to === null || ends === null) return false;
  if (isSame(press.found, marksOf(selection))) return false;
  const now = {
    start: { node: ends.startContainer, offset: ends.startOffset },
    end: { node: ends.endContainer, offset: ends.endOffset },
  };
  if (cut !== null) {
    const isUp =
      now.start.node !== cut.start.node ||
      now.start.offset !== cut.start.offset;
    select(
      selection,
      isUp ? { ...now, end: cut.end } : { ...now, start: cut.start },
      isUp,
    );
    selection.modify(
      "extend",
      isUp ? "backward" : "forward",
      "paragraphboundary",
    );
    cut.left = marksOf(selection);
    return true;
  }
  const asked = askedOf(now, rangeOf(ends), [from, to]);
  if (asked.end === now.end || !isOurs(asked.end.node)) return false;
  setTo(selection, now, asked);
  press.cut = { ...asked, left: marksOf(selection) };
  return true;
}
