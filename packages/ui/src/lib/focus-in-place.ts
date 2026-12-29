import { useInsertionEffect } from "react";
import { bringsKeyboard } from "./keyboard.ts";
import { isCovered } from "./layout-viewport.ts";
import { documentOf, isShadowRoot, windowOf } from "./other-window.ts";
import { isTouchWebKit } from "./platform.ts";
import { followViewport, viewportStrips } from "./viewport-strips.ts";

// Safari on an iPhone scrolls the page so that a field that takes the focus stands in the middle of what
// the keyboard leaves, whether or not it was in sight, and leaves the page there once the keyboard has
// gone. For a field in the page that is right. One in a bar that is pinned to the window, or that rides
// the keyboard, goes nowhere by it: only the page behind has moved (UI-762).
//
// It leaves the page alone for a field given the focus with `preventScroll`, which it notes once for
// each time a field comes to hold it, in the turn its keyboard is asked for (WebKit's
// WebPage::elementDidFocus and -[WKContentView _elementDidFocus:…], read on the branches of 26 and 27):
//
// - Safari 26 goes by the first focus it is told of. It is told between the field's `focus` and its
//   `focusin` (Element::dispatchFocusEvent), so a second focus given from the first of the two is the
//   first it hears, and one from the second comes too late.
// - Safari 27 goes by the last one before it draws. So one more is given after: once the script that gave
//   the focus is through, and as the finger lets go, a tap's own coming between. Once it is through and no
//   sooner: a selection set in an element that can be edited gives that the focus again by itself, without
//   `preventScroll` (FrameSelection::setFocusedElementIfNeeded), and CodeMirror sets one right after. On
//   27.3 an editor given the focus with `preventScroll` was scrolled to for it, and an <input> was not.
//   Both are still in the reader's gesture. A frame later is too late, though it would count: outside of
//   one, the last focus says that nobody is at the page, and no keyboard comes. With the keyboard up
//   already, going from one field to the next, 27 goes by the first as 26 does.
//
// A focus given again to what has it moves nothing and fires no event.

/** How much of the window a keyboard leaves at the least, held upright and on its side. */
const LEFT_UPRIGHT = 0.45;
const LEFT_ON_ITS_SIDE = 1 / 3;

/** How long after a field takes the focus its keyboard may still be on its way. */
const KEYBOARD_MS = 1000;

/** What is kept between the caret's line and the edge of what is in sight. */
const CARET_ROOM = 8;

const parentOf = (el: Element): Element | null => {
  if (el.parentElement !== null) return el.parentElement;
  const root = el.getRootNode();
  return isShadowRoot(root) ? root.host : null;
};

const scrolls = ({ overflowY }: CSSStyleDeclaration) =>
  /^(?:auto|scroll|overlay)$/.test(overflowY);

/** What scrolls `el` within the page, if anything does before the page itself. */
function scrollerOf(el: Element): Element | null {
  const { body, documentElement } = el.ownerDocument;
  for (let at = parentOf(el); at !== null; at = parentOf(at)) {
    if (at === body || at === documentElement) return null;
    if (scrolls(getComputedStyle(at))) return at;
  }
  return null;
}

/** What rises with a keyboard by itself and is not marked: a phone's menu, by menu-sheet/room.ts. */
const rising = new WeakSet<Element>();

/**
 * The bar or the sheet round `field` that keeps it in sight over a keyboard by itself, wherever the page
 * is scrolled to; null for a field that Safari has to scroll to.
 *
 * One marked `data-vv-follow` rides the keyboard, as a phone's menu does. Any other is taken for one only
 * where the field is so near the top of the window that no keyboard reaches it: pinned to the foot, or in
 * the middle, it would end up behind the keys. A `sticky` bar that has not come to its edge yet is a part
 * of the page like any other.
 */
