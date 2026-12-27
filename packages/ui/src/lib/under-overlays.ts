import { sel } from "../names/index.ts";

/**
 * What lies under an open modal overlay, which the pointer is kept from until it closes (UI-641).
 *
 * `pointer-events: none` on `<body>` does not keep it from an element that sets `auto` for itself, as
 * the buttons of a bar do that lets the pointer past between them: a press meant to close a menu
 * pressed such a button as well. So what is under an overlay goes by what stood there as it opened,
 * and not by any style. What comes later is over it: a submenu, a tooltip, another library's list
 * opened from a dialog.
 */
interface Overlay {
  /** The document it is in, which may be another window's. */
  owner: Document;
  /** The outermost of the elements that were there. */
  there: WeakSet<Element>;
}
const open = new Set<Overlay>();

/**
 * What is never under one: a toast, whose action can be pressed whatever is open, and the scrim of a
 * dialog or a sheet, which stands there for the presses.
 */
const NEVER = `[data-sonner-toaster], ${sel("orz-dialog-overlay")}, ${sel("orz-sheet-overlay")}`;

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
  const add = (among: Element | DocumentFragment, but: Element | null) => {
    for (const child of among.children)
      if (child !== but && !child.contains(surface)) there.add(child);
  };
  add(container, null);
  for (
    let node = container as Element;
    node !== owner.body && node.parentElement !== null;
    node = node.parentElement
  )
    add(node.parentElement, node);
  const overlay = { owner, there };
  open.add(overlay);
  return () => {
    open.delete(overlay);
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
  for (const { there } of open)
    for (
      let node: Element | null = element;
      node !== null;
      node = node.parentElement
    )
      if (there.has(node)) return true;
  return false;
}
