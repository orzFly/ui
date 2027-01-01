import { documentOf, isElement, isShadowRoot } from "../../lib/other-window.ts";
import { isFirefox } from "../../lib/platform.ts";

/** One end of a selection: a boundary point, as a `Range`'s start or end is. */
export type SelectionPoint = { node: Node; offset: number };

/** Elements whose text a reader never selects: a form control's value, a script, a stylesheet. */
export const UNREAD: ReadonlySet<string> = new Set([
  "input",
  "textarea",
  "select",
  "script",
  "style",
  "template",
]);

/** Elements seen whole: a picture, a frame. Text in one, an SVG's, is a picture's. */
export const PICTURES: ReadonlySet<string> = new Set([
  "img",
  "svg",
  "canvas",
  "video",
  "iframe",
  "object",
  "embed",
]);

/** The element `node` stands in as the page draws it, which it has what is handed down from. */
function aroundOf(node: Node): Element | null {
  let at = drawnIn(node);
  while (at !== null && !isElement(at)) at = drawnIn(at);
  return at;
}

/**
 * What the page says of whether the words in `el`, of this style, can be selected, `auto` where that is left open.
 *
 * Safari knew the prefixed name alone until iOS 27.3, and hands that one down. Since then it has both, as two
 * properties: `user-select` goes first and is handed to nobody, and where it is not written the prefixed one goes, but
 * only where that is written. One that is not what is round `el` has was written there; one that is may have been
 * too, which nothing tells (UI-805).
 */
function ruleOf(el: Element, style: CSSStyleDeclaration): string | undefined {
  const { userSelect: rule, webkitUserSelect: prefixed } = style;
  if (rule !== "auto" || !prefixed || prefixed === "auto")
    return rule ?? prefixed;
  const around = aroundOf(el);
  return around !== null &&
    getComputedStyle(around).webkitUserSelect === prefixed
    ? "auto"
    : prefixed;
}

/**
 * Whether `auto` in what cannot be selected was written there. Chrome hands what is round it down, so it was; Firefox
 * leaves it to be looked up, as does Safari once it has the two names as two properties.
 */
function isAutoWritten(el: Element): boolean {
  if (isFirefox()) return false;
  const { style } = documentOf(el).createElement("i");
  style.webkitUserSelect = "none";
  return style.userSelect === "none";
}

/** Whether `rule`, `el`'s, has words selected whatever is round them. */
const isOwnRule = (el: Element, rule: string | undefined): boolean =>
  /^(text|all|contain)$/.test(rule ?? "") ||
  (rule === "auto" && isAutoWritten(el));

/**
 * Whether a reader can select the words straight in `el`, of this style, `isIn` telling it of the element round
 * it. One that cannot be selected may hold what can: a link to press with a person's name in it to copy (UI-799).
 */
export function isSelectableIn(
  el: Element,
  style: CSSStyleDeclaration,
  isIn: boolean,
): boolean {
  const rule = ruleOf(el, style);
  return rule !== "none" && (isIn || isOwnRule(el, rule));
}

/** Whether a reader can select the words straight in what is round `node`. */
export function isInSelectable(node: Node): boolean {
  for (let at = aroundOf(node); at !== null; at = aroundOf(at)) {
    const rule = ruleOf(at, getComputedStyle(at));
    if (rule === "none") return false;
    if (isOwnRule(at, rule)) return true;
  }
  return true;
}

/** Whether an element of this style is a box of a pixel, which holds words for a screen reader alone. */
function isSpokenOnly(style: CSSStyleDeclaration): boolean {
  return (
    style.position === "absolute" &&
    style.width === "1px" &&
    style.height === "1px"
  );
}

/** The last box `seen` draws that has a size, a letter's only one; undefined once it is gone. */
export function boxOf(seen: Range | Element): DOMRect | undefined {
  return [...seen.getClientRects()].findLast(
    ({ width, height }) => width > 0 && height > 0,
  );
}

/** Whether the page draws the words straight in `el`. In an engine with no `checkVisibility` it is taken to. */
function isDrawn(el: Element | null): boolean {
  if (el?.checkVisibility?.({ checkVisibilityCSS: true }) !== false)
    return true;
  const { display, visibility } = getComputedStyle(el);
  if (display !== "contents" || /^(hidden|collapse)$/.test(visibility))
    return false;
  // It says no of what is `display: contents` too, for want of a box: the words in it are in the next one's.
  let box = parentOf(el);
  while (box !== null && getComputedStyle(box).display === "contents")
    box = parentOf(box);
  return box?.checkVisibility() !== false;
}

