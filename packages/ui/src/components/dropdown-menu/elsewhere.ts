import { hideOthers } from "aria-hidden";
import type * as React from "react";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { isElement, isNode } from "../../lib/other-window.ts";
import { inToastRegion } from "../../lib/toast-region.ts";
import { sel } from "../../names/index.ts";
import type { PointerDownOutsideEvent } from "../menu-sheet/tap-outside.ts";

/**
 * A menu in another window's document (Document Picture-in-Picture, a
 * frame) takes over what Radix reads from this window for it (UI-465).
 * Radix tells a keyboard from its `keydown`s in this window's document, so
 * opened from the keys there it put the focus on no item, nor a submenu's;
 * and it moves the focus with the arrow keys and a typed letter by comparing
 * with this window's `document.activeElement`, which never changes there, so
 * every move ran on to the last item and a letter typed twice never moved
 * on. These do the same in the menu's own document.
 */

/** What the keys walk: its items, and what holds them. */
interface Rows {
  items: string;
  content: string;
  /** Whether Page Up and Page Down go to its ends. */
  pages: boolean;
}

const MENU: Rows = {
  items: '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]',
  content: "[data-radix-menu-content]",
  pages: true,
};

/** A `Select`'s list. */
export const LIST: Rows = {
  items: '[role="option"]',
  content: sel("orz-select-content"),
  pages: false,
};

/** The items of a content that take the focus, in order: its own, not a submenu's. */
function itemsOf(content: HTMLElement, rows: Rows): HTMLElement[] {
  return [...content.querySelectorAll<HTMLElement>(rows.items)].filter(
    (item) =>
      !item.hasAttribute("data-disabled") &&
      item.closest(rows.content) === content,
  );
}

/** Focuses the first item of a menu's content; whether there was one. */
export function focusFirstItem(content: HTMLElement): boolean {
  const first = itemsOf(content, MENU)[0];
  first?.focus({ preventScroll: true });
  return first !== undefined;
}

// Radix's: the keys that go to the first item, and to the last, from the
// content itself; on an item, ↓ and ↑ go on by one, without wrapping round.
const FIRST_KEYS = ["ArrowDown", "PageUp", "Home"];
const LAST_KEYS = ["ArrowUp", "PageDown", "End"];

/** A typed run of letters, kept a second, per content. */
const searches = new WeakMap<
  HTMLElement,
  { text: string; timer: ReturnType<typeof setTimeout> | undefined }
>();

/** An item's words: of an option, those its value is shown by. */
const textOf = (item: HTMLElement) => {
  const named = item.getAttribute("aria-labelledby");
  const words =
    (named && item.ownerDocument.getElementById(named)?.textContent) ||
    item.textContent;
  return words?.trim() ?? "";
};

/** Radix's match: from the item after the focused one round, a run of one letter moving on. */
function nextMatch(
  items: HTMLElement[],
  search: string,
  current: HTMLElement | undefined,
): HTMLElement | undefined {
  const repeated =
    search.length > 1 && [...search].every((char) => char === search[0]);
  const wanted = (repeated ? search[0] : search)?.toLowerCase() ?? "";
  const at = current === undefined ? 0 : Math.max(items.indexOf(current), 0);
  let round = [...items.slice(at), ...items.slice(0, at)];
  if (wanted.length === 1) round = round.filter((item) => item !== current);
  const match = round.find((item) =>
    textOf(item).toLowerCase().startsWith(wanted),
  );
  return match === current ? undefined : match;
}

/**
 * For the `onKeyDownCapture` of a menu's content in another window, or a
 * select's: the arrow keys, Home, End, Page Up and Down, and a typed letter,
 * which it handles itself and keeps from Radix. A key on a submenu's open
 * trigger, or in a filtering submenu's box, is left to them.
 */
export function keysElsewhere(
  event: React.KeyboardEvent<HTMLElement>,
  rows: Rows = MENU,
): void {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey)
    return;
  const content = event.currentTarget;
  const target = event.target;
  if (!isElement(target)) return;
  const onItem =
    target.matches(rows.items) && target.closest(rows.content) === content;
  if (target !== content && !onItem) return;
  if (!rows.pages && event.key.startsWith("Page")) return;
  const items = itemsOf(content, rows);
  const current = onItem ? target : undefined;
  const at = current === undefined ? -1 : items.indexOf(current);
  let to: HTMLElement | undefined;
  if (current === undefined && FIRST_KEYS.includes(event.key)) to = items[0];
  else if (current === undefined && LAST_KEYS.includes(event.key))
    to = items.at(-1);
  else if (event.key === "Home" || event.key === "PageUp") to = items[0];
  else if (event.key === "End" || event.key === "PageDown") to = items.at(-1);
  else if (event.key === "ArrowDown") to = items[at + 1];
  else if (event.key === "ArrowUp") to = at > 0 ? items[at - 1] : undefined;
  else if (event.key.length === 1) {
    const search = searches.get(content) ?? { text: "", timer: undefined };
    // Space picks the item, unless it is part of a run being typed.
    if (event.key === " " && search.text === "") return;
    if (target.getAttribute("aria-expanded") === "true") return;
    event.preventDefault();
    clearTimeout(search.timer);
    search.text += event.key;
    search.timer = setTimeout(() => {
      search.text = "";
    }, 1000);
    searches.set(content, search);
    nextMatch(items, search.text, current)?.focus();
    return;
  } else return;
  event.preventDefault();
  to?.focus();
}