function pinnedRound(field: Element): Element | null {
  const view = windowOf(field);
  const { layout, shown } = viewportStrips(view);
  const height = layout.foot - layout.top;
  const least = height > view.innerWidth ? LEFT_UPRIGHT : LEFT_ON_ITS_SIDE;
  const reach = isCovered(view) ? shown.foot : layout.top + height * least;
  const isClear = field.getBoundingClientRect().bottom <= reach;

  let at: Element | null = field;
  while (at !== null) {
    if (rising.has(at)) return at;
    const style = getComputedStyle(at);
    const isRiding = at.hasAttribute("data-vv-follow");
    if (style.position === "fixed") return isRiding || isClear ? at : null;
    if (style.position === "sticky") {
      const scroller = scrollerOf(at);
      if (scroller === null) {
        // At its foot it rises wherever it stands now, there or higher up.
        if (isRiding && style.bottom !== "auto") return at;
        const top = at.getBoundingClientRect().top - layout.top;
        const isAtTop = Math.abs(top - Number.parseFloat(style.top)) <= 1;
        return isAtTop && isClear ? at : null;
      }
      // Pinned to that alone, which may itself be pinned to the window.
      at = scroller;
    } else at = parentOf(at);
  }
  return null;
}

/** Whether `field` has the focus, in the page or in a shadow root of its own. */
const hasFocus = (field: Element) =>
  (field.getRootNode() as Document | ShadowRoot).activeElement === field;

/** How tall a line of `field` is, near enough: what `normal` comes to is not told. */
const lineHeightOf = (field: HTMLElement): number => {
  const { lineHeight, fontSize } = getComputedStyle(field);
  return (
    Number.parseFloat(lineHeight) || 1.5 * (Number.parseFloat(fontSize) || 16)
  );
};

/**
 * The line the caret is on. A text field does not say which that is. It is the one that was tapped, and as
 * the finger may have been on its upper edge or its lower one, a line's height either way; where a script
 * gave the focus, it is the whole field.
 */
function caretLine(field: HTMLElement, tapped: number | null) {
  if (tapped !== null) {
    const at = field.getBoundingClientRect().top + tapped - field.scrollTop;
    const height = lineHeightOf(field);
    return { top: at - height, bottom: at + height };
  }
  if (!field.isContentEditable) return field.getBoundingClientRect();
  const selection = documentOf(field).getSelection();
  const node = selection?.focusNode;
  if (selection == null || node == null || !field.contains(node)) return null;
  const caret = documentOf(field).createRange();
  caret.setStart(node, selection.focusOffset);
  const { top, bottom } = caret.getBoundingClientRect();
  if (bottom > top) return { top, bottom };
  // On an empty line, or between two, a caret has no box in WebKit.
  const line = node.nodeType === 1 ? (node as Element) : node.parentElement;
  return line === null || line === field ? null : line.getBoundingClientRect();
}

/** Whether `el` is `sticky` and stands at an edge of `scroller`, whose scrolling moves it no further. */
function isHeldAtEdge(el: Element, scroller: Element): boolean {
  const { position, top, bottom } = getComputedStyle(el);
  if (position !== "sticky") return false;
  const { paddingTop, paddingBottom } = getComputedStyle(scroller);
  const box = el.getBoundingClientRect();
  const start = scroller.getBoundingClientRect().top + scroller.clientTop;
  const over = box.top - start - (Number.parseFloat(paddingTop) || 0);
  const under =
    start +
    scroller.clientHeight -
    (Number.parseFloat(paddingBottom) || 0) -
    box.bottom;
  // `auto` is not a number, and near to none.
  return (
    Math.abs(over - Number.parseFloat(top)) <= 1 ||
    Math.abs(under - Number.parseFloat(bottom)) <= 1
  );
}

/**
 * What scrolls in `bar` round `field`, the field itself among them, from the inside out, and what each has
 * between it and the field, or the next of them. Whether that is held at its edge is asked before each
 * scroll: a menu's filter stays at the top of a menu that scrolls whole (UI-766), and may come there only as
 * the menu is scrolled to its rows, the focus in it already (UI-768).
 */