/** The letter of `text` between `from` and `to` that is seen nearest to `to`, or, `first`, to `from`. */
function letterIn(
  text: Text,
  from: number,
  to: number,
  first: boolean,
): Range | null {
  if (text.data.slice(from, to).trim() === "") return null;
  if (!isDrawn(text.parentElement)) return null;
  const range = text.ownerDocument.createRange();
  range.setStart(text, from);
  range.setEnd(text, to);
  if (boxOf(range) === undefined) return null;
  // One more character at a time until there is a box: an accent, or half an emoji, has none alone.
  let near = first ? from : to;
  for (let far = near; first ? far < to : far > from; ) {
    const at = first ? far : far - 1;
    const isSpace = /\s/.test(text.data.charAt(at));
    far += first ? 1 : -1;
    if (isSpace && Math.abs(far - near) === 1) {
      near = far;
      continue;
    }
    range.setStart(text, Math.min(near, far));
    range.setEnd(text, Math.max(near, far));
    if (boxOf(range) !== undefined) return range;
  }
  return null;
}

/** The element `node` hangs from: a shadow root's host for the root and the nodes at its top. */
// By node type throughout, never `instanceof`: a region in another window's
// document (a Picture-in-Picture window, a frame) is of that window's realm.
export function parentOf(node: Node): Element | null {
  const parent = isShadowRoot(node) ? node : node.parentNode;
  if (isShadowRoot(parent)) return parent.host;
  return isElement(parent) ? parent : null;
}

/** Whether `node` is `el` or inside it, shadow roots included. */
export function within(el: Element, node: Node): boolean {
  for (let at: Node | null = node; at !== null; at = parentOf(at)) {
    if (at === el) return true;
  }
  return false;
}

