import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { isElement } from "./other-window.ts";
import { keepPageWidth } from "./scroll-lock.ts";
import { isSelectable } from "./selectable.ts";
import { isOverlaid, isUnder, openOver } from "./under-overlays.ts";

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
 * to it, and is taken off the pointer by itself. So is a part that sets a `pointer-events` of its own,
 * which none on `<body>` never reached: the cover lets the pointer to a toast and to what opened over
 * the overlay, and to nothing else (`under-overlays.ts`).
 *
 * An overlay in a container at the end of `<body>`, as a theme root of its own gives those opened in
 * it, stands over the cover as one in `<body>` does, unless something the app wrote for the container
 * stacks it by itself: the cover would lie over the overlay then (UI-659).
 *
 * The rules are the page's, in tailwind.css. On someone else's page they are not there, nor the
 * variable that says they are, and `<body>` is held as Radix holds it, as it is for an overlay deeper
 * in the page or in another window. Those parts alone are found there as well.
 */
const HELD = "data-orz-held";
/**
 * On the root, once the page has a menu: "" while none is open and the cover is out of sight, "on", or
 * "aside" for something under it that keeps the pointer. It stands there from then on, as Firefox lays
 * the whole page out afresh when the root gains or loses a `::before`, which came to as much as it saved.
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

type Styled = HTMLElement | SVGElement;

/** How many overlays hold the page, and how many of those need the cover. */
let holds = 0;
let covers = 0;
/**
 * What stands in front of the cover, found as the pointer came to it: off the pointer while the page
 * is held, and kept for the next time, when it is from the start.
 */
const raised = new Set<Element>();
/** What came over the overlay since with a `pointer-events` of its own, which `<body>`'s never reached. */
let live = new WeakSet<Element>();
/** What lies under an overlay and set its own, with the inline value it had before it was taken off. */
const taken = new Map<Styled, [value: string, priority: string]>();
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
/** The windows listened in: this one, or another an overlay is open in. */
const listening = new Map<Window, AbortController>();

