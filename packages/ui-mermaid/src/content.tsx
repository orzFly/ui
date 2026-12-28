import { Button } from "@orz/ui/components/button";
import { slotOf } from "@orz/ui/names";
import { FENCE_COLLAPSE_LINES } from "@orz/ui-code";
import {
  ContentFallback,
  ContentLoading,
  type ContentProps,
  type ContentRenderer,
  type ContentSource,
  ContentTitleBar,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  type ContentTitleBarSlot,
  useContentTitleBar,
  useContentView,
  useSourceText,
} from "@orz/ui-content";
import {
  ContentSourceToggle,
  useViewerImage,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import {
  type ComponentType,
  type ReactNode,
  useMemo,
  useRef,
  useState,
} from "react";
import { COLUMN, ColumnDiagram, ErrorLine } from "./diagram-parts.tsx";
import { MermaidBlock } from "./mermaid-block.tsx";
import { MermaidCanvas } from "./mermaid-canvas.tsx";
import { ColumnWidth, useDiagram } from "./use-diagram.ts";

type MermaidProps = ContentProps & { Next: ComponentType<ContentProps> };

type InlineSource = Extract<ContentSource, { kind: "inline" }>;

function isMermaid(source: ContentSource): boolean {
  if (source.kind === "inline") return source.lang?.toLowerCase() === "mermaid";
  return /\.(mmd|mermaid)$/i.test(source.name);
}

/** Whether a diagram's source, while it shows, is cut behind Show all, as a long fence is. */
function cutsSource(source: InlineSource): boolean {
  return (
    source.collapse !== false &&
    source.text.split("\n").length > FENCE_COLLAPSE_LINES
  );
}

/**
 * A diagram file in a card that lends its header: Source and Copy go up there, and the diagram is
 * drawn bare in the card's body, the card being its only frame. Its source view, a code view lent
 * the same header, fills the card edge to edge.
 */
function MermaidCardBody({
  lent,
  source,
  slot,
  sourceView,
  className,
}: {
  /** The source the card lent its header for, which its view is reported for. */
  lent: ContentSource;
  source: string;
  slot: ContentTitleBarSlot;
  sourceView: ReactNode;
  className?: string;
}) {
  const probe = useRef<HTMLDivElement>(null);
  const [column, setColumn] = useState<number | undefined>(undefined);
  const result = useDiagram(probe, source, { column });
  const diagram = result?.ok === true ? result : null;
  const { view, setView, switchable } = useContentView(lent, {
    initial: "rendered",
    rendered: diagram !== null,
  });
  const showSource = view === "source";
  const drawn = diagram !== null && !showSource;
  return (
    <>
      {/* The fonts are read in here, and the column is this element's width. */}
      <div
        ref={probe}
        data-slot={slotOf("mermaid-column")}
        data-content-flush={drawn ? undefined : ""}
        className={clsx(COLUMN, className)}
      >
        <ContentTitleBarControls slot={slot}>
          {switchable && (
            <ContentSourceToggle
              on={showSource}
              onToggle={() => setView(showSource ? "rendered" : "source")}
            />
          )}
        </ContentTitleBarControls>
        <ContentTitleBarCopy slot={slot} text={source} />
        {result?.ok === false && <ErrorLine error={result.error} />}
        {drawn ? (
          <ColumnDiagram
            svg={diagram.svg}
            width={diagram.width}
            natural={diagram.natural}
          />
        ) : (
          sourceView
        )}
      </div>
      <ColumnWidth of={probe} inset={0} onWidth={setColumn} />
    </>
  );
}

function MermaidFile({
  source,
  placement,
  className,
  Next,
}: MermaidProps & { source: Extract<ContentSource, { kind: "file" }> }) {
  const text = useSourceText(source);
  const viewer = useViewerImage();
  const titleBar = useContentTitleBar(source);
  // Handed on as inline text, not as the file: the code renderer below would
  // load the file a second time, while the diagram is still rendering. Inline
  // text is spelled as a fence's contents, without the file's final newline,
  // which a code view would draw as an empty last line. One object for as
  // long as the text holds, since a title bar is lent to a source by identity.
  const loaded = text.text;
  const inline = useMemo<InlineSource | undefined>(
    () =>
      loaded === undefined
        ? undefined
        : {
            kind: "inline",
            text: loaded.replace(/\r?\n$/, ""),
            lang: "mermaid",
          },
    [loaded],
  );
  if (text.status === "error") {
    return (
      <div className={className}>
        <ContentFallback source={source} placement={placement} />{" "}
        <span>{text.error.message}</span>{" "}
        <Button size="xs" variant="outline" onClick={text.retry}>
          Retry
        </Button>
      </div>
    );
  }
  if (inline === undefined) {
    return <ContentLoading className={className} />;
  }
  if (titleBar === undefined) {
    return (
      <MermaidBlock
        source={inline.text}
        title={source.name}
        collapsible={cutsSource(inline)}
        className={className}
        sourceView={<Next source={inline} placement={placement} />}
      />
    );
  }
  // The surface lending its bar frames the file, so the source view is lent
  // it too: drawn flush, its Copy the bar's one.
  const sourceView = (
    <ContentTitleBar source={inline} slot={titleBar}>
      <Next source={inline} placement={placement} />
    </ContentTitleBar>
  );
  if (placement === "viewer" && viewer !== null) {
    return (
      <MermaidCanvas
        lent={source}
        source={inline.text}
        toolbar={titleBar}
        sourceView={sourceView}
        className={className}
      />
    );
  }
  return (
    <MermaidCardBody
      lent={source}
      source={inline.text}
      slot={titleBar}
      sourceView={sourceView}
      className={className}
    />
  );
}

function Mermaid(props: MermaidProps) {
  const { source, placement, className, Next } = props;
  const viewer = useViewerImage();
  const titleBar = useContentTitleBar(source);
  if (source.kind === "file") return <MermaidFile {...props} source={source} />;
  // What a block's "Open in the viewer" opens: the diagram alone, zoomed.
  if (placement === "viewer" && viewer !== null && titleBar !== undefined) {
    return (
      <MermaidCanvas
        lent={source}
        source={source.text}
        toolbar={titleBar}
        sourceView={<Next source={source} placement={placement} />}
        className={className}
      />
    );
  }
  return (
    <MermaidBlock
      source={source.text}
      title={source.title}
      collapsible={cutsSource(source)}
      className={className}
      sourceView={<Next source={source} placement={placement} />}
    />
  );
}

/**
 * The registry entry for mermaid: a source tagged `mermaid` (a fenced block) and a `.mmd` or
 * `.mermaid` file, in either placement. Register it before any renderer that takes every inline
 * source, such as a code renderer, which then draws the diagram's source view through `Next`.
 *
 * In the attachment viewer, a fence a block opened there and a diagram file alike are the diagram
 * alone in a `ZoomCanvas`, with the zoom, Source and Copy in the viewer's title bar. A file in an
 * embed card puts Source and Copy in the card's header and draws the diagram bare in its body.
 * Opened from a block or a card, the viewer shows what the block or the card showed, the diagram
 * or its source.
 */
export const mermaidContent: ContentRenderer = {
  name: "mermaid",
  accepts: isMermaid,
  display: "block",
  Component: Mermaid,
};
