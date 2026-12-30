import { useLayoutEffect } from "react";
import { viewportStrips } from "../hooks/viewport-chrome.ts";
import { sel } from "../names/index.ts";
import { typedLine } from "./focus-in-place.ts";
import { bringsKeyboard, focusedIn } from "./keyboard.ts";
import { holdLayoutProbe, type Strip } from "./layout-viewport.ts";
import { windowOf } from "./other-window.ts";

/**
 * Keeps the toasts off what is pressed at the foot of the window: of an open overlay (UI-632), and of
 * the page (UI-692).
 *
 * The Toaster stands over every overlay, at the foot of the window, where a phone's menu has its last
 * rows and a dialog or a sheet its buttons, and a page the box a comment is written in: a toast lay on
 * them until it left. Now the toasts move up and stand over it: over a menu, a list or a popover whole,
 * and a sheet from the bottom edge, over the row of buttons of a dialog or a side sheet, on the body,
 * which scrolls, and over a bar the page has there. They go back down as it closes. The overlay itself
 * never moves: a row that did would slip from under the finger.
 *
 * A page's bar is known by itself where `useScrollInsets` is told of it, and a `SaveBar`'s is.
 *
 * Over an on-screen keyboard they keep off the line that is typed on as well (UI-790). A phone held sideways
 * leaves some 50 to 126 pixels there, and a toast lay on that line and on the buttons beside it, wherever it
 * stood. So while that little is left a toast is drawn as one line.
 *
 * Kept here rather than in the Toaster's own module, as toast-region.ts is, so no overlay brings sonner
 * into a bundle.
 */
/** Each with how many keep it: a bar may be told of twice. */
const kept = new Map<HTMLElement, number>();
const watchers = new Set<() => void>();
const changed = () => {
  for (const watcher of watchers) watcher();
};

/** Keeps the toasts off `element` until the returned function is called. */
export function keepClear(element: HTMLElement): () => void {
  kept.set(element, (kept.get(element) ?? 0) + 1);
  changed();
  return () => {
    const more = (kept.get(element) ?? 1) - 1;
    if (more > 0) kept.set(element, more);
    else kept.delete(element);
    changed();
  };
}

/** For what moves something kept clear with no event that says so: a dialog as a keyboard comes and goes. */
export function keptMoved(): void {
  if (kept.size > 0) changed();
}

/**
 * Keeps the toasts off `element` while it is there: an overlay's surface or its row of buttons, or a bar
 * a page holds to its foot, whose buttons a toast in the corner would lie on. For a bar that
 * `useScrollInsets` is not told of, as one in a box that scrolls by itself: the toasts keep off those it
 * is told of already. Null while there is none, so an element's state can be handed on as it is
 * (`const [bar, setBar] = useState<HTMLElement | null>(null)`, `ref={setBar}`).
 */
export function useKeepClear(element: HTMLElement | null): void {
  useLayoutEffect(
    () => (element === null ? undefined : keepClear(element)),
    [element],
  );
}

/** Between the toasts and what they stand over. */
const GAP = 12;
/** sonner's own, between two toasts, and what each one behind the first shows of itself. */
const STACK_GAP = 14;
/** sonner's stylesheet moves the list by `transform` alone, and beats every layer. */
const MOVES = "transform 0.4s ease, translate 0.2s ease";
/** How many frames in a row nothing has to move before it is taken to be at rest. */
const AT_REST = 10;

/**
 * How far up `style` puts the list. By `getPropertyValue`: an app's tests may run in a DOM whose styles
 * have no `translate` of their own, where reading it threw at every toast (UI-652).
 */
function liftIn(style: CSSStyleDeclaration): number {
  const [, y = "0"] = style.getPropertyValue("translate").split(" ");
  return -(Number.parseFloat(y) || 0);
}

/** How tall the toasts stand from the list's foot, the pointer off them. */
function heightOf(list: HTMLElement, toasts: HTMLElement[]): number {
  const [front] = toasts;
  if (!front) return 0;
  const spread =
    front.dataset.expanded === "true" && !list.matches(":hover, :focus-within");
  return spread
    ? toasts.reduce((sum, { offsetHeight }) => sum + offsetHeight, 0) +
        STACK_GAP * (toasts.length - 1)
    : front.offsetHeight + STACK_GAP * (toasts.length - 1);
}

/** Marks a toast drawn as one line, for sonner.base.css and for an app that draws its own (`toast.custom`). */
const ONE_LINE = "data-one-line";
/** Less than this over a keyboard, and a toast is one line: a phone held upright has some 376 left. */
const LOW = 200;
/** Between a toast of one line and what it stands over: 12 left it no room over a keyboard in 90. */
const LOW_GAP = 6;

