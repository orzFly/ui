import { useEffect, useLayoutEffect, useRef } from "react";
import { isElement } from "./other-window.ts";

/**
 * Keeps a modal overlay from restyling the whole page as it opens, and again as it closes (UI-616).
 *
 * Radix takes the page off the pointer by `pointer-events: none` on `<body>`, which every element
 * inherits, so the browser works the style of each out anew: on a page of 5,700 elements, some 200 ms
 * both times. Here `<body>` keeps the pointer, over what Radix writes, and something in front of the
 * page takes it instead: a dialog's or a sheet's scrim, or before a menu, which has none, a cover
 * with nothing drawn on it. The cover is the root's own `::before`, so what the pointer does there
 * comes to the root, as it does with `<body>` off the pointer: to Radix, to the app and to the
 * browser, which starts a selection or a click by it, nothing is different.
 *
 * What the app stacks in front of the cover, a header above every menu, is found as the pointer comes
 * to it, and is taken off the pointer by itself.
 *
 * The rules are the page's, in tailwind.css. On someone else's page they are not there, nor the
 * variable that says they are, and nothing here runs: all is as Radix has it, as it is for an overlay
 * in a container of its own or in another window.
 */
const HELD = "data-orz-held";
/**
 * On the root, once the page has a menu: "" while the cover lets the pointer through, "on", or "aside"
 * for something under it that keeps the pointer. It stands there from then on, as Firefox lays the
 * whole page out afresh when the root gains or loses a `::before`, which came to as much as it saved.
 */
const COVER = "data-orz-cover";
const RULES = "--orz-page-hold";

/** The cover's `z-index`, which is the overlays' own (`dropdown-menu.base.css` and the like). */
const OVERLAY = 50;

const HOVERS = [
  "pointerover",
  "pointerenter",
  "pointermove",
  "mouseover",
  "mouseenter",
  "mousemove",
];
const PRESSES = [
  "pointerdown",
  "mousedown",
  "touchstart",
  "pointerup",
  "pointercancel",
  "mouseup",
  "touchend",
  "touchcancel",
  "click",
  "auxclick",
  "contextmenu",
];

/** How many overlays hold the page, and how many of those need the cover. */
let holds = 0;
let covers = 0;
/**
 * What stands in front of the cover, found as the pointer came to it: off the pointer while the page
 * is held, and kept for the next time, when it is from the start.
 */
const raised = new Set<Element>();
/** What was found there with a `pointer-events` of its own, which `<body>`'s never reached. */
let live = new WeakSet<Element>();
/**
 * A press the page is to hear nothing of: what it began on, and where its events go instead. One that
 * was under way as the overlay opened is none, and is heard to its end where it began: by a card a
 * long press on which opened the menu, by a drag that had captured the pointer (UI-650).
 */
interface Press {
  on: Element;
  hears: Element;
}
/** By their pointer, while it is down: of two fingers one may have been down before. */
const presses = new Map<number, Press>();
/** By what they began on, which hears all of a finger's touch events. */
const touches = new WeakMap<Element, Press>();
/**
 * The latest, whose mouse events and click come after its pointer is up. Null when the latest press
 * was not held, and once the click has come: a click none led to is an app's own, `field.click()` from
 * a menu's row, or a key's, which `<body>` off the pointer never kept the page from (UI-645).
 */
let latest: Press | null = null;
/** While an event of such a press is sent on to the root. */
let sending = false;
let listening: AbortController | null = null;

/** The outermost ancestor `element` is stacked with, at `least` that high, and the one in `<body>`. */
function stackOf(element: Element, least = Number.NEGATIVE_INFINITY) {
  let outermost = element;
  let stack: Element | undefined;
  for (
    let node: Element | null = element;
    node !== null && node !== document.body;
    node = node.parentElement
  ) {
    outermost = node;
    // "auto" is no number, and never as high.
    if (Number(getComputedStyle(node).zIndex) >= least) stack = node;
  }
  return { stack, outermost };
}

/** Takes `stack` off the pointer, by a rule that any `pointer-events` of its own outweighs. */
function raise(stack: Element) {
  if (stack.hasAttribute(HELD)) return;
  raised.add(stack);
  stack.setAttribute(HELD, "");
  askAgain();
}

/**
 * Has the browser look again for what is under a pointer that lies still. It does so after a layout,
 * and `pointer-events` lays nothing out: without this, what the pointer had just come to would look
 * pointed at until the next move.
 */
function askAgain() {
  const speck = document.createElement("div");
  speck.style.cssText = "position:fixed;width:1px;height:1px;visibility:hidden";
  // First, not last: WebKit restyles the page for what comes to the end of it.
  document.body.prepend(speck);
  requestAnimationFrame(() => requestAnimationFrame(() => speck.remove()));
}

/**
 * Whether `pointer-events: none` on `<body>` would have kept the pointer from `element`. It keeps it
 * from none that sets its own, as Radix does on each overlay and the Toaster on its toasts.
 */
