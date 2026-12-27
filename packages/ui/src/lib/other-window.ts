import type * as React from "react";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";

/**
 * A part may stand in another window's document: one an app portals into a
 * Document Picture-in-Picture window, or a frame. That document holds its own
 * focus and its own ids, which this window's `document` never names, and its
 * nodes are of that window's realm, whose classes this realm's `instanceof`
 * rejects. A menu there that read either from this window lost the focus on
 * closing (UI-463). These read them from the node itself.
 */

/**
 * Whether `target` is an element, of this window or another. Typed as an
 * HTML element, as what a part reads or focuses is.
 */
export function isElement(target: unknown): target is HTMLElement {
  return (
    typeof target === "object" &&
    target !== null &&
    (target as Node).nodeType === 1
  );
}

/** Whether `target` is a node, of this window or another. */
export function isNode(target: unknown): target is Node {
  return (
    typeof target === "object" &&
    target !== null &&
    typeof (target as Node).nodeType === "number"
  );
}

/** Whether `node` is a shadow root, of this window or another. */
export function isShadowRoot(node: unknown): node is ShadowRoot {
  return isNode(node) && node.nodeType === 11 && "host" in node;
}

/** Whether `node` is text, a comment or another node of characters. */
export function isCharacterData(node: unknown): node is CharacterData {
  return isNode(node) && [3, 4, 7, 8].includes(node.nodeType);
}

/** The document `node` is in: the one whose focus and ids it sees. */
export function documentOf(node: Node | null | undefined): Document {
  return node?.ownerDocument ?? document;
}

/**
 * The window `node` is in, which hears the presses made there. Only its own
 * observers, media queries and frames follow how that window lays the node
 * out: this window's never hear of a Picture-in-Picture window's (UI-466).
 */
export function windowOf(
  node: Node | null | undefined,
): Window & typeof globalThis {
  return documentOf(node).defaultView ?? window;
}

/**
 * What a modal dialog needs in place of Radix when it is portalled into
 * another window's document, a Picture-in-Picture window or a frame (UI-232).
 * Radix reads the global `document` and this realm's `Node`, so there it
 * focused the dialog itself on open, let Tab walk out, never closed on a
 * press of the scrim, and locked this window's scrolling instead of that
 * one's.
 */

/** The document `container` is in, when it is not this one. */
export function otherDocument(
  container: Element | DocumentFragment | null | undefined,
): Document | null {
  if (container == null || typeof document === "undefined") return null;
  const owner = container.ownerDocument;
  return owner === document ? null : owner;
}

/**
 * For the `onPointerDown` of a part Radix holds as pressed until the pointer
 * lifts, a tooltip's trigger or a hover card, which it hears on this window's
 * document alone: in another window the press never ended, so no focus opened
 * that tooltip again, and the card never closed (UI-607). The lift there is
 * told to this document's own listeners, and bubbles no further.
 */
export function tellRelease(event: React.PointerEvent<Element>): void {
  const owner = event.currentTarget.ownerDocument;
  if (owner === document) return;
  owner.addEventListener(
    "pointerup",
    () => {
      document.dispatchEvent(new PointerEvent("pointerup"));
    },
    { capture: true, once: true },
  );
}

/**
 * Radix's tabbable candidates: what takes focus from Tab, in document order.
 * No `instanceof`: the nodes are of the other window's realm.
 */
function candidates(container: HTMLElement): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  const walker = container.ownerDocument.createTreeWalker(
    container,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        const element = node as HTMLElement & { disabled?: boolean };
        const hiddenInput =
          element.tagName === "INPUT" &&
          (element as HTMLInputElement).type === "hidden";
        if (element.disabled || element.hidden || hiddenInput)
          return NodeFilter.FILTER_SKIP;
        return element.tabIndex >= 0
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      },
    },
  );
  while (walker.nextNode()) nodes.push(walker.currentNode as HTMLElement);
  return nodes;
}

function visible(element: HTMLElement): boolean {
  return element.checkVisibility?.({ checkVisibilityCSS: true }) ?? true;
}

function focus(element: HTMLElement, select: boolean) {
  const before = element.ownerDocument.activeElement;
  element.focus({ preventScroll: true });
  if (
    select &&
    element !== before &&
    element.tagName === "INPUT" &&
    typeof (element as HTMLInputElement).select === "function"
  )
    (element as HTMLInputElement).select();
}

/**
 * Radix's autofocus on open: the first candidate that takes the focus,
 * skipping links, its text selected; the dialog itself when none does.
 */