function scrollersIn(bar: Element, field: HTMLElement) {
  const found = new Map<HTMLElement, Element[]>();
  let within: Element[] = [];
  let at: Element | null = field;
  while (at !== null) {
    if (scrolls(getComputedStyle(at))) {
      found.set(at as HTMLElement, within);
      within = [];
    }
    within.push(at);
    at = at === bar ? null : parentOf(at);
  }
  return found;
}

/** The least that is left of what scrolls in a bar, two lines or so. */
const LEAST = 64;

/**
 * Keeps `bar` no taller than what a keyboard leaves, by what scrolls in it. Riding the keyboard, a taller
 * one runs out over the top of the window, and the start of its text with it: no scrolling brings that
 * down. `squeeze` is given where what is in sight begins.
 */
function squeezer(bar: Element, scroller: HTMLElement | undefined) {
  let was: string | null = null;
  let full = 0;
  let cap = 0;
  let isRigid = scroller === undefined;
  const undo = () => {
    if (scroller !== undefined && was !== null) scroller.style.maxHeight = was;
    was = null;
  };
  const squeeze = (from: number) => {
    if (scroller === undefined || isRigid) return;
    const top = bar.getBoundingClientRect().top;
    const over = from - top;
    if (was === null) {
      if (over < 1) return;
      was = scroller.style.maxHeight;
      full = scroller.offsetHeight;
      cap = full;
    } else if (Math.abs(over) < 1) return;
    cap = Math.max(LEAST, cap - over);
    if (cap >= full) {
      undo();
      return;
    }
    scroller.style.maxHeight = `${cap}px`;
    // One of a height of its own does not follow what is in it.
    if (over >= 1 && Math.abs(bar.getBoundingClientRect().top - top) < 1) {
      isRigid = true;
      undo();
    }
  };
  return { squeeze, undo };
}

/**
 * Keeps `bar` and the caret's line in what is in sight as the keyboard comes, and as the phone is turned
 * with it up, which Safari no longer does. What scrolls inside the bar is made shorter and scrolled for it,
 * never the page. It stays so until the bar goes back down, not until `field` lets the focus go, some frames
 * before: the text would jump between the two.
 */
function keepInSight(
  field: HTMLElement,
  bar: Element,
  tapped: { at: number | null },
): () => void {
  const view = windowOf(field);
  const scrollers = scrollersIn(bar, field);
  const { squeeze, undo } = squeezer(bar, [...scrollers.keys()][0]);
  const controller = new AbortController();
  const { signal } = controller;
  const end = () => controller.abort();
  let width = view.innerWidth;
  let until = performance.now() + KEYBOARD_MS;
  let left = Number.POSITIVE_INFINITY;
  const read = () => {
    if (signal.aborted) return;
    const { layout, shown } = viewportStrips(view);
    const isUp = shown.foot - shown.top < layout.foot - layout.top - 1;
    if (performance.now() - left > (isUp ? KEYBOARD_MS : 0)) {
      end();
      return;
    }
    if (!isUp) {
      undo();
      return;
    }
    squeeze(shown.top);
    if (view.innerWidth !== width) {
      width = view.innerWidth;
      until = performance.now() + KEYBOARD_MS;
      // Its lines are broken elsewhere now.
      tapped.at = null;
    }
    if (performance.now() > until) return;
    for (const [at, within] of scrollers) {
      if (within.some((el) => isHeldAtEdge(el, at))) continue;
      const line = caretLine(field, tapped.at);
      if (line === null) return;
      const box = at.getBoundingClientRect();
      const top = Math.max(shown.top, box.top) + CARET_ROOM;
      const foot = Math.min(shown.foot, box.bottom) - CARET_ROOM;
      // A whole field that is taller than what is seen of it, or that is itself what scrolls.
      if (line.bottom - line.top > foot - top) continue;
      const was = at.scrollTop;
      if (line.top < top) at.scrollTop -= top - line.top;
      else if (line.bottom > foot) at.scrollTop += line.bottom - foot;
      // Held there by now, or by something else: it would be scrolled on at every frame, for nothing.
      if (
        at.scrollTop !== was &&
        caretLine(field, tapped.at)?.top === line.top
      ) {
        at.scrollTop = was;
        scrollers.delete(at);
      }
    }
  };
  const unfollow = followViewport(view, read);
  signal.addEventListener("abort", () => {
    unfollow();
    undo();
  });
  // On the bar and not the document, where WebKit works the whole page's style out anew for the first
  // listener of a kind.
  const options = { capture: true, passive: true, signal };
  const leave = () => {
    until = 0;
  };
  bar.addEventListener(
    "focusout",
    () => {
      leave();
      left = performance.now();
    },
    options,
  );
  // The reader's own from here on.
  for (const type of ["touchstart", "keydown"])
    bar.addEventListener(type, leave, options);
  // The keyboard may be up already, and another field have had the bar fitted for it.
  read();
  return end;
}

