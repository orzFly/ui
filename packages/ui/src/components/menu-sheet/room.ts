import { useLayoutEffect } from "react";
import { followViewport, viewportStrips } from "../../hooks/viewport-chrome.ts";
import { bringsKeyboard } from "../../lib/keyboard.ts";
import { isTouchWebKit } from "../../lib/layout-viewport.ts";
import { windowOf } from "../../lib/other-window.ts";
import { sel } from "../../names/index.ts";

/**
 * Under this, what stands still at the top of a sheet, its title, its filter and what a menu has
 * under that, leaves its rows no height: a phone on its side shows 120px or so over its keyboard.
 */
const SHORT = 320;

/** The rows under a sheet's filter. */
const ROWS = `${sel("orz-filter-menu-list")}, ${sel("orz-dropdown-menu-filter-list")}`;

/**
 * Keeps an open sheet clear of the on-screen keyboard. A phone's keyboard
 * shrinks only the visual viewport, so a sheet on the layout viewport's
 * bottom edge would sit behind it. This writes, on the Radix wrapper around
 * `surface`, how far the keyboard reaches up (`--orz-menu-sheet-bottom`, where
 * css/menu-sheet.base.css puts the wrapper's bottom edge) and how tall the visible part of
 * the page is (`--orz-menu-sheet-room`, which caps the sheet's height). A
 * submenu's sheet, inside the menu's, inherits both. Both are the sheet's own
 * window's: a sheet in a frame rises from the frame's bottom edge, and is no
 * taller than the frame (UI-466).
 *
 * Over a keyboard it is marked `data-over-keyboard`: an iPhone's page shows for some hundred pixels
 * between what it calls visible and the keys, and the sheet's ground runs on down there.
 *
 * Where that is little, the sheet is marked `data-short`: it takes nearly all of it and scrolls
 * whole, its filter alone staying at the top, and as a reader comes to type it is scrolled to its
 * rows (UI-734).
 */
export function useMenuSheetRoom(
  surface: HTMLElement | null,
  active: boolean,
): void {
  useLayoutEffect(() => {
    const wrapper = surface?.parentElement;
    if (!active || !surface || !wrapper) return;
    const view = windowOf(wrapper);
    let last = Number.NaN;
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
      if (isShort && room !== last) showRows(surface);
      last = room;
    };
    const stop = followViewport(view, publish);
    publish();
    surface.addEventListener("mousedown", focusInPlace);
    return () => {
      stop();
      surface.removeEventListener("mousedown", focusInPlace);
      wrapper.style.removeProperty("--orz-menu-sheet-bottom");
      wrapper.style.removeProperty("--orz-menu-sheet-room");
      wrapper.style.removeProperty("--orz-menu-sheet-strip");
      surface.removeAttribute("data-short");
      surface.removeAttribute("data-over-keyboard");
    };
  }, [surface, active]);
}

/** Scrolls `surface` to its rows, right under the filter, while the reader types there. */
function showRows(surface: HTMLElement) {
  const { activeElement } = surface.ownerDocument;
  if (!surface.contains(activeElement) || !bringsKeyboard(activeElement))
    return;
  const shown = (part: string) =>
    [...surface.querySelectorAll<HTMLElement>(part)].find(
      (el) => el.getClientRects().length > 0,
    );
  const rows = shown(ROWS);
  const filter = shown(sel("orz-dropdown-menu-filter-box"));
  if (!rows || !filter) return;
  // As far down as the filter reaches while it is held there, and as much under it as over it.
  const { height } = filter.getBoundingClientRect();
  const top = Number.parseFloat(getComputedStyle(filter).top) || 0;
  surface.scrollTop +=
    rows.getBoundingClientRect().top -
    surface.getBoundingClientRect().top -
    (height + top);
}

/**
 * Safari scrolls the page some hundred pixels to show the field a finger comes to, though it is in a
 * sheet that rises with the keyboard by itself, and leaves the page there once the sheet has closed.
 * Not for one given the focus without scrolling.
 */
function focusInPlace(event: MouseEvent) {
  const [field] = event.composedPath();
  if (event.defaultPrevented || !isTouchWebKit() || !bringsKeyboard(field))
    return;
  const el = field as HTMLElement;
  if (el.ownerDocument.activeElement === el) return;
  event.preventDefault();
  el.focus({ preventScroll: true });
}