function drawAsLine(toast: HTMLElement, isLine: boolean) {
  if (toast.hasAttribute(ONE_LINE) === isLine) return;
  toast.toggleAttribute(ONE_LINE, isLine);
  if (!isLine) {
    Reflect.deleteProperty(toast, "getBoundingClientRect");
    return;
  }
  // sonner asks a toast how tall it is as it comes, before it says it is mounted, and as its words change,
  // with this height on it; and never again. It opens the stack by that, and with one line's height it would
  // cut the toast off once the keyboard has gone. So it is told the whole one, and any other caller the truth.
  toast.getBoundingClientRect = () => {
    const isSonner =
      toast.dataset.mounted === "false" || toast.style.height === "auto";
    if (isSonner) toast.removeAttribute(ONE_LINE);
    const rect = Element.prototype.getBoundingClientRect.call(toast);
    if (isSonner) toast.setAttribute(ONE_LINE, "");
    return rect;
  };
}

/** What a dialog or a side sheet lays over the page, and over what was opened before it. */
const SCRIM = `:is(${sel("orz-dialog-overlay")}, ${sel("orz-sheet-overlay")})[data-state="open"]`;

type Span = { top: number; bottom: number };

/** The toasts of a list that show, the front one first. */
const shownIn = (list: HTMLElement): HTMLElement[] =>
  [
    ...list.querySelectorAll<HTMLElement>(
      '[data-sonner-toast][data-visible="true"]:not([data-removed="true"])',
    ),
  ].sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index));

/** What is kept clear and stands where the toasts do, from `left` to `right`. */
function keptIn(list: HTMLElement, left: number, right: number) {
  const scrims = [...list.ownerDocument.querySelectorAll(SCRIM)];
  /** What can be pressed, and what a scrim lies over, which comes after it on the page. */
  const inReach = new Map<HTMLElement, DOMRect>();
  const behind: DOMRect[] = [];
  for (const element of kept.keys()) {
    // One on its way out is let go of already, and so is a page with another open over it.
    if (
      element.ownerDocument !== list.ownerDocument ||
      element.closest('[data-state="closed"], [inert]') !== null
    )
      continue;
    const rect = element.getBoundingClientRect();
    if (rect.height === 0 || rect.left >= right || rect.right <= left) continue;
    const isBehind = scrims.some(
      (scrim) =>
        scrim.compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_PRECEDING,
    );
    if (isBehind) behind.push(rect);
    else inReach.set(element, rect);
  }
  return { inReach, behind };
}

/** How far up a list has to stand to be off all that is kept clear, and what that was read from. */
function liftOf(
  list: HTMLElement,
  toasts: HTMLElement[],
  shown: Strip | null,
): number {
  const [front] = toasts;
  if (!front) return 0;
  const box = list.getBoundingClientRect();
  // As it is drawn this moment, halfway through a move too.
  const foot = box.bottom + liftIn(getComputedStyle(list));
  const height = heightOf(list, toasts);
  const left = box.left + front.offsetLeft;
  const right = left + front.offsetWidth;
  const { inReach, behind } = keptIn(list, left, right);
  const pressed = [...inReach.values()];
  // Over the on-screen keyboard, which covers the window's foot and leaves its size alone.
  const start = shown === null ? foot : Math.min(foot, shown.foot - GAP);
  /** From `start` up, past each of `off` in the way. */
  const climb = (off: Span[]) => {
    let bottom = start;
    // Over one, it may stand on another: a menu open over the buttons of its dialog.
    for (let i = 0; i < off.length; i++) {
      const met = off.filter(
        (rect) => rect.top < bottom && rect.bottom > bottom - height,
      );
      if (met.length === 0) break;
      bottom = Math.min(...met.map(({ top }) => top)) - GAP;
    }
    return bottom;
  };
  // A bar behind a dialog cannot be pressed, and they keep off it only so as not to move as the dialog
  // opens and closes: not where that has them on something in front.
  const over = climb(behind);
  const settle = (off: Span[]) => {
    const bottom = climb([...off, ...behind]) === over ? over : climb(off);
    // As high as they go: over one as tall as the window there is no room.
    return Math.max(bottom, Math.min(foot, height));
  };
  const usual = settle(pressed);
  const line = shown === null ? null : lineIn(list, left, right);
  const liesOnIt = (bottom: number) =>
    line !== null && line.top < bottom && line.bottom > bottom - height;
  if (line === null || !liesOnIt(usual)) return Math.round(foot - usual);
  const off = settle([...pressed, line]);
  // With no room over the line either, it is nearer to its own place where it was.
  return Math.round(foot - (liesOnIt(off) ? usual : off));
}

