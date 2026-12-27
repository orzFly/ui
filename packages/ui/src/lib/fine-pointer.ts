import { POINTER_FINE } from "../hooks/use-media-query.ts";

/**
 * A `[data-pointer]` ancestor first, as `touch:` reads it, so a preview that
 * forces touch sizing opens the menu as a phone does; then the primary pointer.
 */
export function finePointer(el: Element | null): boolean {
  const forced = el?.closest("[data-pointer]")?.getAttribute("data-pointer");
  if (forced === "coarse" || forced === "fine") return forced === "fine";
  return typeof matchMedia !== "function" || matchMedia(POINTER_FINE).matches;
}
