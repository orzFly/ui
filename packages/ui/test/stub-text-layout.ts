import { vi } from "vitest";

/** Where a text starts, how many of its letters a line takes, and whether its lines start at the right. */
export interface SetText {
  left: number;
  top: number;
  perLine?: number;
  fromRight?: boolean;
}

/** A letter, and a line of them. */
export const LETTER = 10;
export const LINE = 20;

/**
 * happy-dom sets no text, so each of `texts` is set here: letters 10px wide, in lines 20px tall that
 * break after `perLine` or at a line feed, which has a place and no width, as a browser gives it. A
 * range draws one box for each line it takes letters of, and an element fully in it none. What `boxes`
 * holds are elements' own, border boxes; any other element has none.
 */
export function stubTextLayout(
  texts: ReadonlyMap<Node, SetText>,
  boxes: (el: Element) => DOMRect | undefined,
) {
  const linesOf = (text: Text, from: number, to: number, set: SetText) => {
    const { left, top, perLine = Number.POSITIVE_INFINITY, fromRight } = set;
    const rects: DOMRect[] = [];
    let line = 0;
    let column = 0;
    let drawn: { from: number; to: number } | null = null;
    const end = () => {
      if (drawn !== null) {
        const width = (drawn.to - drawn.from) * LETTER;
        const start = drawn.from * LETTER;
        rects.push(
          DOMRect.fromRect({
            x: fromRight ? left - start - width : left + start,
            y: top + line * LINE,
            width,
            height: LINE,
          }),
        );
      }
      drawn = null;
    };
    for (let i = 0; i < text.length; i++) {
      const feeds = text.data.charAt(i) === "\n";
      if (!feeds && column === perLine) {
        end();
        line += 1;
        column = 0;
      }
      if (i >= from && i < to) {
        drawn ??= { from: column, to: column };
        if (!feeds) drawn.to = column + 1;
      }
      if (feeds) {
        end();
        line += 1;
        column = 0;
      } else column += 1;
    }
    end();
    return rects;
  };
  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
    this: Range,
  ) {
    const rects: DOMRect[] = [];
    if (!this.collapsed)
      for (const [node, set] of texts) {
        const text = node as Text;
        if (text.getRootNode() !== this.startContainer.getRootNode()) continue;
        if (!this.intersectsNode(text)) continue;
        const from = this.startContainer === text ? this.startOffset : 0;
        const to = this.endContainer === text ? this.endOffset : text.length;
        rects.push(...linesOf(text, from, to, set));
      }
    return rects as unknown as DOMRectList;
  });
  vi.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Range) {
      const rects = [...this.getClientRects()];
      if (rects.length === 0) return new DOMRect();
      const left = Math.min(...rects.map((rect) => rect.left));
      const top = Math.min(...rects.map((rect) => rect.top));
      return DOMRect.fromRect({
        x: left,
        y: top,
        width: Math.max(...rects.map((rect) => rect.right)) - left,
        height: Math.max(...rects.map((rect) => rect.bottom)) - top,
      });
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return boxes(this) ?? new DOMRect();
    },
  );
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (
    this: Element,
  ) {
    const box = boxes(this);
    return (box === undefined ? [] : [box]) as unknown as DOMRectList;
  });
}
