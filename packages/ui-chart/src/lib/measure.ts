let context: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();

/**
 * Measures text in the font `element` computes, on a canvas: a label's width before it is
 * drawn. Where there is no canvas to measure on, as in a test's DOM, a character is 0.6em.
 */
export function textMeasurer(element: Element): (text: string) => number {
  const style = getComputedStyle(element);
  // From its parts: the shorthand computes to "" once a variant such as tabular-nums is set.
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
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
      // A page left open writes new dates for days; start over rather than keep them all.
      if (widths.size >= 2000) widths.clear();
      widths.set(key, width);
    }
    return width;
  };
}