/**
 * Hides the rest of a menu's window from a screen reader for as long as the menu is on the page, as
 * Radix hides this one's under its modal menu (UI-662). Null for one that holds no other window.
 *
 * By what Radix itself does it with, which counts who hid what: of a dialog opened from the menu, and
 * of the menu, either may go first, and the page is found again once both have.
 */
export function useHiddenElsewhere(surface: HTMLElement | null): void {
  useEffect(() => {
    if (surface !== null) return hideOthers(surface);
  }, [surface]);
}

/** Radix's word of a press outside a layer, which a caller may refuse. */
type PressOutside = (event: PointerDownOutsideEvent) => void;

/**
 * Radix judges a press outside a menu or a select by `instanceof Node`
 * against this realm's `Node`, which no node of another window is, so there a
 * press outside never closed it (UI-465, UI-624). One that is not of this
 * realm is judged here instead, as Radix would: the caller's handlers first,
 * then it closes unless one prevented it. A menu's submenus are not outside,
 * nor is a toast.
 */
export function usePressOutsideElsewhere(
  surface: HTMLElement | null,
  layer: {
    elsewhere: Document | null;
    open: boolean;
    setOpen: (open: boolean) => void;
    triggerRef: RefObject<HTMLElement | null>;
  } | null,
  onPointerDownOutside: PressOutside,
  onInteractOutside?: PressOutside,
): void {
  const latest = useRef({ layer, onPointerDownOutside, onInteractOutside });
  useLayoutEffect(() => {
    latest.current = { layer, onPointerDownOutside, onInteractOutside };
  });
  const elsewhere = layer?.elsewhere ?? null;
  const open = layer?.open ?? false;
  useEffect(() => {
    if (elsewhere === null || !open || surface === null) return;
    const press = (event: PointerEvent) => {
      const target = event.target;
      // A node of this realm Radix judges itself.
      if (target instanceof Node || !isNode(target)) return;
      const { layer, onPointerDownOutside, onInteractOutside } = latest.current;
      if (
        surface.contains(target) ||
        inToastRegion(target) ||
        layer?.triggerRef.current?.contains(target) ||
        (surface.matches(MENU.content) &&
          isElement(target) &&
          target.closest(MENU.content))
      )
        return;
      const view = elsewhere.defaultView ?? window;
      const outside = new view.CustomEvent(
        "dismissableLayer.pointerDownOutside",
        {
          cancelable: true,
          detail: { originalEvent: event },
        },
      );
      onPointerDownOutside(outside);
      onInteractOutside?.(outside);
      if (!outside.defaultPrevented) layer?.setOpen(false);
    };
    elsewhere.addEventListener("pointerdown", press, true);
    return () => elsewhere.removeEventListener("pointerdown", press, true);
  }, [elsewhere, open, surface]);
}

/**
 * A menu's or a select's window losing the focus closes it. Radix hears this
 * window alone, which loses the focus to the other one, or to a frame on the
 * press into it that opened the menu (UI-465): `thisWindowBlurring` is set
 * through that blur, for the one that holds `open` to refuse Radix's close.
 * `events` are what closes it in the window it is in.
 */
export function useBlurElsewhere(
  elsewhere: Document | null,
  open: boolean,
  thisWindowBlurring: RefObject<boolean>,
  close: () => void,
  events: readonly ("blur" | "resize")[] = JUST_BLUR,
): void {
  const latestClose = useRef(close);
  useLayoutEffect(() => {
    latestClose.current = close;
  });
  // A layout effect, so its listener comes before Radix's, which an effect
  // adds once the menu is open.
  useLayoutEffect(() => {
    if (elsewhere === null || !open) return;
    const view = elsewhere.defaultView;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const blurring = () => {
      thisWindowBlurring.current = true;
      clearTimeout(timer);
      // Through the rest of this blur's listeners, Radix's among them.
      timer = setTimeout(() => {
        thisWindowBlurring.current = false;
      }, 0);
    };
    const closeThere = () => latestClose.current();
    window.addEventListener("blur", blurring, true);
    for (const event of events) view?.addEventListener(event, closeThere);
    return () => {
      clearTimeout(timer);
      thisWindowBlurring.current = false;
      window.removeEventListener("blur", blurring, true);
      for (const event of events) view?.removeEventListener(event, closeThere);
    };
  }, [elsewhere, open, thisWindowBlurring, events]);
}

const JUST_BLUR = ["blur"] as const;
