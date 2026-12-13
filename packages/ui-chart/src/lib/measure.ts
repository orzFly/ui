let context: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();

/**
 * The width in px of `text` in the font `element` computes, measured on a canvas. Where there
 * is none to measure on, as in a test's DOM, each character is taken as 0.6em.
 */
export function measureText(element: Element, text: string): number {
  const style = getComputedStyle(element);
  // From its parts: the shorthand computes to "" once a variant such as tabular-nums is set.
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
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
      width = text.length * 0.6 * (Number.parseFloat(style.fontSize) || 12);
    }
    // A page that stays open writes new dates for days; start over rather than keep them all.
    if (widths.size >= 2000) widths.clear();
    widths.set(key, width);
  }
  return width;
}