/** The line that is typed on, where it shows in its field and that stands from `left` to `right`. */
function lineIn(list: HTMLElement, left: number, right: number): Span | null {
  const field = focusedIn(list.ownerDocument);
  if (!bringsKeyboard(field)) return null;
  const box = field.getBoundingClientRect();
  if (box.left >= right || box.right <= left) return null;
  const line = typedLine(field);
  const top = Math.max(line.top, box.top);
  const bottom = Math.min(line.bottom, box.bottom);
  return bottom > top ? { top, bottom } : null;
}

/** What is pressed, among what is by the line that is typed on. */
const PRESSED =
  'button, a[href], input, select, textarea, summary, [role="button"], [role="option"], [role^="menuitem"], [role="tab"]';
/** What holds a field and the buttons that go with it, where it is in nothing that is kept clear. */
const ROUND_A_FIELD = 'form, [role="dialog"], [role="menu"], [role="search"]';

/** How much more the line that is typed on counts than a button by it, where one of them has to be hidden. */
const LINE_COUNTS = 2;

/**
 * Where a toast of one line lies on neither the line that is typed on nor what is pressed by it, as near as
 * can be to its own place; or, with no such place, wherever it hides the least of them.
 */
function lowLiftOf(list: HTMLElement, front: HTMLElement, shown: Strip) {
  const box = list.getBoundingClientRect();
  const height = front.offsetHeight;
  const isAtTop = list.dataset.yPosition === "top";
  const foot =
    box.bottom + liftIn(getComputedStyle(list)) + (isAtTop ? height : 0);
  const left = box.left + front.offsetLeft;
  const right = left + front.offsetWidth;

  const { inReach } = keptIn(list, left, right);
  const field = focusedIn(list.ownerDocument);
  const isTyping = bringsKeyboard(field);
  const holders = new Set<Element>(inReach.keys());
  if (isTyping)
    holders.add(field.closest(ROUND_A_FIELD) ?? field.parentElement ?? field);
  /** Each as much of it as shows. The line is as wide as the window: what is beside a field is its own. */
  const near: (Span & { counts: number })[] = [];
  const add = ({ top, bottom }: Span, within: Span, counts = 1) => {
    const from = Math.max(top, within.top, shown.top);
    const to = Math.min(bottom, within.bottom, shown.foot);
    if (to - from >= 1) near.push({ top: from, bottom: to, counts });
  };
  if (isTyping)
    add(typedLine(field), field.getBoundingClientRect(), LINE_COUNTS);
  for (const holder of holders) {
    const within = holder.getBoundingClientRect();
    for (const el of holder.querySelectorAll(PRESSED)) {
      if (el === field) continue;
      const rect = el.getBoundingClientRect();
      if (rect.left >= right || rect.right <= left) continue;
      if (el.checkVisibility?.({ visibilityProperty: true }) === false)
        continue;
      add(rect, within);
    }
  }

  /** How much of `span` a toast that ends at `bottom` hides. */
  const lainOn = (span: Span, bottom: number) =>
    Math.max(
      0,
      Math.min(span.bottom, bottom) - Math.max(span.top, bottom - height),
    ) /
    (span.bottom - span.top);
  const hides = (bottom: number) =>
    near.reduce((sum, span) => sum + span.counts * lainOn(span, bottom), 0);
  // Taller than what is in sight, it has its head there.
  const highest = shown.top + height;
  const lowest = Math.max(highest, shown.foot - LOW_GAP);
  const own = Math.min(lowest, Math.max(highest, foot));
  const off: Span[] = [...near, ...inReach.values()];
  const places = [
    own,
    lowest,
    highest,
    ...off.flatMap(({ top, bottom }) => [
      top - LOW_GAP,
      bottom + LOW_GAP + height,
    ]),
  ]
    .filter((at) => at >= highest && at <= lowest)
    .sort((a, b) => Math.abs(a - own) - Math.abs(b - own));
  const bottom =
    places.find((at) => off.every((span) => lainOn(span, at) === 0)) ??
    places.reduce((best, at) => (hides(at) < hides(best) ? at : best));
  return Math.round(foot - bottom);
}

const placed = new WeakSet<HTMLElement>();

