import {
  createContext,
  type RefObject,
  useContext,
  useInsertionEffect,
  useRef,
} from "react";
import { usePortalContainer } from "../../lib/portal-container.ts";

/**
 * The skin on the page, null for the default look, given by a menu whose rows change it
 * (`ThemeMenu`): its surface holds still through that. Undefined, as for any other menu, it holds
 * nothing.
 */
export const PageSkinContext = createContext<string | null | undefined>(
  undefined,
);

export interface HeldSkin {
  /** Where the surface and what opens from it portal: where they would by themselves, when nothing is held. */
  container: HTMLElement | null;
  /** The page has changed its look since the menu opened, and moved the trigger with it. */
  moved: boolean;
}

/**
 * Keeps a menu in the look it opened in while the page round it changes its own, or the row under
 * the pointer would be another by the time it is pressed. A part is drawn as its nearest root's
 * `data-skin` says, so an element of its own with the one nearest the trigger as it opened holds
 * its shape; its colours are inherited, and follow the page.
 *
 * The element is there while `mounted`, the surface's closing included, and new at the end of
 * its place at each opening, where a portal would put the surface itself.
 */
export function useHeldSkin(
  open: boolean,
  mounted: boolean,
  trigger: RefObject<Element | null>,
): HeldSkin {
  const page = useContext(PageSkinContext);
  const place = usePortalContainer();
  // Decided as `open` turns true, in the render that draws the surface, as `useSheetForm` decides
  // its form.
  const held = useRef<{
    open: boolean;
    page: string | null | undefined;
    skin: string;
    container: HTMLElement | undefined;
  }>({ open: false, page: undefined, skin: "", container: undefined });
  const now = held.current;
  if (open !== now.open) {
    now.open = open;
    if (open) {
      now.page = page;
      now.skin =
        trigger.current?.closest("[data-skin]")?.getAttribute("data-skin") ??
        "";
      if (page === undefined) now.container = undefined;
      else if (now.container === undefined) {
        now.container = document.createElement("div");
        now.container.style.display = "contents";
      }
    }
  }
  const { skin, container } = now;
  const there = open || mounted;
  // Before any layout effect, the surface's own among them: it is placed and focused there, which
  // takes an element that is in the document and drawn.
  useInsertionEffect(() => {
    if (!there || container === undefined) return;
    container.setAttribute("data-skin", skin);
    (place ?? document.body).append(container);
    return () => container.remove();
  }, [there, container, skin, place]);
  return {
    container: container ?? place ?? null,
    moved: container !== undefined && page !== now.page,
  };
}
