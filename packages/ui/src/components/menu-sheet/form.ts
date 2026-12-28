import {
  createContext,
  type RefObject,
  useLayoutEffect,
  useReducer,
  useRef,
} from "react";
import { MD_UP } from "../../hooks/use-media-query.ts";
import { finePointer } from "../../lib/fine-pointer.ts";
import { windowOf } from "../../lib/other-window.ts";
import { inHandoff } from "./handoff.ts";

/**
 * Whether a menu opened from `trigger` rises from the bottom of the screen as
 * a sheet: a phone, which is narrower than `md` and has no fine pointer at the
 * trigger. Narrower is the trigger's own window, where the menu opens: a
 * narrow frame or Picture-in-Picture window beside a wide page is as narrow
 * as a phone (UI-466). Without `matchMedia` (the server, an old engine) it
 * never does.
 */
export function sheetFormAt(trigger: Element | null): boolean {
  if (typeof matchMedia !== "function") return false;
  const view = windowOf(trigger);
  if (typeof view.matchMedia !== "function") return false;
  return !finePointer(trigger) && !view.matchMedia(MD_UP).matches;
}

/**
 * What a menu is called after the element that opens it: the element's
 * `aria-label`, the text its `aria-labelledby` points to, its `<label>`s', or
 * its own text, whichever comes first; "" with none.
 */
export function nameOf(el: Element | null): string {
  if (el === null) return "";
  const label = el.getAttribute("aria-label")?.trim();
  if (label) return label;
  const ids = el.getAttribute("aria-labelledby")?.split(/\s+/) ?? [];
  const labelledBy = ids
    .map((id) => (id ? el.ownerDocument.getElementById(id) : null))
    .filter((target) => target !== null && target !== el)
    .map((target) => textOf(target as Element))
    .join(" ")
    .trim();
  if (labelledBy) return labelledBy;
  const owned = (el as Partial<HTMLButtonElement>).labels;
  const labels = owned ? Array.from(owned, textOf).join(" ").trim() : "";
  if (labels) return labels;
  return textOf(el);
}

/**
 * An element's text as one line; each text node a word apart, so a name and
 * a value set side by side in spans do not run together. Text hidden from
 * assistive technology inside it, or on it, is no part of its name; what a
 * modal menu hides around itself as it opens is no part of the question.
 */
function textOf(el: Element): string {
  const parts: string[] = [];
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    if (text && !hiddenWithin(node.parentElement, el)) parts.push(text);
  }
  return parts.join(" ").replace(/\s+/g, " ");
}

function hiddenWithin(from: Element | null, root: Element): boolean {
  for (let at = from; at !== null; at = at.parentElement) {
    if (at.getAttribute("aria-hidden") === "true") return true;
    if (at === root) return false;
  }
  return false;
}

export interface SheetForm {
  /** Opened as a sheet: decided as it opens, and kept until it opens again, through its closing. */
  sheet: boolean;
  /** The trigger had a fine pointer as it opened, so the focus went to what takes typing. */
  fine: boolean;
  /** Its last opening or closing was one side of a handover (`markHandoff`). */
  handoff: boolean;
  /**
   * The trigger's name as the surface opened (`nameOf`), what a sheet's title
   * bar says and a `FilterMenu` is called unless the caller names it. Read
   * then: a modal surface hides the rest of the page, its trigger included,
   * from assistive technology once it is open.
   */
  name: string;
}

/**
 * The form a surface opens in, decided once as `open` turns true: turning
 * the phone or raising its keyboard never swaps a menu for a sheet under the
 * finger. A surface open before its trigger has mounted decides again once
 * it has, so a `[data-pointer]` around the trigger still counts.
 */
export function useSheetForm(
  open: boolean,
  trigger: RefObject<Element | null>,
): SheetForm {
  const state = useRef({
    open: false,
    sheet: false,
    fine: true,
    handoff: false,
    name: "",
    pending: false,
  });
  const now = state.current;
  if (open !== now.open) {
    const at = trigger.current;
    const sheet = open ? sheetFormAt(at) : now.sheet;
    state.current = {
      open,
      sheet,
      fine: open ? finePointer(at) : now.fine,
      handoff: inHandoff(),
      name: open ? nameOf(at) : now.name,
      pending: open && at === null,
    };
  }
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => {
    const decided = state.current;
    const at = trigger.current;
    if (!decided.pending || at === null) return;
    decided.pending = false;
    const sheet = sheetFormAt(at);
    const fine = finePointer(at);
    const name = nameOf(at);
    if (
      sheet === decided.sheet &&
      fine === decided.fine &&
      name === decided.name
    ) {
      return;
    }
    decided.sheet = sheet;
    decided.fine = fine;
    decided.name = name;
    rerender();
  });
  const { sheet, fine, handoff, name } = state.current;
  return { sheet, fine, handoff, name };
}

/**
 * Set by a `FilterMenu` opening as a sheet, for the `PopoverContent` it
 * renders; that content gives its own children `false` again, so a popover in
 * the menu's `header` stays a popover.
 */
export const SheetFormContext = createContext(false);