/** Puts a list where it should stand, by what a keyboard leaves in sight if there is one, and says where that is. */
function place(list: HTMLElement, shown: Strip | null): number {
  const now = liftIn(list.style);
  const isNew = !placed.has(list);
  const low = shown !== null && shown.foot - shown.top < LOW ? shown : null;
  const toasts = shownIn(list);
  const [front] = toasts;
  for (const toast of toasts) drawAsLine(toast, low !== null);
  // At the head of the window nothing of theirs is lain on, but for there.
  const isAtTop = list.dataset.yPosition === "top";
  if (isAtTop && low === null && now === 0) return 0;
  // Under the pointer, or with the focus in them, they stay: a press on Undo is on its way.
  if (!isNew && list.matches(":hover, :focus-within")) return now;
  let lift = 0;
  if (low !== null && front) lift = lowLiftOf(list, front, low);
  else if (!isAtTop) lift = liftOf(list, toasts, shown);
  if (isNew) list.style.transition = "none";
  if (lift !== now)
    if (lift === 0) list.style.removeProperty("translate");
    else list.style.setProperty("translate", `0 ${-lift}px`);
  if (isNew) {
    // New ones come up where they stand, with no move there.
    placed.add(list);
    list.getBoundingClientRect();
  }
  const still = windowOf(list).matchMedia?.("(prefers-reduced-motion: reduce)");
  list.style.transition = still?.matches ? "none" : MOVES;
  return lift;
}

/**
 * For the `Toaster`: keeps the toasts in its region off what is to stay clear, until the returned
 * function is called. What it stands over is placed a moment after it opens, slides in, is moved by a
 * scroll or a keyboard, so it is looked at each frame until it is at rest. With no toast on the page
 * nothing is listened to: a page's bar is there all the time, and scrolls by for as long.
 */
export function keepToastsClear(region: HTMLElement): () => void {
  const view = windowOf(region);
  let frame = 0;
  let still = 0;
  let last = "";
  let isTypedOver = false;
  /** While there are toasts. */
  let listening: AbortController | null = null;
  let letGo = () => {};
  const look = () => {
    view.cancelAnimationFrame(frame);
    frame = 0;
    const lists = [
      ...region.querySelectorAll<HTMLElement>("[data-sonner-toaster]"),
    ];
    if (lists.length === 0) {
      stop();
      return;
    }
    if (listening === null) listen();
    const { layout, shown } = viewportStrips(view);
    isTypedOver = shown.foot < layout.foot;
    const left = isTypedOver ? shown : null;
    const now = lists.map((list) => place(list, left)).join();
    still = now === last ? still + 1 : 0;
    last = now;
    if ((kept.size > 0 || isTypedOver) && still < AT_REST)
      frame = view.requestAnimationFrame(look);
  };
  const wake = () => {
    still = 0;
    if (frame === 0) frame = view.requestAnimationFrame(look);
  };
  // Without one, in an old engine or a test's DOM, a menu that changes its size is not followed.
  const sizes = view.ResizeObserver ? new view.ResizeObserver(wake) : null;
  const follow = () => {
    sizes?.disconnect();
    for (const element of kept.keys())
      if (element.ownerDocument === region.ownerDocument)
        sizes?.observe(element);
  };
  const watch = () => {
    follow();
    wake();
  };
  function listen() {
    listening = new AbortController();
    const { signal } = listening;
    letGo = holdLayoutProbe(view);
    watchers.add(watch);
    follow();
    view.addEventListener("resize", wake, { signal });
    view.addEventListener("scroll", wake, {
      signal,
      capture: true,
      passive: true,
    });
    for (const type of ["resize", "scroll"])
      view.visualViewport?.addEventListener(type, wake, { signal });
    // The line that is typed on may be another. One look tells, and it goes on only if they have to move.
    const typed = () => {
      if (!isTypedOver || frame !== 0) return;
      still = AT_REST;
      frame = view.requestAnimationFrame(look);
    };
    for (const type of ["focusin", "focusout", "input", "selectionchange"])
      region.ownerDocument.addEventListener(type, typed, {
        signal,
        passive: true,
      });
    region.addEventListener("mouseleave", wake, { signal });
    region.addEventListener("focusout", wake, { signal });
  }
  function stop() {
    listening?.abort();
    listening = null;
    letGo();
    letGo = () => {};
    watchers.delete(watch);
    sizes?.disconnect();
  }
  // Before the frame that first draws a new toast.
  const toasts = new view.MutationObserver(() => {
    still = 0;
    look();
  });
  toasts.observe(region, { childList: true, subtree: true });
  look();
  return () => {
    stop();
    toasts.disconnect();
    view.cancelAnimationFrame(frame);
  };
}
