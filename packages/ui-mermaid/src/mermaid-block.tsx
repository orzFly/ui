import "#base/mermaid.css";
import "#look/mermaid.css";
import { slotOf } from "@orz/ui/names";
import { FenceFrame } from "@orz/ui-code";
import { type ContentSource, useContentView } from "@orz/ui-content";
import {
  ContentSourceToggle,
  useAttachmentViewer,
  useViewerImage,
} from "@orz/ui-content/attachment";
import { WorkflowIcon } from "lucide-react";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { COLUMN, ColumnDiagram, ErrorLine } from "./diagram-parts.tsx";
import { diagramType } from "./lib/diagram-type.ts";
import { partClass } from "./names.ts";
import { ColumnWidth, useDiagram } from "./use-diagram.ts";

const SOURCE = partClass("mermaid-source");

/**
 * Mermaid source drawn as its diagram (T-523), in a code block's frame (`FenceFrame`) headed by
 * its name, or by its tag where it has none, with Copy. `sourceView` shows until the first render
 * lands, the renderer being a lazy chunk; once drawn, Source switches to it and back. A diagram
 * that does not parse keeps its source on screen with the parser's complaint above it, and has
 * no drawing to switch from. Within an `AttachmentViewerProvider` the header also opens the
 * diagram in the viewer, where `mermaidContent` zooms it, showing the drawing or the source as the
 * block does.
 *
 * The colours are the theme tokens where the block sits, so a new theme repaints it at once; it is
 * drawn again when its fonts change. A diagram the column would have to shrink below 75% is laid
 * out again within the column's width, a wide left-to-right flowchart turned top to bottom.
 */
export function MermaidBlock({
  source,
  sourceView,
  title,
  collapsible = false,
  className,
}: {
  source: string;
  /**
   * Shown in place of the diagram, inside the frame. Default: a plain `<pre><code>`. A code view
   * there reads `useInFenceFrame` and leaves the frame and Copy to this block.
   */
  sourceView?: ReactNode;
  /** A filename for the source: the header's name, and what Download saves it as. */
  title?: string;
  /** Cuts the source shown at the shared cap, behind Show all; never the drawn diagram. */
  collapsible?: boolean;
  /** On the frame. */
  className?: string;
}) {
  const probe = useRef<HTMLDivElement>(null);
  const [column, setColumn] = useState<number | undefined>(undefined);
  const result = useDiagram(probe, source, { column });
  const viewer = useAttachmentViewer();
  // Already in the viewer, the block is what it would open.
  const inViewer = useViewerImage() !== null;
  const diagram = result?.ok === true ? result : null;
  // No surface lends this block a bar, so the view is only held here; the
  // object is never lent one.
  const own = useMemo<ContentSource>(
    () => ({ kind: "inline", text: source, lang: "mermaid" }),
    [source],
  );
  const { view, setView, switchable } = useContentView(own, {
    initial: "rendered",
    rendered: diagram !== null,
  });
  const showSource = view === "source";
  const drawn = diagram !== null && !showSource;
  const sourceShown = sourceView ?? (
    <pre data-slot={slotOf("mermaid-source")} className={SOURCE}>
      <code>{source}</code>
    </pre>
  );
  return (
    <FenceFrame
      text={source}
      lang="mermaid"
      title={title}
      // Headed from the first frame, whatever the render answers, so
      // nothing moves when it lands.
      icon={<WorkflowIcon />}
      collapsible={collapsible && !drawn}
      onOpen={
        viewer === null || inViewer
          ? undefined
          : () =>
              viewer.open(
                [
                  {
                    kind: "inline",
                    text: source,
                    lang: "mermaid",
                    type: diagramType(source),
                    title,
                  },
                ],
                0,
                { view },
              )
      }
      actions={
        switchable ? (
          <ContentSourceToggle
            on={showSource}
            onToggle={() => setView(showSource ? "rendered" : "source")}
          />
        ) : undefined
      }
      className={className}
    >
      {/* The fonts are read in here, and the column is this element's width. */}
      <div ref={probe} data-slot={slotOf("mermaid-column")} className={COLUMN}>
        {result?.ok === false && <ErrorLine error={result.error} />}
        {drawn ? (
          <ColumnDiagram
            svg={diagram.svg}
            width={diagram.width}
            natural={diagram.natural}
            padded
          />
        ) : (
          sourceShown
        )}
      </div>
      {/* Less the room `padded` gives the diagram, 1rem a side. */}
      <ColumnWidth of={probe} inset={32} onWidth={setColumn} />
    </FenceFrame>
  );
}