function isHeld(element: Element): boolean {
  const { body } = document;
  if (!body.contains(element) || element === body || live.has(element))
    return false;
  // Radix's own on `<body>` is the one that is not to count.
  const own = element.closest('[style*="pointer-events"]');
  if (own !== null && own !== body && body.contains(own)) return false;
  const { stack, outermost } = stackOf(element);
  raise(stack ?? outermost);
  if (getComputedStyle(element).pointerEvents === "none") return true;
  live.add(element);
  return false;
}

/**
 * Whether `element`, which the pointer can reach, set that itself: inline, as the Toaster does on its
 * toasts, or within something that takes none, as a bar floating over the page does. `<body>` never
 * kept the pointer from one of these, so the cover does not.
 */
function keepsPointer(element: Element): boolean {
  if (element.closest('[style*="pointer-events: auto"]') !== null) return true;
  for (
    let node = element.parentElement;
    node !== null && node !== document.body;
    node = node.parentElement
  )
    if (getComputedStyle(node).pointerEvents === "none") return true;
  return false;
}

const root = () => document.documentElement;

/** On the cover: sets it aside when what lies under the pointer there keeps the pointer, and says what. */
function setAside({ clientX, clientY }: PointerEvent): Element | undefined {
  const under = document
    .elementsFromPoint(clientX, clientY)
    .find((element) => element !== root());
  if (under === undefined || under === document.body || !keepsPointer(under))
    return;
  root().setAttribute(COVER, "aside");
  return under;
}

/** Sends a copy of `event` to `target`, and lets nothing hear of the event itself. */
function sendTo(target: Element, event: Event) {
  event.stopImmediatePropagation();
  const Same = event.constructor as typeof Event;
  sending = true;
  target.dispatchEvent(new Same(event.type, event));
  sending = false;
}

/** Lays the cover back, once the pointer is past what it was set aside for. */
function layBack(target: Element): boolean {
  if (
    root().getAttribute(COVER) !== "aside" ||
    // The move that set it aside comes once more, as a mouse event.
    target === root() ||
    keepsPointer(target)
  )
    return false;
  root().setAttribute(COVER, "on");
  return true;
}

/** What a drag that was under way as the overlay opened goes on in. */
let grabbed: Element | null = null;

/**
 * Whether `event` belongs to such a drag. An element that captured the pointer, as one a finger is on
 * does of itself, hears it to the end wherever it goes and whatever `pointer-events` says.
 */
function isGrabbed(target: Element, event: Event): boolean {
  if ("pointerId" in event) {
    const { pointerId } = event as PointerEvent;
    grabbed =
      !presses.has(pointerId) && target.hasPointerCapture?.(pointerId)
        ? target
        : null;
  }
  // A mouse event follows its pointer event, and names no pointer.
  return target === grabbed;
}

function onHover(event: Event) {
  const { target, type } = event;
  if (!isElement(target) || holds === 0 || isGrabbed(target, event)) return;
  if (target === root()) {
    if (type === "pointermove" && covers > 0) setAside(event as PointerEvent);
  } else if (layBack(target) || isHeld(target))
    event.stopImmediatePropagation();
}

/** Where in the page's words a point is, when they can be selected. */
function wordsAt({ clientX, clientY }: MouseEvent): [Node, number] | null {
  const at = document.caretPositionFromPoint(clientX, clientY);
  const node = at?.offsetNode;
  if (at == null || node?.nodeType !== Node.TEXT_NODE) return null;
  const { parentElement } = node;
  return parentElement === null ||
    getComputedStyle(parentElement).userSelect === "none"
    ? null
    : [node, at.offset];
}

/**
 * Selects from a press on the cover that is dragged over the page's words, in Firefox, which begins
 * no selection on a pseudo-element. On the root itself, where such a press landed with `<body>` off
 * the pointer, it does, as the other browsers do on both.
 */
function selectByDrag() {
  const over = new AbortController();
  const { signal } = over;
  let from: [Node, number] | null = null;
  window.addEventListener(
    "mousedown",
    (event) => {
      from =
        event.button === 0 && !event.defaultPrevented ? wordsAt(event) : null;
      if (from) document.getSelection()?.collapse(...from);
      else over.abort();
    },
    { signal, once: true },
  );
  window.addEventListener(
    "mousemove",
    (event) => {
      const to = from && wordsAt(event);
      if (from && to) document.getSelection()?.setBaseAndExtent(...from, ...to);
    },
    { signal },
  );
  for (const type of ["pointerup", "pointercancel"])
    window.addEventListener(type, () => over.abort(), {
      signal,
      capture: true,
    });
}

/**
 * With `<body>` off the pointer a press on the page lands on the root, where Radix hears it as one
 * outside the overlay. One that comes to something in front of the cover before the pointer ever
 * moved there is sent on to the root, to its end, and the browser's own answer to it kept back: the
 * focus, a link followed.
 */
