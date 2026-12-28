import { windowOf } from "./other-window.ts";

/** Whether `el` is laid out from right to left: the direction it stands in, not the page's. */
export function isRtl(el: Element | null | undefined): boolean {
  return el != null && windowOf(el).getComputedStyle(el).direction === "rtl";
}

/**
 * Which way ← or → points along a line laid out as `el` is: `"on"` to what comes next, `"back"`
 * to what came before; undefined for any other key. Where the line starts at the right, ← goes on.
 */
export function arrowAlong(
  key: string,
  el: Element | null | undefined,
): "on" | "back" | undefined {
  if (key !== "ArrowLeft" && key !== "ArrowRight") return undefined;
  return (key === "ArrowRight") === isRtl(el) ? "back" : "on";
}
