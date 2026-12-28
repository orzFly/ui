import "#base/mermaid.css";
import "#look/mermaid.css";
import { slotOf } from "@orz/ui/names";
import type { CSSProperties } from "react";
import { partClass } from "./names.ts";
import { errorSummary } from "./render.ts";

/** The box a `ColumnDiagram` stands in, or the source in its place; `ColumnWidth` measures it. */
export const COLUMN = partClass("mermaid-column");
const DIAGRAM = partClass("mermaid-diagram");
const DRAWING = partClass("mermaid-drawing");
const ERROR = partClass("mermaid-error");

/**
 * A diagram in a document's column: it shrinks with the column down to 75% of its natural
 * `width`, then scrolls sideways.
 */
export function ColumnDiagram({
  svg,
  width,
  natural = width,
  padded = false,
}: {
  svg: string;
  width: number;
  /**
   * Its width as written, where that is another: what it asks for in a row or a table's cell, which
   * are as wide as what they hold. Asked for less, it would be laid out to that, and ask for less again.
   */
  natural?: number;
  /** Room round it, which `ColumnWidth` takes off the column it is laid out to. */
  padded?: boolean;
}) {
  return (
    <div
      data-slot={slotOf("mermaid-diagram")}
      data-padded={padded ? "" : undefined}
      className={DIAGRAM}
      style={
        {
          "--orz-diagram-width": `${width}px`,
          "--orz-diagram-natural-width": `${natural}px`,
        } as CSSProperties
      }
      // pele's own output: it escapes every label, filters links and styles,
      // and writes no script, handler or HTML tag.
      // biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by pele, see above
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/**
 * A rendered diagram's SVG at the width of its box, its height following:
 * in a comparison's side, the box the comparison sizes; in the viewer, the
 * box at the diagram's natural size that the zoom transforms. A span, so it
 * may sit in the button a comparison opens the viewer with.
 */
export function DiagramDrawing({
  svg,
  fill = false,
}: {
  svg: string;
  /** Fills its box both ways, where the box has a height of its own. */
  fill?: boolean;
}) {
  return (
    <span
      data-slot={slotOf("mermaid-drawing")}
      data-fill={fill ? "" : undefined}
      className={DRAWING}
      // pele's own output: it escapes every label, filters links and styles,
      // and writes no script, handler or HTML tag. The colours a comparison
      // adds are styles and rects set here.
      // biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by pele, see above
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/**
 * The parser's complaint, cut to where it failed and what it got there, above the source. It
 * wraps rather than truncates: what it got comes last, after a long list of what was expected.
 */
export function ErrorLine({ error }: { error: string }) {
  return (
    <p
      dir="auto"
      data-slot={slotOf("mermaid-error")}
      className={ERROR}
      title={error}
    >
      {errorSummary(error)}
    </p>
  );
}