/** The outermost ancestor `element` is stacked with, at `least` that high, and the one in `<body>`. */
function stackOf(element: Element, least = Number.NEGATIVE_INFINITY) {
  const { body } = element.ownerDocument;
  let outermost = element;
  let stack: Element | undefined;
  for (
    let node: Element | null = element;
    node !== null && node !== body;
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
  askAgain(document);
}

/**
 * Has the browser look again for what is under a pointer that lies still. It does so after a layout,
 * and `pointer-events` lays nothing out: without this, what the pointer had just come to would look
 * pointed at until the next move.
 */
function askAgain(owner: Document) {
  const speck = owner.createElement("div");
  speck.style.cssText = "position:fixed;width:1px;height:1px;visibility:hidden";
  // First, not last: WebKit restyles the page for what comes to the end of it.
  owner.body.prepend(speck);
  requestAnimationFrame(() => requestAnimationFrame(() => speck.remove()));
}

/**
 * Takes `element`, under an overlay and yet within the pointer's reach, off the pointer: with the
 * stack it is in, and by itself where it set its own.
 */
function takeOff(element: Element) {
  const { stack, outermost } = stackOf(element);
  const top = stack ?? outermost;
  /** The outermost up to `top` that takes the pointer, with nothing between that takes none. */
  const reach = () => {
    let start: Element | null = null;
    for (
      let node: Element | null = element;
      node !== null && getComputedStyle(node).pointerEvents !== "none";
      node = node.parentElement
    ) {
      start = node;
      if (node === top) break;
    }
    return start;
  };
  let start = reach();
  // Where `<body>` has the pointer still, all that sets nothing has it too.
  if (start === top && holds > 0 && top.ownerDocument === document) {
    raise(top);
    start = reach();
  }
  if (start === null) return;
  const { style } = start as Styled;
  if (!taken.has(start as Styled))
    taken.set(start as Styled, [
      style.getPropertyValue("pointer-events"),
      style.getPropertyPriority("pointer-events"),
    ]);
  // Inline, as another window or someone else's page may have none of our rules.
  style.setProperty("pointer-events", "none", "important");
  askAgain(start.ownerDocument);
}

/** Gives the pointer back to what no open overlay is over any more. */
function giveBack() {
  for (const [element, before] of taken) {
    if (isUnder(element)) continue;
    taken.delete(element);
    if (element.style.getPropertyPriority("pointer-events") === "important")
      element.style.setProperty("pointer-events", ...before);
  }
}

/**
 * Whether the pointer is to be kept from `element`, which it reached: from all that is under an
 * overlay, and from what came since as `pointer-events: none` on `<body>` would have kept it. That
 * keeps it from none that sets its own, as Radix does on each overlay and the Toaster on its toasts.
 */
function isHeld(element: Element): boolean {
  const { body } = element.ownerDocument;
  if (!body.contains(element) || element === body) return false;
  if (isUnder(element)) {
    takeOff(element);
    return true;
  }
  if (holds === 0 || body !== document.body || live.has(element)) return false;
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
 * Whether `element` is over the overlay and set for itself that the pointer can reach it: inline, as
 * the Toaster does on its toasts, or within something that takes none. `<body>` never kept the pointer
 * from one of these, so the cover does not.
 */
function keepsPointer(element: Element): boolean {
  if (isUnder(element)) return false;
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
    .elementsFromPoint?.(clientX, clientY)
    .find((element) => element !== root());
  if (under === undefined || under === document.body || !keepsPointer(under))
    return;
  root().setAttribute(COVER, "aside");
  return under;
}

/**
 * Where `event` lands with `element`, which it came to, off the pointer: on the root as a rule, or on
 * a dialog's scrim, which in another window is all that hears a press outside the dialog.
 */
function behind(element: Element, { clientX, clientY }: MouseEvent): Element {
  const owner = element.ownerDocument;
  return (
    owner
      .elementsFromPoint?.(clientX, clientY)
      .find((each) => each !== owner.body && !isUnder(each)) ??
    owner.documentElement
  );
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
  if (!isElement(target) || isGrabbed(target, event)) return;
  if (target === root()) {
    if (type === "pointermove" && covers > 0) setAside(event as PointerEvent);
  } else if (layBack(target) || isHeld(target))
    event.stopImmediatePropagation();
}

/** A place in the page, as an end of a selection is. */
type Place = [Node, number];

/**
 * Where in the page's words the pointer is, as a drag of Firefox's own has it; null where such a drag begins no
 * selection, and takes one no further. What is pointed at has to be selectable, not the words nearest to it: the blank
 * beside a label that is not belongs to the page (UI-806).
 */
function wordsAt({ clientX, clientY }: MouseEvent): Place | null {
  const on = document.elementFromPoint(clientX, clientY);
  const at = document.caretPositionFromPoint(clientX, clientY);
  if (on === null || at === null || !isSelectable(on)) return null;
  const { offsetNode: node, offset } = at;
  if (node.nodeType === Node.TEXT_NODE || isWhole(node)) return [node, offset];
  // A box of the page, with no words to select near the point. Not the root, which is what the cover is part of; nor a
  // field, whose offset counts letters; nor what a shadow root's host stands in, named for a point in that.
  return node !== root() &&
    on.contains(node) &&
    node.hasChildNodes() &&
    !(node as Element).matches("textarea")
    ? [node, offset]
    : null;
}

/** Whether what `node` holds is picked as one, which Firefox then names for a point anywhere in it. */
const isWhole = (node: Node) =>
  isElement(node) && getComputedStyle(node).userSelect === "all";

/**
 * Selects from a press on the cover that is dragged over the page's words, in Firefox, which begins
 * no selection on a pseudo-element. On the root itself, where such a press landed with `<body>` off
 * the pointer, it does, as the other browsers do on both.
 */
function selectByDrag() {
  const over = new AbortController();
  const { signal } = over;
  let from: Place | null = null;
  window.addEventListener(
    "mousedown",
    (event) => {
      from =
        event.button === 0 && !event.defaultPrevented ? wordsAt(event) : null;
      if (!from) over.abort();
      else if (isWhole(from[0])) {
        // Picked by the press alone, and from its start whichever half was pressed.
        from[1] = 0;
        document.getSelection()?.selectAllChildren(from[0]);
      } else document.getSelection()?.collapse(...from);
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
    if (layBack(target) || isHeld(target)) {
      // Found once: a menu closes by the press itself, and what was under it hears none of the rest.
      latest = { on: target, hears: behind(target, event as PointerEvent) };
      presses.set(pointerId, latest);
      touches.set(target, latest);
    }
  }
  const press = type.startsWith("pointer")
    ? presses.get(pointerId)
    : type.startsWith("touch")
      ? touches.get(target)
      : latest;
  if (press && (target === press.on || isHeld(target))) {
    if (["mousedown", "click", "auxclick"].includes(type))
      event.preventDefault();
    if (type.startsWith("touch")) event.stopImmediatePropagation();
    else sendTo(press.hears, event);
  }
  if (type === "pointerup" || type === "pointercancel")
    presses.delete(pointerId);
  if (type === "click") latest = null;
  stopListening();
}

function listen(view: Window) {
  if (listening.has(view)) return;
  const over = new AbortController();
  listening.set(view, over);
  const options = { capture: true, signal: over.signal };
  for (const type of HOVERS) view.addEventListener(type, onHover, options);
  for (const type of PRESSES) view.addEventListener(type, onPress, options);
}

/** In each window with no overlay open any more, once the press that closed the last has ended. */
function stopListening() {
  if (latest !== null) return;
  for (const [view, over] of listening) {
    if (isOverlaid(view.document)) continue;
    over.abort();
    listening.delete(view);
  }
}

/** Where the pointer lies in `owner`, on an overlay's trigger as a rule. */
const pointedAt = (owner: Document) =>
  [...owner.querySelectorAll(":hover")].at(-1);

/**
 * Keeps the pointer from what is on the page now, for an overlay that opens in `container`, until the
 * returned function is called.
 */
function holdUnder(...opens: Parameters<typeof openOver>): () => void {
  const close = openOver(...opens);
  const owner = opens[0].ownerDocument;
  const view = owner.defaultView;
  if (view) listen(view);
  // Where the pointer lies there may be no move to find it by. Radix takes `<body>` off it only once
  // the overlay is there; where the page is held instead, `holdPage` has looked already.
  const frame = view?.requestAnimationFrame(() => {
    const at = pointedAt(owner);
    if (
      at &&
      getComputedStyle(owner.body).pointerEvents === "none" &&
      isUnder(at)
    )
      takeOff(at);
  });
  return () => {
    close();
    if (frame !== undefined) view?.cancelAnimationFrame(frame);
    // With `holdPage`'s, below.
    queueMicrotask(() => {
      giveBack();
      stopListening();
    });
  };
}

/** `<body>` keeps the pointer, whatever Radix writes on it, until the returned function is called. */
function holdPage(): () => void {
  holds++;
  document.body.setAttribute(HELD, "");
  for (const stack of raised)
    if (stack.isConnected) stack.setAttribute(HELD, "");
    else raised.delete(stack);
  // Where the pointer lies there may be no move to find it by.
  const under = pointedAt(document);
  const over = under && stackOf(under, OVERLAY).stack;
  if (over) {
    raise(over);
    if (isUnder(under)) takeOff(under);
  }
  return () => {
    holds--;
    // After Radix has taken back what it wrote, which it does in the same turn: the other way round,
    // `<body>` would lose the pointer for a moment, and the page be restyled after all.
    queueMicrotask(() => {
      if (holds > 0) return;
      document.body.removeAttribute(HELD);
      for (const stack of raised) stack.removeAttribute(HELD);
      live = new WeakSet();
    });
  };
}

/** Whether the page has the rules this counts on, and so is one of the app's own. */
export const hasRules = (of: Document = document) =>
  getComputedStyle(of.documentElement).getPropertyValue(RULES).trim() !== "";

/** What makes an element stack what it holds by itself, and its value where it does not. */
const FLAT: Record<string, string> = {
  position: "static",
  "z-index": "auto",
  opacity: "1",
  transform: "none",
  translate: "none",
  rotate: "none",
  scale: "none",
  perspective: "none",
  filter: "none",
  "backdrop-filter": "none",
  "clip-path": "none",
  "mask-image": "none",
  "mask-border-source": "none",
  "mix-blend-mode": "normal",
  isolation: "auto",
  contain: "none",
  "container-type": "normal",
  "will-change": "auto",
  "view-transition-name": "none",
};

/** Whether an overlay portalled into `container` is stacked with the page itself, over the cover. */
function isOnPage(container: Element | DocumentFragment): boolean {
  const { body } = document;
  if (container === body) return true;
  if (!isElement(container) || container.parentElement !== body) return false;
  const style = getComputedStyle(container);
  return Object.entries(FLAT).every(([name, value]) => {
    const set = style.getPropertyValue(name);
    // One this browser does not know stacks nothing in it.
    return set === "" || set === value;
  });
}

/** Puts the cover up, unless the app draws something of its own there, and says whether it is. */
function putUp(): boolean {
  if (root().hasAttribute(COVER)) return true;
  const { content } = getComputedStyle(root(), "::before");
  if (!["none", "normal", ""].includes(content)) return false;
  root().setAttribute(COVER, "");
  return true;
}

/** Whether it may be on the page, without a look at its style: every menu asks as it comes. */
const isAtEnd = (container: Element | DocumentFragment) =>
  container === document.body || container.parentNode === document.body;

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
 * until it is there, or a ref to it for one that draws a scrim over the page and needs no cover.
 */
export function usePageHold(
  open: boolean,
  container: Element | DocumentFragment | null | undefined,
  surface: HTMLElement | null | RefObject<HTMLElement | null>,
): void {
  const page = useRef<(() => void)[]>([]);
  const under = useRef<(() => void) | null>(null);
  const scrim = surface !== null && "current" in surface ? surface : null;
  const covered = scrim === null ? (surface as HTMLElement | null) : null;
  // One that opens again before it has closed is there already.
  const already = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    already.current = scrim === null ? covered : scrim.current;
  });
  // Before Radix's own effect, which writes on `<body>`; and let go of beside the one that takes it
  // back, so the page is the pointer's again when it always was.
  useLayoutEffect(() => {
    const into = container ?? document.body;
    if (!open) {
      if (scrim === null && isAtEnd(into)) putUpSoon();
      return;
    }
    keepPageWidth();
    under.current ??= holdUnder(into, already.current);
    if (page.current.length > 0 || !isOnPage(into) || !hasRules()) return;
    if (scrim === null) {
      if (!putUp()) return;
      page.current.push(coverPage());
    }
    page.current.push(holdPage());
  }, [open, container, scrim]);
  useLayoutEffect(() => {
    // Not the one from the last opening, which Radix's select leaves in the caller's hands as it
    // closes: off the page it has no `z-index` to read, and every opening but the first let go here.
    if (!open || !covered?.isConnected) return;
    // One the app stacks lower would lie under the cover itself: that one is left to Radix.
    if (Number(getComputedStyle(covered).zIndex) >= OVERLAY) return;
    for (const each of page.current.splice(0)) each();
  }, [open, covered]);
  useEffect(() => {
    if (!open) return;
    return () => {
      for (const each of page.current.splice(0)) each();
      under.current?.();
      under.current = null;
    };
  }, [open]);
}
