import { createContext } from "react";
import { MD_UP } from "../../hooks/use-media-query.ts";
import { finePointer } from "../dropdown-menu/filter-box.tsx";

/**
 * Whether a menu opened from `trigger` rises from the bottom of the screen as
 * a sheet: a phone, which is narrower than `md` and has no fine pointer at the
 * trigger. Without `matchMedia` (the server, an old engine) it never does.
 */
export function sheetFormAt(trigger: Element | null): boolean {
  if (typeof matchMedia !== "function") return false;
  return !finePointer(trigger) && !matchMedia(MD_UP).matches;
}

/**
 * What a sheet's title bar calls the menu: the element's `aria-label`, the
 * text its `aria-labelledby` points to, its `<label>`s', or its own text,
 * whichever comes first; "" with none.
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

/** An element's text as one line; each text node a word apart, so a name and a value set side by side in spans do not run together. */
function textOf(el: Element): string {
  const parts: string[] = [];
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    if (text && !node.parentElement?.closest("[aria-hidden=true]")) {
      parts.push(text);
    }
  }
  return parts.join(" ").replace(/\s+/g, " ");
}

/**
 * Set by a `FilterMenu` opening as a sheet, for the `PopoverContent` it
 * renders; that content gives its own children `false` again, so a popover in
 * the menu's `header` stays a popover.
 */
export const SheetFormContext = createContext(false);
