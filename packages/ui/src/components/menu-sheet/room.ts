import { useLayoutEffect } from "react";
import { visualViewportInsets } from "../../hooks/viewport-chrome.ts";

/**
 * Keeps an open sheet clear of the on-screen keyboard. A phone's keyboard
 * shrinks only the visual viewport, so a sheet on the layout viewport's
 * bottom edge would sit behind it. This writes, on the Radix wrapper around
 * `surface`, how far the keyboard reaches up (`--menu-sheet-bottom`, where
 * styles.css puts the wrapper's bottom edge) and how tall the visible part of
 * the page is (`--menu-sheet-room`, which caps the sheet's height). A
 * submenu's sheet, inside the menu's, inherits both.
 */
export function useMenuSheetRoom(
  surface: HTMLElement | null,
  active: boolean,
): void {
  useLayoutEffect(() => {
    const wrapper = surface?.parentElement;
    if (!active || !wrapper) return;
    const publish = () => {
      const { top, bottom } = visualViewportInsets();
      wrapper.style.setProperty("--menu-sheet-bottom", `${bottom}px`);
      wrapper.style.setProperty(
        "--menu-sheet-room",
        `${window.innerHeight - top - bottom}px`,
      );
    };
    publish();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", publish);
    vv?.addEventListener("scroll", publish);
    return () => {
      vv?.removeEventListener("resize", publish);
      vv?.removeEventListener("scroll", publish);
      wrapper.style.removeProperty("--menu-sheet-bottom");
      wrapper.style.removeProperty("--menu-sheet-room");
    };
  }, [surface, active]);
}
