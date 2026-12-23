import { useLayoutEffect } from "react";
import { visualViewportInsets } from "../../hooks/viewport-chrome.ts";
import { windowOf } from "../../lib/other-window.ts";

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
 */
export function useMenuSheetRoom(
  surface: HTMLElement | null,
  active: boolean,
): void {
  useLayoutEffect(() => {
    const wrapper = surface?.parentElement;
    if (!active || !wrapper) return;
    const view = windowOf(wrapper);
    const publish = () => {
      const { top, bottom } = visualViewportInsets(view);
      wrapper.style.setProperty("--orz-menu-sheet-bottom", `${bottom}px`);
      wrapper.style.setProperty(
        "--orz-menu-sheet-room",
        `${view.innerHeight - top - bottom}px`,
      );
    };
    publish();
    const vv = view.visualViewport;
    vv?.addEventListener("resize", publish);
    vv?.addEventListener("scroll", publish);
    return () => {
      vv?.removeEventListener("resize", publish);
      vv?.removeEventListener("scroll", publish);
      wrapper.style.removeProperty("--orz-menu-sheet-bottom");
      wrapper.style.removeProperty("--orz-menu-sheet-room");
    };
  }, [surface, active]);
}