export function focusFirst(container: HTMLElement): void {
  const owner = container.ownerDocument;
  const before = owner.activeElement;
  for (const candidate of candidates(container)) {
    if (candidate.tagName === "A") continue;
    focus(candidate, true);
    if (owner.activeElement !== before) return;
  }
  container.focus({ preventScroll: true });
}

/**
 * For the dialog's `onKeyDown`: Tab past the last control comes round to
 * the first, Shift+Tab before the first to the last. Radix compares its
 * edges with this window's `document.activeElement`, which never names an
 * element of another document, so its loop never closed.
 */
export function loopTab(event: React.KeyboardEvent<HTMLElement>): void {
  if (
    event.key !== "Tab" ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.defaultPrevented ||
    event.nativeEvent.isComposing
  )
    return;
  const container = event.currentTarget;
  const focused = container.ownerDocument.activeElement;
  // A key from a layer the dialog opened bubbles here through React, but its
  // focus is that layer's to move.
  if (focused === null || !container.contains(focused)) return;
  const shown = candidates(container).filter(visible);
  const first = shown[0];
  const last = shown[shown.length - 1];
  if (first === undefined) {
    event.preventDefault();
    return;
  }
  if (
    event.shiftKey
      ? focused === first || focused === container
      : focused === last
  ) {
    event.preventDefault();
    focus(event.shiftKey ? last : first, true);
  }
}

/**
 * Radix's focus trap, in the dialog's own document: focus that lands
 * behind the dialog goes back to where it was inside. Behind is what Radix
 * hid from assistive technology when the dialog opened, marked
 * `data-aria-hidden`: a menu or popover the dialog opens afterwards is not
 * marked, and keeps the focus it takes.
 *
 * It also undoes a steal Radix makes there. Its trap focuses the dialog
 * itself whenever a node inside is removed while `document.activeElement` is
 * `document.body`, taken to mean the focused node was the one removed; but
 * that is this window's document, whose focus is on its body whenever
 * nothing here holds it, so a line removed from the dialog took the focus
 * off the field being typed in. A press on the dialog's own blank face still
 * focuses it, as it does here.
 */
function keepFocus(container: HTMLElement): () => void {
  const owner = container.ownerDocument;
  let last: HTMLElement | null = null;
  let pressing = false;
  const press = () => {
    pressing = true;
    setTimeout(() => {
      pressing = false;
    }, 0);
  };
  const focusIn = (event: FocusEvent) => {
    // Radix traps only while open, not through the closing animation.
    if (container.getAttribute("data-state") === "closed") return;
    const target = event.target as HTMLElement;
    if (container.contains(target)) {
      const from = event.relatedTarget as HTMLElement | null;
      if (
        target === container &&
        !pressing &&
        from !== null &&
        from !== container &&
        from.isConnected &&
        container.contains(from)
      ) {
        from.focus({ preventScroll: true });
        return;
      }
      last = target;
      return;
    }
    if (typeof target.closest !== "function") return;
    if (target.closest("[data-aria-hidden]") === null) return;
    if (last?.isConnected && container.contains(last))
      last.focus({ preventScroll: true });
    else focusFirst(container);
  };
  container.addEventListener("pointerdown", press, true);
  owner.addEventListener("focusin", focusIn);
  return () => {
    container.removeEventListener("pointerdown", press, true);
    owner.removeEventListener("focusin", focusIn);
  };
}

// Keyed by the dialog's content element, which Radix dispatches both
// autofocus events on, as `rememberOpener` keys its openers.
const keepers = new WeakMap<EventTarget, () => void>();

/** For `onOpenAutoFocus`: starts keeping the focus inside. */
export function holdFocus(event: Event): void {
  const content = event.currentTarget as HTMLElement | null;
  if (content === null) return;
  keepers.get(content)?.();
  keepers.set(content, keepFocus(content));
}

/** For `onCloseAutoFocus`: stops, before the focus is handed back. */
export function releaseFocus(event: Event): void {
  if (event.currentTarget === null) return;
  keepers.get(event.currentTarget)?.();
  keepers.delete(event.currentTarget);
}

const locks = new WeakMap<Document, { count: number; release: () => void }>();

/**
 * Locks `owner`'s own scrolling while a dialog covers it, or a menu holds
 * it, counted, so the last of several open there releases it.
 *
 * Only the root: the scrim and the dialog are fixed, so a wheel that runs
 * out over them goes to the viewport and never to a scroller of the page
 * behind. A classic scroll bar would leave with the overflow and widen the
 * page under the scrim, so its gutter stays where the root had one.
 */
