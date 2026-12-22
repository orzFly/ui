import { cn } from "@orz/ui/lib/utils";
import type { CSSProperties } from "react";
import { errorSummary } from "./render.ts";

/**
 * A diagram in a document's column: it shrinks with the column down to 75% of its natural
 * `width`, then scrolls sideways (`.mermaid-diagram` in styles.css).
 */
export function ColumnDiagram({
  svg,
  width,
  className,
}: {
  svg: string;
  width: number;
  className?: string;
}) {
  return (
    <div
      data-slot="mermaid-diagram"
      className={cn("mermaid-diagram overflow-x-auto", className)}
      style={{ "--diagram-width": `${width}px` } as CSSProperties}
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
  className,
}: {
  svg: string;
  className?: string;
}) {
  return (
    <span
      data-slot="mermaid-drawing"
      className={cn("mermaid-drawing block", className)}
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
export function ErrorLine({
  error,
  className,
}: {
  error: string;
  className?: string;
}) {
  return (
    <p
      data-slot="mermaid-error"
      className={cn(
        "break-words border-b px-3 py-1 text-destructive text-ui-sm",
        className,
      )}
      title={error}
    >
      {errorSummary(error)}
    </p>
  );
}
