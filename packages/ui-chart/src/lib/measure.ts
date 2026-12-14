import * as React from "react";

let context: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();

// A web font that lands after a label was measured would leave the width of the fallback: a
// width measured while fonts load is not kept, the widths go when any font finishes loading,
// and the charts measure again.
let fontsLoaded = 0;
let measuredEarly = false;
const onFonts = new Set<() => void>();
function fontsDone() {
  measuredEarly = false;
  fontsLoaded += 1;
  widths.clear();
  for (const callback of onFonts) callback();
}
function subscribeFonts(callback: () => void) {
  const fonts = typeof document === "undefined" ? undefined : document.fonts;
  if (!fonts) return () => {};
  if (onFonts.size === 0) fonts.addEventListener("loadingdone", fontsDone);
  onFonts.add(callback);
  // Fonts that landed between a measure and this subscription fire no event here.
  void fonts.ready.then(() => {
    if (measuredEarly) fontsDone();
  });
  return () => {
    onFonts.delete(callback);
    if (onFonts.size === 0) fonts.removeEventListener("loadingdone", fontsDone);
  };
}

/** A count that rises as fonts finish loading, so what was measured is measured again. */
export function useFontsLoaded(): number {
  return React.useSyncExternalStore(
    subscribeFonts,
    () => fontsLoaded,
    () => 0,
  );
}

/**
 * Measures text in the font `element` computes, on a canvas: a label's width before it is
 * drawn, in another `weight` if given. Where there is no canvas to measure on, as in a test's
 * DOM, a character is 0.6em.
 */
export function textMeasurer(
  element: Element,
  weight?: number,
): (text: string) => number {
  const style = getComputedStyle(element);
  // From its parts: the shorthand computes to "" once a variant such as tabular-nums is set.
  const font = `${style.fontStyle} ${weight ?? style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const size = Number.parseFloat(style.fontSize) || 12;
  return (text) => {
    const key = `${font}|${text}`;
    let width = widths.get(key);
    if (width === undefined) {
      if (context === undefined) {
        context = document.createElement("canvas").getContext("2d");
      }
      if (context) {
        context.font = font;
        width = context.measureText(text).width;
      } else {
        width = text.length * 0.6 * size;
      }
      if (document.fonts?.status === "loading") {
        measuredEarly = true;
        return width;
      }
      // A page left open writes new dates for days; start over rather than keep them all.
      if (widths.size >= 2000) widths.clear();
      widths.set(key, width);
    }
    return width;
  };
}

/** `text` cut to fit `room` px with an ellipsis, or whole where it fits. */
export function fitText(
  text: string,
  room: number,
  measure: (text: string) => number,
): string {
  if (measure(text) <= room) return text;
  const chars = Array.from(text);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(`${chars.slice(0, middle).join("").trimEnd()}…`) <= room) {
      low = middle;
    } else high = middle - 1;
  }
  return `${chars.slice(0, low).join("").trimEnd()}…`;
}
