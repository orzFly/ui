import "#base/mermaid.css";
import "#look/mermaid.css";
import { slotOf } from "@orz/ui/names";
import {
  type ContentSource,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  useContentTitleBarSlot,
  useContentView,
} from "@orz/ui-content";
import { ContentSourceToggle, ZoomCanvas } from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import { type ReactNode, useRef } from "react";
import { DiagramDrawing, ErrorLine } from "./diagram-parts.tsx";
import { partClass } from "./names.ts";
import { useDiagram } from "./use-diagram.ts";

const CANVAS = partClass("mermaid-canvas");
const FAILED = partClass("mermaid-failed");
const FAILED_SOURCE = partClass("mermaid-failed-source");

/**
 * One diagram in the attachment viewer, zoomed and panned as an image is and redrawn as vectors
 * at every zoom, with − 100%▾ +, Source and Copy in the title bar it is lent. Source swaps the
 * drawing for `sourceView`, flush with the pane, and the zoom goes with the drawing. Until it is
 * drawn the canvas is empty; a source that does not parse shows `sourceView` under the parser's
 * complaint instead, with no Source.
 */
export function MermaidCanvas({
  lent,
  source,
  toolbar,
  sourceView,
  className,
}: {
  /** The source the viewer lent its title bar for, which the view starts in and is reported for. */
  lent: ContentSource;
  source: string;
  /** The title-bar slot the viewer lends. */
  toolbar: ContentTitleBarSlot;
  /** The source as written: a code view lent the same title bar, which draws it flush. */
  sourceView: ReactNode;
  className?: string;
}) {
  const probe = useRef<HTMLDivElement>(null);
  // No column: drawn as written, the zoom fitting it to the pane.
  const result = useDiagram(probe, source);
  const drawn = result?.ok === true;
  const { view, setView, switchable } = useContentView(lent, {
    initial: "rendered",
    rendered: drawn,
  });
  const showSource = view === "source";
  // The zoom is lent here and drawn ahead of Source in one place on the bar.
  // Lent to the bar itself, it would come back after Source each time the
  // drawing does, and move Source from under the pointer.
  const zoom = useContentTitleBarSlot();
  // Until the first render lands the canvas waits, empty.
  const flush = result !== null && showSource;
  return (
    // `contents`, so the canvas still fills the viewer's pane; the fonts are
    // read off it all the same, being inherited.
    <div
      ref={probe}
      data-slot={slotOf("mermaid-canvas")}
      data-content-flush={flush ? "" : undefined}
      className={CANVAS}
    >
      <ContentTitleBarControls slot={toolbar}>
        <ContentTitleBarOutlet slot={zoom} />
        {switchable && (
          <ContentSourceToggle
            on={showSource}
            onToggle={() => setView(showSource ? "rendered" : "source")}
          />
        )}
      </ContentTitleBarControls>
      <ContentTitleBarCopy slot={toolbar} text={source} />
      {result?.ok === false ? (
        // As tall as the pane at most, the complaint always in sight above
        // the source, which scrolls in what it leaves: the code view's own
        // cap lifted, so there is one scroller.
        <div
          data-slot={slotOf("mermaid-failed")}
          className={clsx(FAILED, className)}
        >
          <ErrorLine error={result.error} />
          <div
            data-slot={slotOf("mermaid-failed-source")}
            className={FAILED_SOURCE}
          >
            {sourceView}
          </div>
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
          {result !== null && <DiagramDrawing svg={result.svg} fill />}
        </ZoomCanvas>
      )}
    </div>
  );
}