/** `node`, then the host of each shadow root around it, innermost first. */
export function hostsOf(node: Node): Node[] {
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

/**
 * What `node` stands in as the page draws it: a shadow root's host for the root, and the slot for what
 * a host takes into one (a diff's title).
 */
export function drawnIn(node: Node): Node | null {
  if (isShadowRoot(node)) return node.host;
  return (node as Element).assignedSlot ?? node.parentNode;
}

/**
 * What is drawn in `node`, or in its shadow root, and what of the page's a slot takes in, or its own where it takes
 * none. A slot in a slot is one of these itself, as `drawnIn` has it.
 */
export function kidsOf(node: Node): Node[] {
  const content = isElement(node) ? (node.shadowRoot ?? node) : node;
  const taken =
    isElement(content) && content.localName === "slot"
      ? (content as HTMLSlotElement).assignedNodes()
      : [];
  return taken.length > 0 ? taken : [...content.childNodes];
}

/**
 * The place right before `node`, or, `isAfter`, after it, among what is drawn beside it. It is one to look
 * from: in a slot it is none a selection can have.
 */
export function besideOf(node: Node, isAfter: boolean): SelectionPoint {
  const box = drawnIn(node) as Node;
  return { node: box, offset: kidsOf(box).indexOf(node) + (isAfter ? 1 : 0) };
}

/** Where `point` is drawn: one among what a host has slots for is in the slot. */
export function drawnAt(point: SelectionPoint): SelectionPoint {
  const { node, offset } = point;
  if (!isElement(node) || node.shadowRoot === null) return point;
  const after = node.childNodes[offset];
  const before = node.childNodes[offset - 1];
  if ((after as Element | undefined)?.assignedSlot)
    return besideOf(after as Node, false);
  if ((before as Element | undefined)?.assignedSlot)
    return besideOf(before as Node, true);
  return point;
}

/** `node` and every box around it as the page draws them. */
export function boxesAround(node: Node): Set<Node> {
  const boxes = new Set<Node>();
  for (let at: Node | null = node; at !== null; at = drawnIn(at)) boxes.add(at);
  return boxes;
}

/**
 * Whether `a` is drawn after `b`. The document's order, in which a selection's ends are told, is another one where
 * there are slots: a shadow root comes before all that its host takes into them, so a line of code below a note is
 * before the note, and two notes are as they were written, not as the lines they are on.
 */
export function isDrawnAfter(a: SelectionPoint, b: SelectionPoint): boolean {
  const from = drawnAt(a);
  const to = drawnAt(b);
  const around = boxesAround(to.node);
  let box: Node | null = from.node;
  let inFrom: Node | null = null;
  while (box !== null && !around.has(box)) {
    inFrom = box;
    box = drawnIn(box);
  }
  // A host draws nothing beside its shadow root, so a place among what is in it is neither before that nor after.
  if (box === null || (isElement(box) && box.shadowRoot !== null)) return false;
  let inTo: Node | null = null;
  for (let at = to.node; at !== box; at = drawnIn(at) as Node) inTo = at;
  const kids = kidsOf(box);
  // A place between two nodes is half a step before the second.
  const at = (kid: Node | null, offset: number) =>
    kid === null ? offset - 0.5 : kids.indexOf(kid);
  return at(inFrom, from.offset) > at(inTo, to.offset);
}

/**
 * What a reader sees last of the text between `from` and `to` in `scope`, or, `first`, sees
 * first: a letter, as a range of its own, or a picture. A selection may end at the start of the
 * next line or block, with nothing on it picked, or on spaces the page draws none of. Shadow roots
 * are looked into, and what is not drawn, or cannot be selected, is passed over. Null where it
 * holds nothing but space, or `to` comes before `from`.
 *
 * The range follows its letter as the page moves, so it is looked for once a selection is.
 */
export function seenIn(
  scope: Element,
  from: SelectionPoint,
  to: SelectionPoint,
  first = false,
): Range | Element | null {
  const start = drawnAt(from);
  const end = drawnAt(to);
  const [near, far] = first ? [start, end] : [end, start];
  // From the near end on: everything beyond it is passed over but for the boxes holding it.
  const holding = boxesAround(near.node);
  const holdingFar = boxesAround(far.node);
  let inside = false;
  let done = false;
  /** Goes by `node` with nothing in it seen, an end of the selection perhaps. */
  const pass = (node: Node) => {
    if (holding.has(node)) inside = true;
    if (holdingFar.has(node)) done = true;
    return null;
  };
  const visit = (node: Node, isIn: boolean): Range | Element | null => {
    if (!inside && !holding.has(node)) {
      if (holdingFar.has(node)) done = true;
      return null;
    }
    if (node.nodeType === 3) {
      const text = node as Text;
      if (node === near.node) inside = true;
      if (node === far.node) done = true;
      if (!isIn) return null;
      return letterIn(
        text,
        node === start.node ? start.offset : 0,
        node === end.node ? end.offset : text.length,
        first,
      );
    }
    let content: Node = node;
    if (isElement(node)) {
      if (UNREAD.has(node.localName)) return pass(node);
      const style = getComputedStyle(node);
      if (style.display === "none" || isSpokenOnly(style)) return pass(node);
      isIn = isSelectableIn(node, style, isIn);
      if (PICTURES.has(node.localName)) {
        if (!isIn) return pass(node);
        if (!holding.has(node)) return boxOf(node) === undefined ? null : node;
      }
      if (node.shadowRoot !== null) content = node.shadowRoot;
    }
    const kids = kidsOf(content);
    for (let i = 0; i <= kids.length; i++) {
      const at = first ? i : kids.length - i;
      if (content === near.node && at === near.offset) inside = true;
      if (content === far.node && at === far.offset) done = true;
      const kid = kids[first ? at : at - 1];
      if (done || kid === undefined) break;
      const seen = visit(kid, isIn);
      if (seen !== null) return seen;
      if (done) break;
    }
    // Beside a shadow root's content, in the light children it does not draw.
    if (node === near.node) inside = true;
    return null;
  };
  return visit(scope, isInSelectable(scope));
}

/** Where a letter, or a picture, starts or ends; null for none. */
export function edgeOf(
  seen: Range | Element | null,
  edge: "start" | "end",
): SelectionPoint | null {
  if (seen === null) return null;
  if (!isElement(seen)) {
    const { startContainer, startOffset, endOffset } = seen as Range;
    // A letter's range is within one text.
    return {
      node: startContainer,
      offset: edge === "start" ? startOffset : endOffset,
    };
  }
  const parent = seen.parentNode;
  if (parent === null) return null;
  const at = [...parent.childNodes].indexOf(seen);
  return { node: parent, offset: edge === "start" ? at : at + 1 };
}

/** The node a letter, or a picture, is: the text it is of, or the picture itself. */
export function nodeOf(seen: Range | Element): Node {
  return isElement(seen) ? seen : (seen as Range).startContainer;
}

/** Where a letter, or a picture, stands: the text it is of, or what holds the picture. */
export function placeOf(seen: Range | Element | null): Node | null {
  if (seen === null) return null;
  return isElement(seen) ? parentOf(seen) : (seen as Range).startContainer;
}
