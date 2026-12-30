import { useInsertionEffect } from "react";
import { sel } from "../names/index.ts";
import { bringsKeyboard, focusedIn, hasFocus } from "./keyboard.ts";
import { isCovered, type Strip } from "./layout-viewport.ts";
import { documentOf, windowOf } from "./other-window.ts";
import { isWithin, parentOf, scrollerOf, scrolls } from "./pinned.ts";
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
// - A tap on a field's <label> gives the focus last of all, once every event of the tap is through
//   (HTMLLabelElement::defaultEventHandler), and a microtask then runs before Safari is told of it. The
//   `focusin` that follows is the one place left for a last one, in the gesture still.
//
// A focus given again to what has it moves nothing and fires no event.

/** How much of the window a keyboard leaves at the least, held upright and on its side. */
const LEFT_UPRIGHT = 0.45;
const LEFT_ON_ITS_SIDE = 1 / 3;

/** How long after a field takes the focus its keyboard may still be on its way. */
const KEYBOARD_MS = 1000;

/** What is kept between the caret's line and the edge of what is in sight. */
const CARET_ROOM = 8;

/** What rises with a keyboard by itself and is not marked: a phone's menu, by menu-sheet/room.ts. */
const rising = new WeakSet<Element>();

/**
 * And a dialog and a sheet, by dialog/room.ts, and a popover, by popover/over-keyboard.ts. Known by their
 * class: React gives an `autoFocus` in one before anything of the library's has been handed the surface. Each
 * keeps to what the keyboard leaves, by its height too, so nothing in one is made shorter for it, and what
 * shows of a line is what its own scrollers show, the surface on its way in or not.
 */
const FITTED = [
  sel("orz-dialog-content"),
  sel("orz-sheet-content"),
  `${sel("orz-popover-content")}:not([data-form="sheet"])`,
].join(", ");

/**
 * The bar or the sheet round `field` that keeps it in sight over a keyboard by itself, wherever the page
 * is scrolled to; null for a field that Safari has to scroll to.
 *
 * One marked `data-vv-follow` rides the keyboard, as a phone's menu does. Any other is taken for one only
 * where the field is so near the top of the window that no keyboard reaches it: pinned to the foot, or in
 * the middle, it would end up behind the keys. A `sticky` bar that has not come to its edge yet is a part
 * of the page like any other.
 */