function onPress(event: Event) {
  const { target, type } = event;
  if (sending || !isElement(target)) return;
  const { pointerId } = event as PointerEvent;
  if (type === "pointerdown") {
    latest = null;
    // The first finger down: whatever was not seen to end has.
    if ((event as PointerEvent).isPrimary) presses.clear();
    touches.delete(target);
    // A finger comes to a toast with no move to set the cover aside by.
    const under =
      target === root() && covers > 0 && setAside(event as PointerEvent);
    if (under) {
      sendTo(under, event);
      return;
    }
    if (
      target === root() &&
      covers > 0 &&
      (event as PointerEvent).pointerType === "mouse" &&
      CSS.supports("-moz-orient: inline")
    )
      selectByDrag();
    if (holds > 0 && (layBack(target) || isHeld(target))) {
      latest = { on: target, hears: root() };
      presses.set(pointerId, latest);
      touches.set(target, latest);
    }
  }
  const press = type.startsWith("pointer")
    ? presses.get(pointerId)
    : type.startsWith("touch")
      ? touches.get(target)
      : latest;
  if (press && (target === press.on || (holds > 0 && isHeld(target)))) {
    if (["mousedown", "click", "auxclick"].includes(type))
      event.preventDefault();
    if (type.startsWith("touch")) event.stopImmediatePropagation();
    else sendTo(press.hears, event);
  }
  if (type === "pointerup" || type === "pointercancel")
    presses.delete(pointerId);
  if (type === "click") latest = null;
  if (holds === 0 && latest === null) stopListening();
}

function listen() {
  if (listening !== null) return;
  listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  for (const type of HOVERS) window.addEventListener(type, onHover, options);
  for (const type of PRESSES) window.addEventListener(type, onPress, options);
}

function stopListening() {
  listening?.abort();
  listening = null;
}

/** `<body>` keeps the pointer, whatever Radix writes on it, until the returned function is called. */
function holdPage(): () => void {
  holds++;
  document.body.setAttribute(HELD, "");
  for (const stack of raised)
    if (stack.isConnected) stack.setAttribute(HELD, "");
    else raised.delete(stack);
  // Where the pointer lies now, on the trigger as a rule, there may be no move to find it by.
  const under = [...document.querySelectorAll(":hover")].at(-1);
  const over = under && stackOf(under, OVERLAY).stack;
  if (over) raise(over);
  listen();
  return () => {
    holds--;
    // After Radix has taken back what it wrote, which it does in the same turn: the other way round,
    // `<body>` would lose the pointer for a moment, and the page be restyled after all.
    queueMicrotask(() => {
      if (holds > 0) return;
      document.body.removeAttribute(HELD);
      for (const stack of raised) stack.removeAttribute(HELD);
      live = new WeakSet();
      if (latest === null) stopListening();
    });
  };
}

/** Whether the page has the rules this counts on. */
const hasRules = () =>
  getComputedStyle(root()).getPropertyValue(RULES).trim() !== "";

/** Puts the cover up, unless the app draws something of its own there, and says whether it is. */
function putUp(): boolean {
  if (root().hasAttribute(COVER)) return true;
  const { content } = getComputedStyle(root(), "::before");
  if (!["none", "normal", ""].includes(content)) return false;
  root().setAttribute(COVER, "");
  return true;
}

let toPutUp = false;
/** The same, for every menu that comes to the page in this turn at once: it reads the page's style. */
function putUpSoon() {
  if (toPutUp || root().hasAttribute(COVER)) return;
  toPutUp = true;
  setTimeout(() => {
    toPutUp = false;
    if (typeof document !== "undefined" && hasRules()) putUp();
  });
}

/** The cover takes the pointer, under every overlay, until the returned function is called. */
function coverPage(): () => void {
  covers++;
  if (covers === 1) root().setAttribute(COVER, "on");
  return () => {
    covers--;
    if (covers === 0) root().setAttribute(COVER, "");
  };
}

/**
 * For the content of a modal overlay, while it is `open`: see the top of this file. `container` is
 * what it is portalled into, `<body>` when undefined. `surface` is the overlay's own element, null
 * until it is there, or "scrim" for one that draws a scrim over the page and needs no cover.
 */
export function usePageHold(
  open: boolean,
  container: Element | DocumentFragment | null | undefined,
  surface: HTMLElement | null | "scrim",
): void {
  const release = useRef<(() => void)[]>([]);
  const covered = surface !== "scrim";
  // Before Radix's own effect, which writes on `<body>`; and let go of beside the one that takes it
  // back, so the page is the pointer's again when it always was.
  useLayoutEffect(() => {
    if ((container ?? document.body) !== document.body) return;
    if (!open) {
      if (covered) putUpSoon();
      return;
    }
    if (release.current.length > 0 || !hasRules()) return;
    if (covered) {
      if (!putUp()) return;
      release.current.push(coverPage());
    }
    release.current.push(holdPage());
  }, [open, container, covered]);
  useLayoutEffect(() => {
    if (!open || surface === null || surface === "scrim") return;
    // One the app stacks lower would lie under the cover itself: that one is left to Radix.
    if (Number(getComputedStyle(surface).zIndex) >= OVERLAY) return;
    for (const each of release.current.splice(0)) each();
  }, [open, surface]);
  useEffect(() => {
    if (!open) return;
    return () => {
      for (const each of release.current.splice(0)) each();
    };
  }, [open]);
}
