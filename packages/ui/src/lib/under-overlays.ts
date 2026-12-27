import { sel } from "../names/index.ts";
import { isElement, windowOf } from "./other-window.ts";

/**
 * What lies under an open modal overlay, which the pointer is kept from until it closes (UI-641).
 *
 * `pointer-events: none` on `<body>` does not keep it from an element that sets `auto` for itself, as
 * the buttons of a bar do that lets the pointer past between them: a press meant to close a menu
 * pressed such a button as well. So what is under an overlay goes by what could be seen there as it
 * opened, and not by any style. What comes later is over it: a submenu, a tooltip, another library's
 * list opened from a dialog, wherever on the page that library puts it, or had it hidden until then.
 */
interface Overlay {
  /** The document it is in, which may be another window's. */
  owner: Document;
  /** The outermost of the elements that were there. */
  there: WeakSet<Element>;
  /** What was put on the page since, in one of those as well. */
  since: WeakSet<Element>;
}
const open = new Set<Overlay>();

/**
 * What is never under one: a toast, whose action can be pressed whatever is open, and the scrim of a
 * dialog or a sheet, which stands there for the presses.
 */
const NEVER = `[data-sonner-toaster], ${sel("orz-dialog-overlay")}, ${sel("orz-sheet-overlay")}`;

/**
 * Whether anything of `element` can be seen: not of a panel that waits, hidden, at the end of
 * `<body>`, nor of a box that holds nothing but such panels. It ends at the first that can.
 */
function shows(element: Element): boolean {
  const seen = element.checkVisibility?.({
    opacityProperty: true,
    visibilityProperty: true,
  });
  if (seen === false) return false;
  const { childNodes } = element;
  return (
    childNodes.length === 0 ||
    [...childNodes].some((child) =>
      isElement(child) ? shows(child) : child.textContent?.trim() !== "",
    )
  );
}

/**
 * Takes what is on the page now to be under an overlay that opens in `container`, until the returned
 * function is called. `surface` is the overlay's own element, where one is still there from the last
 * time, closing.
 */
export function openOver(
  container: Element | DocumentFragment,
  surface: Element | null,
): () => void {
  const owner = container.ownerDocument;
  const there = new WeakSet<Element>();
  const since = new WeakSet<Element>();
  const add = (among: Element | DocumentFragment, but: Element | null) => {
    for (const child of among.children)
      if (child !== but && !child.contains(surface) && shows(child))
        there.add(child);
  };
  add(container, null);
  for (
    let node = container as Element;
    node !== owner.body && node.parentElement !== null;
    node = node.parentElement
  )
    add(node.parentElement, node);
  const arrivals = new (windowOf(owner.body).MutationObserver)((records) => {
    for (const { addedNodes } of records)
      for (const node of addedNodes) if (isElement(node)) since.add(node);
  });
  arrivals.observe(owner.body, { childList: true, subtree: true });
  const overlay = { owner, there, since };
  open.add(overlay);
  return () => {
    open.delete(overlay);
    arrivals.disconnect();
  };
}

/** Whether a modal overlay is open in `owner`. */
export function isOverlaid(owner: Document): boolean {
  for (const overlay of open) if (overlay.owner === owner) return true;
  return false;
}

/** Whether `element` lies under an open modal overlay. */
export function isUnder(element: Element): boolean {
  if (open.size === 0 || element.closest(NEVER) !== null) return false;
  for (const { there, since } of open)
    for (
      let node: Element | null = element;
      node !== null && !since.has(node);
      node = node.parentElement
    )
      if (there.has(node)) return true;
  return false;
}