export function pinnedRound(field: Element): Element | null {
  const view = windowOf(field);
  const { layout, shown } = viewportStrips(view);
  const height = layout.foot - layout.top;
  const least = height > view.innerWidth ? LEFT_UPRIGHT : LEFT_ON_ITS_SIDE;
  const reach = isCovered(view) ? shown.foot : layout.top + height * least;
  const isClear = field.getBoundingClientRect().bottom <= reach;

  let at: Element | null = field;
  while (at !== null) {
    if (rising.has(at) || at.matches(FITTED)) return at;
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

/** How tall a line of `field` is, near enough: what `normal` comes to is not told. */
const lineHeightOf = (field: HTMLElement): number => {
  const { lineHeight, fontSize } = getComputedStyle(field);
  return (
    Number.parseFloat(lineHeight) || 1.5 * (Number.parseFloat(fontSize) || 16)
  );
};

/**
 * The line the caret is on. A text area does not say which that is. It is the one that was tapped, and as
 * the finger may have been on its upper edge or its lower one, a line's height either way; where a script
 * gave the focus, it is the whole field, as it is of one line.
 */
function caretLine(field: HTMLElement, tapped: number | null) {
  if (tapped !== null && field.tagName !== "INPUT") {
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

/** What of a text area's looks breaks its lines where they are. */
const LINE_STYLES = [
  "font",
  "letter-spacing",
  "word-spacing",
  "text-indent",
  "text-transform",
  "tab-size",
  "line-height",
  "direction",
  "padding",
  "word-break",
];

/**
 * How far down its own text the caret of a text area is, from the area's top, which no browser says: the text
 * up to it is laid out once more, in the same lines.
 */
function caretDown(field: HTMLTextAreaElement): number {
  const doc = documentOf(field);
  const style = getComputedStyle(field);
  const copy = doc.createElement("div");
  copy.style.cssText = `all:initial;position:fixed;top:0;visibility:hidden;box-sizing:border-box;width:${field.clientWidth}px;white-space:pre-wrap;overflow-wrap:break-word`;
  for (const name of LINE_STYLES)
    copy.style.setProperty(name, style.getPropertyValue(name));
  // A line that is still empty has a height with something in it.
  copy.textContent = `${field.value.slice(0, field.selectionEnd)}\u200b`;
  doc.body.append(copy);
  const height = copy.offsetHeight;
  copy.remove();
  return (
    field.clientTop +
    height -
    (Number.parseFloat(style.paddingBottom) || 0) -
    lineHeightOf(field) / 2
  );
}

/** The line of `field` that is typed on, where it stands in the window: the whole field, where it is of one. */
export function typedLine(field: HTMLElement): { top: number; bottom: number } {
  const box = field.getBoundingClientRect();
  if (field.tagName !== "TEXTAREA") return caretLine(field, null) ?? box;
  const area = field as HTMLTextAreaElement;
  const height = lineHeightOf(area);
  if (area.clientHeight < 2 * height) return box;
  const middle = box.top + caretDown(area) - area.scrollTop;
  return { top: middle - height / 2, bottom: middle + height / 2 };
}

/** What shows of what is in `at`, within its borders: a sheet's lower one is as tall as the keyboard. */
function insideOf(at: Element) {
  const { top, bottom } = at.getBoundingClientRect();
  const border = Number.parseFloat(getComputedStyle(at).borderBottomWidth) || 0;
  return { top: top + at.clientTop, foot: bottom - border };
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

/** Where in its own text the field that has the focus was tapped, or its caret is, down from its top. */
type Tapped = {
  at: number | null;
  /** Whether the reader has touched or typed since: a line of a longer text is where they have it from then on. */
  isTheirs: boolean;
};

/**
 * What was scrolled for a field: from where the reader had it, to where it then was, and by what was asked. A
 * popover is a strip beside its trigger as the keyboard comes, and all that is in sight a few frames later
 * (UI-784): what it was scrolled by as a strip stayed, and the field's label out of sight (UI-794).
 */
type Moved = { field: Element; from: number; to: number; asked: string };
const moved = new WeakMap<Element, Moved>();

/** What was done for `field` in `at`, unless something else has scrolled it since. */
function movedFor(field: Element, at: Element, most: number): Moved | null {
  const own = moved.get(at);
  if (own?.field !== field) return null;
  const { scrollTop } = at;
  if (Math.abs(scrollTop - own.to) < 1) return own;
  // Grown, it has less to scroll, and the browser takes it back to its end by itself.
  return scrollTop < own.to && scrollTop >= most - 1 ? own : null;
}

/**
 * Scrolls each of `scrollers` round `field` by as little as shows the caret's line, or the whole field, and
 * nothing where it shows already, each time from where the reader had it. One that did not bring it is no
 * longer among them.
 *
 * An iPhone on its side leaves some 50 pixels over its keyboard, and a dialog there shows 36 of itself, four
 * more than a field is tall (UI-789): the line has as much room round it as there is, and stands midway where
 * it does not fit at all.
 */
function showLine(
  field: HTMLElement,
  bar: Element,
  scrollers: Map<HTMLElement, Element[]>,
  tapped: Tapped,
  shown: Strip,
): void {
  const isFitted = bar.matches(FITTED);
  const seenIn = (at: Element) => {
    const { top, foot } = insideOf(at);
    return {
      top: isFitted ? top : Math.max(shown.top, top),
      foot: isFitted ? foot : Math.min(shown.foot, foot),
    };
  };
  // Of a text area that cannot show whole, the line the caret is on.
  if (tapped.at === null && field.tagName === "TEXTAREA") {
    const { height } = field.getBoundingClientRect();
    for (const at of scrollers.keys()) {
      if (at === field) continue;
      const { top, foot } = seenIn(at);
      if (height <= foot - top - 2 * CARET_ROOM) continue;
      tapped.at = caretDown(field as HTMLTextAreaElement);
      break;
    }
  }
  for (const [at, within] of scrollers) {
    if (within.some((el) => isHeldAtEdge(el, at))) continue;
    // Its own box, which no scrolling in it moves.
    if (at === field && tapped.at === null && !field.isContentEditable)
      continue;
    const line = caretLine(field, tapped.at);
    if (line === null) return;
    const { top, foot } = seenIn(at);
    const spare = foot - top - (line.bottom - line.top);
    const room = Math.min(CARET_ROOM, spare / 2);
    const was = at.scrollTop;
    const most = at.scrollHeight - at.clientHeight;
    const own = movedFor(field, at, most);
    // What is there now, a strip of it taken back by the browser or not.
    if (own !== null) own.to = was;
    // A text would jump under the reader's eyes each time a row of words to pick from comes and goes.
    const isWhole = tapped.at === null && !field.isContentEditable;
    const from = isWhole || !tapped.isTheirs ? (own?.from ?? was) : was;
    // Where the line stands with `at` scrolled to there.
    const over = top + room - (line.top + was - from);
    const under = line.bottom + was - from - (foot - room);
    const to = from + (over > 0 ? -over : Math.max(under, 0));
    if (to === was) continue;
    // At its end already, or rounded: it would be scrolled at every frame, for nothing.
    const asked = `${to}/${most}`;
    if (own?.asked === asked) continue;
    at.scrollTop = to;
    moved.set(at, { field, from, to: at.scrollTop, asked });
    // Held there by now, or by something else.
    if (at.scrollTop !== was && caretLine(field, tapped.at)?.top === line.top) {
      at.scrollTop = was;
      moved.delete(at);
      scrollers.delete(at);
    }
  }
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
  tapped: Tapped,
): { bar: Element; end: () => void; look: () => void } {
  const view = windowOf(field);
  let scrollers = scrollersIn(bar, field);
  const { squeeze, undo } = squeezer(
    bar,
    bar.matches(FITTED) ? undefined : [...scrollers.keys()][0],
  );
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
    showLine(field, bar, scrollers, tapped, shown);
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
    tapped.isTheirs = true;
    // The caret goes on from where it was tapped as the reader types.
    tapped.at = null;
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
  return {
    bar,
    end,
    look: () => {
      if (signal.aborted || !hasFocus(field)) return;
      // What held the field whole may scroll it now.
      scrollers = scrollersIn(bar, field);
      showLine(field, bar, scrollers, tapped, viewportStrips(view).shown);
    },
  };
}

type Held = {
  count: number;
  stop: () => void;
  /** Has the field in `bar` show there again, if that is the one it keeps. */
  look: (bar: Element) => boolean;
};
const holds = new WeakMap<Document, Held>();

function start(doc: Document): Pick<Held, "stop" | "look"> {
  const controller = new AbortController();
  const { signal } = controller;
  const known = new WeakSet<Element>();
  const tapped: Tapped = { at: null, isTheirs: false };
  let kept: ReturnType<typeof keepInSight> | null = null;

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
      tapped.isTheirs = false;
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
      kept?.end();
      kept = keepInSight(field, bar, tapped);
    },
    { capture: true, signal },
  );
  doc.addEventListener(
    "focusin",
    (event) => {
      const [field] = event.composedPath();
      if (bringsKeyboard(field) && pinnedRound(field) !== null) again(field);
    },
    { capture: true, signal },
  );
  return {
    stop: () => {
      kept?.end();
      controller.abort();
    },
    look: (bar) => {
      if (kept?.bar !== bar) return false;
      kept.look();
      return true;
    },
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
  const held = holds.get(doc) ?? { count: 0, ...start(doc) };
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
 * Has the field in `surface` that has the focus show there again, or the line its caret is on, now that a
 * keyboard has left `surface` another height. Anywhere: Chrome on Android scrolls to a field as its keyboard
 * comes, but to none that was given the focus with `preventScroll`, as the first in a dialog is
 * (WebFrameWidgetImpl::ScrollFocusedEditableElementIntoView), nor again once the surface has moved for it.
 */
export function showFieldIn(surface: HTMLElement): void {
  const doc = documentOf(surface);
  if (holds.get(doc)?.look(surface)) return;
  const field = focusedIn(doc);
  if (!bringsKeyboard(field) || !isWithin(surface, field)) return;
  const { shown } = viewportStrips(windowOf(surface));
  const scrollers = scrollersIn(surface, field);
  showLine(field, surface, scrollers, { at: null, isTheirs: true }, shown);
}

/**
 * `holdFocusInPlace` for as long as a component is mounted, for one with a field that may stand in a pinned
 * bar, where the app may have no `useVisualViewportInsets`. It is there before React gives an `autoFocus`.
 */
export function useFocusInPlace(): void {
  useInsertionEffect(() => holdFocusInPlace(), []);
}
