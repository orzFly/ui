import { FocusScope } from "radix-ui/internal";
import { createElement, type ReactNode, useSyncExternalStore } from "react";

/**
 * The `Toaster`'s regions on the page, kept here rather than in the Toaster's
 * own module so an overlay can find them without pulling sonner into every
 * bundle that has a dialog.
 */
const regions = new Set<HTMLElement>();
const listeners = new Set<() => void>();
let snapshot: readonly HTMLElement[] = [];
const NONE: readonly HTMLElement[] = [];

function publish() {
  snapshot = [...regions];
  for (const listener of listeners) listener();
}

/** For the `Toaster`: lists its region until the returned function is called. */
export function addToastRegion(region: HTMLElement): () => void {
  regions.add(region);
  publish();
  return () => {
    regions.delete(region);
    publish();
  };
}

/** Whether `node` is inside one of the toasts' regions. */
export function inToastRegion(node: Node | null): boolean {
  if (node === null) return false;
  for (const region of regions) if (region.contains(node)) return true;
  return false;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Radix before 1.7 has no focus-scope branches; there a trapping overlay
// keeps the toasts out of the keyboard's reach, as it always did.
const useFocusScopeBranch: (node: HTMLElement | null) => void =
  FocusScope.useFocusScopeBranch ?? (() => {});

function Branch({ region }: { region: HTMLElement }) {
  useFocusScopeBranch(region);
  return null;
}

const keys = new WeakMap<HTMLElement, number>();
let nextKey = 0;
function keyOf(region: HTMLElement) {
  let key = keys.get(region);
  if (key === undefined) {
    key = nextKey++;
    keys.set(region, key);
  }
  return key;
}

/**
 * Rendered inside an overlay's Radix content: its focus trap then counts the
 * toasts as its own, as it counts a menu or popover opened from inside it, so
 * the Toaster's hotkey can take the focus to a toast's action and back while
 * the overlay holds the rest of the page. Tab still cycles inside the
 * overlay; only the hotkey, a press or a screen reader reaches the toasts.
 */
export function ToastRegionBranches(): ReactNode {
  const current = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => NONE,
  );
  return current.map((region) =>
    createElement(Branch, { key: keyOf(region), region }),
  );
}