export function lockScroll(owner: Document): () => void {
  const held = locks.get(owner);
  if (held !== undefined) held.count++;
  else {
    const root = owner.documentElement;
    const { overflow, scrollbarGutter } = root.style;
    const bar =
      owner.defaultView !== null &&
      owner.defaultView.innerWidth > root.clientWidth;
    root.style.overflow = "hidden";
    if (bar) root.style.scrollbarGutter = "stable";
    locks.set(owner, {
      count: 1,
      release() {
        root.style.overflow = overflow;
        root.style.scrollbarGutter = scrollbarGutter;
      },
    });
  }
  let released = false;
  return () => {
    const lock = locks.get(owner);
    if (released || lock === undefined) return;
    released = true;
    lock.count--;
    if (lock.count > 0) return;
    lock.release();
    locks.delete(owner);
  };
}

/** The holds on each window's page, by the turn each was taken in, and what lets the page go. */
const pointerHolds = new WeakMap<
  Document,
  { turns: number[]; release: () => void }
>();
/** The turn of the last hold taken, in any window. */
let lastTurn = 0;
const pointerHoldsChanged = new Set<() => void>();
const hearPointerHolds = (changed: () => void) => {
  pointerHoldsChanged.add(changed);
  return () => {
    pointerHoldsChanged.delete(changed);
  };
};
const hearNothing = () => () => {};

/** `owner`'s page off the pointer, until the returned function is called. */
function takeNoPointer(owner: Document): () => void {
  // A test's DOM may have none, nor a pointer to keep off the page.
  if (!owner.adoptedStyleSheets) return () => {};
  const sheet = new (windowOf(owner.body).CSSStyleSheet)();
  sheet.replaceSync("body { pointer-events: none }");
  owner.adoptedStyleSheets = [...owner.adoptedStyleSheets, sheet];
  return () => {
    owner.adoptedStyleSheets = owner.adoptedStyleSheets.filter(
      (each) => each !== sheet,
    );
  };
}

/**
 * Takes `owner`'s page off the pointer while a menu holds it, as Radix's
 * modal menu takes this window's: a press lands on no control of the page,
 * only on the menu, which keeps the pointer for itself. Counted, as
 * `lockScroll` is.
 *
 * By a stylesheet of its own rather than inline on `<body>`, where Radix writes
 * for a dialog. A dialog opened from the menu found the menu's `none` there,
 * took it for the page's own and put it back as it closed, long after the
 * menu had: nothing in that window could be pressed again (UI-648).
 */
export function holdPointer(owner: Document): () => void {
  const turn = ++lastTurn;
  const held = pointerHolds.get(owner);
  if (held !== undefined) held.turns.push(turn);
  else {
    pointerHolds.set(owner, { turns: [turn], release: takeNoPointer(owner) });
  }
  for (const changed of pointerHoldsChanged) changed();
  return () => {
    const hold = pointerHolds.get(owner);
    const at = hold?.turns.indexOf(turn) ?? -1;
    if (hold === undefined || at === -1) return;
    hold.turns.splice(at, 1);
    if (hold.turns.length === 0) {
      hold.release();
      pointerHolds.delete(owner);
    }
    for (const changed of pointerHoldsChanged) changed();
  };
}

/**
 * What a dialog's or a sheet's content lays over its style in `owner`, another window, while a menu
 * opened over it holds the page there. Radix gives the content of a modal layer the pointer back, over
 * the page's, and knows of no menu that holds another window: a press on the dialog beside its open
 * menu pressed what it landed on as well (UI-631). In this window Radix takes the content under a menu
 * off the pointer itself. One opened from a menu that stays open is over that menu, and keeps it.
 */
export function useHeldStyle(
  owner: Document | null,
  open: boolean,
): React.CSSProperties | undefined {
  const latest = useSyncExternalStore(
    owner === null ? hearNothing : hearPointerHolds,
    () => (owner && pointerHolds.get(owner)?.turns.at(-1)) ?? 0,
    () => 0,
  );
  const [openedAt, setOpenedAt] = useState(Number.POSITIVE_INFINITY);
  useLayoutEffect(() => {
    if (owner !== null) setOpenedAt(open ? lastTurn : Number.POSITIVE_INFINITY);
  }, [owner, open]);
  return latest > openedAt ? { pointerEvents: "none" } : undefined;
}