const holds = new WeakMap<Document, { count: number; stop: () => void }>();

function start(doc: Document): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const known = new WeakSet<Element>();
  /** Where in its own text the field that has the focus was tapped, down from its top. */
  const tapped: { at: number | null } = { at: null };
  let letBarBe = () => {};

  const again = (field: HTMLElement) => {
    if (hasFocus(field)) field.focus({ preventScroll: true });
  };
  doc.addEventListener(
    // It does not bubble, and is captured.
    "focus",
    (event) => {
      const [field] = event.composedPath();
      if (!bringsKeyboard(field)) return;
      tapped.at = null;
      const bar = pinnedRound(field);
      // A tap on one that has the focus and no keyboard, given it as the page loaded, asks for the page to
      // be scrolled as well, and there is no `focus` event for it.
      if (!known.has(field)) {
        known.add(field);
        const press = { passive: true, signal };
        field.addEventListener(
          "mousedown",
          () => {
            if (pinnedRound(field) !== null) again(field);
          },
          press,
        );
        field.addEventListener(
          "mouseup",
          ({ clientY }) => {
            if (pinnedRound(field) === null) return;
            if (!field.isContentEditable)
              tapped.at =
                clientY - field.getBoundingClientRect().top + field.scrollTop;
            again(field);
          },
          press,
        );
      }
      if (bar === null) return;
      // The first that Safari 26 is told of, then the last that 27 is.
      again(field);
      queueMicrotask(() => again(field));
      letBarBe();
      letBarBe = keepInSight(field, bar, tapped);
    },
    { capture: true, signal },
  );
  return () => {
    letBarBe();
    controller.abort();
  };
}

/**
 * Has an iPhone leave the page where it is as a field in a bar that is pinned to the window takes the
 * focus, whoever gives it: a finger, a script, an `autoFocus`, until the returned function is called. A
 * field in the page itself is scrolled to as ever, and no other browser is any different.
 *
 * `useVisualViewportInsets` holds it for the app's own bars, and each field of this library for itself.
 * `riser` is a surface that rises with the keyboard without being marked `data-vv-follow`.
 */
export function holdFocusInPlace(
  doc: Document = document,
  riser?: Element,
): () => void {
  if (!isTouchWebKit()) return () => {};
  const held = holds.get(doc) ?? { count: 0, stop: start(doc) };
  holds.set(doc, held);
  held.count += 1;
  if (riser !== undefined) rising.add(riser);
  return () => {
    if (riser !== undefined) rising.delete(riser);
    held.count -= 1;
    if (held.count > 0) return;
    held.stop();
    holds.delete(doc);
  };
}

/**
 * `holdFocusInPlace` for as long as a component is mounted, for one with a field that may stand in a pinned
 * bar, where the app may have no `useVisualViewportInsets`. It is there before React gives an `autoFocus`.
 */
export function useFocusInPlace(): void {
  useInsertionEffect(() => holdFocusInPlace(), []);
}
