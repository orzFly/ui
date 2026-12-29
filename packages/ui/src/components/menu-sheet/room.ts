import { useLayoutEffect } from "react";
import { holdFocusInPlace } from "../../lib/focus-in-place.ts";
import { bringsKeyboard } from "../../lib/keyboard.ts";
import { windowOf } from "../../lib/other-window.ts";
import { isTouchWebKit } from "../../lib/platform.ts";
import { followViewport, viewportStrips } from "../../lib/viewport-strips.ts";
import { sel } from "../../names/index.ts";

/**
 * Under this, what stands still at the top of a sheet, its title, its filter and what a menu has
 * under that, leaves its rows no height: a phone on its side shows 120px or so over its keyboard.
 */
const SHORT = 320;

/** The rows under a sheet's filter, and each of them. */
const ROWS = `${sel("orz-filter-menu-list")}, ${sel("orz-dropdown-menu-filter-list")}`;
const ROW = [
  sel("orz-filter-menu-row"),
  sel("orz-dropdown-menu-item"),
  sel("orz-dropdown-menu-checkbox-item"),
  sel("orz-dropdown-menu-radio-item"),
  sel("orz-dropdown-menu-sub-trigger"),
].join(", ");

/** The surfaces that are sheets now, a submenu's among them, which stands inside its menu's. */
const sheets = new WeakSet<Element>();

/** Whether `el` is in the sheet `surface` itself, and not in one that stands inside it. */
function isInSheet(el: Element | null, surface: HTMLElement): boolean {
  let at = el;
  while (at !== null && !sheets.has(at)) at = at.parentElement;
  return at === surface;
}

/**
 * Keeps an open sheet clear of the on-screen keyboard. A phone's keyboard
 * shrinks only the visual viewport, so a sheet on the layout viewport's
 * bottom edge would sit behind it. This writes, on the Radix wrapper around
 * `surface`, how far the keyboard reaches up (`--orz-menu-sheet-bottom`, where
 * css/menu-sheet.base.css puts the wrapper's bottom edge) and how tall the visible part of
 * the page is (`--orz-menu-sheet-room`, which caps the sheet's height). A
 * submenu's sheet asks for itself: it may be portaled out of the menu's, and is
 * a sheet of its own to all that is said below (UI-770). Both are the sheet's
 * own window's: a sheet in a frame rises from the frame's bottom edge, and is
 * no taller than the frame (UI-466).
 *
 * Over a keyboard it is marked `data-over-keyboard`: an iPhone's page shows for some hundred pixels
 * between what it calls visible and the keys, and the sheet's ground runs on down there.
 *
 * Where that is little, the sheet is marked `data-short`: it takes nearly all of it and scrolls
 * whole, its filter alone staying at the top, and as a reader comes to type it is scrolled to its
 * rows (UI-734). One whose keyboard was up before they came is scrolled where they would see none
 * (UI-768).
 */
export function useMenuSheetRoom(
  surface: HTMLElement | null,
  active: boolean,
): void {
  useLayoutEffect(() => {
    const wrapper = surface?.parentElement;
    if (!active || !surface || !wrapper) return;
    const view = windowOf(wrapper);
    sheets.add(surface);
    let last = Number.NaN;
    let isTapped = false;
    const publish = () => {
      const { layout, shown } = viewportStrips(view);
      const room = shown.foot - shown.top;
      wrapper.style.setProperty(
        "--orz-menu-sheet-bottom",
        `${layout.foot - shown.foot}px`,
      );
      wrapper.style.setProperty("--orz-menu-sheet-room", `${room}px`);
      const isShort = room < SHORT;
      if (isShort) wrapper.style.setProperty("--orz-menu-sheet-strip", "8px");
      else wrapper.style.removeProperty("--orz-menu-sheet-strip");
      surface.toggleAttribute("data-short", isShort);
      surface.toggleAttribute(
        "data-over-keyboard",
        layout.foot - layout.top - room > 1,
      );
      if (isShort && (room !== last || (isTapped && !hasRowInSight(surface))))
        showRows(surface);
      isTapped = false;
      last = room;
    };
    // `followViewport` reads again in the next frame there, once the tap is through: what moved under the
    // finger before it lifted would take the rest of the tap.
    const tap = ({ target }: Event) => {
      isTapped = bringsKeyboard(target) && isInSheet(target, surface);
    };
    if (isTouchWebKit()) surface.addEventListener("focusin", tap);
    const stop = followViewport(view, publish);
    publish();
    // Safari would scroll the page behind for the filter, which rises with the sheet (UI-734).
    const letFocusGo = holdFocusInPlace(view.document, surface);
    return () => {
      sheets.delete(surface);
      stop();
      surface.removeEventListener("focusin", tap);
      letFocusGo();
      wrapper.style.removeProperty("--orz-menu-sheet-bottom");
      wrapper.style.removeProperty("--orz-menu-sheet-room");
      wrapper.style.removeProperty("--orz-menu-sheet-strip");
      surface.removeAttribute("data-short");
      surface.removeAttribute("data-over-keyboard");
    };
  }, [surface, active]);
}

/** What `surface` shows of its filter and its rows: a `FilterMenu`'s submenu takes the menu's place in it. */
function partsOf(surface: HTMLElement) {
  const shown = (part: string) =>
    [...surface.querySelectorAll<HTMLElement>(part)].find(
      (el) => el.getClientRects().length > 0,
    );
  return {
    rows: shown(ROWS),
    filter: shown(sel("orz-dropdown-menu-filter-box")),
  };
}

/** Whether one row at least is whole between the filter and the foot of `surface`. */
function hasRowInSight(surface: HTMLElement): boolean {
  const { rows, filter } = partsOf(surface);
  if (!rows || !filter) return false;
  const top = filter.getBoundingClientRect().bottom - 1;
  const foot = surface.getBoundingClientRect().bottom + 1;
  return [...rows.querySelectorAll(ROW)].some((row) => {
    const box = row.getBoundingClientRect();
    return box.height > 0 && box.top >= top && box.bottom <= foot;
  });
}

/** Scrolls `surface` to its rows, right under the filter, while the reader types there. */
function showRows(surface: HTMLElement) {
  const { activeElement } = surface.ownerDocument;
  if (!isInSheet(activeElement, surface) || !bringsKeyboard(activeElement))
    return;
  const { rows, filter } = partsOf(surface);
  if (!rows || !filter) return;
  // As far down as the filter reaches while it is held there, and as much under it as over it.
  const { height } = filter.getBoundingClientRect();
  const top = Number.parseFloat(getComputedStyle(filter).top) || 0;
  surface.scrollTop +=
    rows.getBoundingClientRect().top -
    surface.getBoundingClientRect().top -
    (height + top);
}
