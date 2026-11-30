import { cn } from "@orz/ui/lib/utils";
import {
  ContentTitleBarControls,
  ContentTitleBarCopy,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { ContentSourceToggle, ZoomCanvas } from "@orz/ui-content/attachment";
import { type ReactNode, useRef, useState } from "react";
import { DiagramDrawing, ErrorLine } from "./diagram-parts.tsx";
import { useDiagram } from "./use-diagram.ts";

/**
 * One diagram in the attachment viewer, zoomed and panned as an image is and redrawn as vectors
 * at every zoom, with − 100%▾ +, Source and Copy in the title bar it is lent. Source swaps the
 * drawing for `sourceView`, flush with the pane, and the zoom goes with the drawing. Until it is
 * drawn the canvas is empty; a source that does not parse shows `sourceView` and the parser's
 * complaint instead, with no Source.
 */
export function MermaidCanvas({
  source,
  toolbar,
  sourceView,
  className,
}: {
  source: string;
  /** The title-bar slot the viewer lends. */
  toolbar: ContentTitleBarSlot;
  /** The source as written: a code view lent the same title bar, which draws it flush. */
  sourceView: ReactNode;
  className?: string;
}) {
  const probe = useRef<HTMLDivElement>(null);
  const result = useDiagram(probe, source);
  const [showSource, setShowSource] = useState(false);
  // The zoom is lent here and drawn ahead of Source in one place on the bar.
  // Lent to the bar itself, it would come back after Source each time the
  // drawing does, and move Source from under the pointer.
  const zoom = useContentTitleBarSlot();
  const drawn = result?.ok === true;
  const flush = result !== null && (!result.ok || showSource);
  return (
    // `contents`, so the canvas still fills the viewer's pane; the palette
    // is read off it all the same, custom properties being inherited.
    <div
      ref={probe}
      data-content-flush={flush ? "" : undefined}
      className="contents"
    >
      <ContentTitleBarControls slot={toolbar}>
        <ContentTitleBarOutlet slot={zoom} />
        {drawn && (
          <ContentSourceToggle
            on={showSource}
            onToggle={() => setShowSource((shown) => !shown)}
          />
        )}
      </ContentTitleBarControls>
      <ContentTitleBarCopy slot={toolbar} text={source} />
      {result?.ok === false ? (
        // As tall as the pane at most, the complaint always in sight under
        // the source, which scrolls in what it leaves: the code view's own
        // cap lifted, so there is one scroller.
        <div
          className={cn(
            "flex max-h-(--attachment-pane-height) flex-col",
            className,
          )}
        >
          <div className="min-h-0 overflow-auto [--attachment-pane-height:none]">
            {sourceView}
          </div>
          <ErrorLine error={result.error} className="shrink-0" />
        </div>
      ) : flush ? (
        <div className={className}>{sourceView}</div>
      ) : (
        <ZoomCanvas
          size={
            result === null
              ? null
              : { width: result.width, height: result.height }
          }
          toolbar={zoom}
          className={className}
          data-testid="diagram-canvas"
        >
          {result !== null && (
            <DiagramDrawing svg={result.svg} className="size-full" />
          )}
        </ZoomCanvas>
      )}
    </div>
  );
}
