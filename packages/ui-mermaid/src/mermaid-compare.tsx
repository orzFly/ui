import "#base/mermaid.css";
import "#look/mermaid.css";
import { slotOf } from "@orz/ui/names";
import { CodeBlock, CodeDiffBlock } from "@orz/ui-code";
import {
  type ComparePair,
  ContentSourceToggle,
  type InlineSource,
  useViewerCompare,
} from "@orz/ui-content/attachment";
import {
  type CompareSide,
  DEFAULT_COMPARE_LABELS,
  MediaCompare,
} from "@orz/ui-content/compare";
import { sel as contentSel } from "@orz/ui-content/names";
import { WorkflowIcon } from "lucide-react";
import {
  type RefObject,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DiagramDrawing, ErrorLine } from "./diagram-parts.tsx";
import { diagramType } from "./lib/diagram-type.ts";
import { type DiagramPair, fitPair } from "./lib/fit-pair.ts";
import { colourChanges } from "./lib/mermaid-change.ts";
import { useMermaidImages } from "./mermaid-images.tsx";
import { partClass } from "./names.ts";
import type { DiagramResult } from "./render.ts";
import { fitWidth, readFonts, useDiagram } from "./use-diagram.ts";

const SIDE_FAILED = partClass("mermaid-side-failed");

/**
 * Two versions of a mermaid diagram drawn side by side, what changed
 * coloured red on the older and green on the newer: a sequence diagram's
 * participants, messages and conditions, a flowchart's nodes and edges, and
 * for any other type the labels with no partner on the other side. Past half
 * the diagram changed, both draw plain.
 *
 * Both are drawn at one scale, the wider filling its side. Where that would shrink it below 75%,
 * both are laid out again within the side's width instead, alike: a pair of left-to-right
 * flowcharts turns top to bottom together. A side shown alone has the whole column, and the two
 * are laid out to that. The viewer shows them as written.
 *
 * Until both renders are back, and when neither parses, it is the source
 * diff; Source switches to it and back. A side that does not parse shows its
 * error and its source. Within an `AttachmentViewerProvider` either picture,
 * or ⤢ in the header, opens both in the viewer at one zoom, paging through the
 * provider's other comparisons, with each side's source to copy.
 */
export function MermaidCompare({
  before,
  after,
  labels = DEFAULT_COMPARE_LABELS,
  title,
  className,
}: {
  /** The older version's source. */
  before: string;
  /** The newer version's source. */
  after: string;
  /** The sides' tags. Default: Before and After. */
  labels?: { before: string; after: string };
  /** A filename for the source, named at the head and in the viewer. */
  title?: string;
  className?: string;
}) {
  const probe = useRef<HTMLDivElement>(null);
  // Drawn as written, each for itself: the viewer shows these, and the page
  // lays the two out again together where they do not fit a side.
  const old = useDiagram(probe, before);
  const next = useDiagram(probe, after);
  const [showSource, setShowSource] = useState(false);
  // Held here only so the side's width is read again when it changes: the
  // comparison need not change size going alone, and its cell does.
  const [solo, setSolo] = useState<"before" | "after" | null>(null);
  const pending = old === null || next === null;
  const neither = old?.ok === false && next?.ok === false;
  const sideWidth = useSideWidth(
    probe,
    !pending && !neither && !showSource,
    solo,
  );
  const shown = useFittedPair(probe, before, after, old, next, sideWidth);

  // During render rather than in an effect: the colours have to arrive with
  // the diagrams, or they would paint one frame plain first.
  const marked = useMemo(
    () => colourPair(before, after, shown.before, shown.after),
    [before, after, shown.before, shown.after],
  );
  const markedAsWritten = useMemo(
    () =>
      shown.before === old && shown.after === next
        ? marked
        : colourPair(before, after, old, next),
    [before, after, old, next, shown.before, shown.after, marked],
  );

  const filename = title ?? "diagram.mmd";
  const sourceDiff = (
    <CodeDiffBlock filename={filename} before={before} after={after} />
  );

  const side = (
    label: string,
    result: DiagramResult | null,
    written: DiagramResult | null,
    source: string,
    svg: string | undefined,
  ): CompareSide =>
    result?.ok === true
      ? {
          label,
          size: { width: result.width, height: result.height },
          fullWidth: written?.ok === true ? written.width : undefined,
          content: <DiagramDrawing svg={svg ?? result.svg} />,
        }
      : {
          label,
          size: null,
          failed: true,
          content: (
            <div
              data-slot={slotOf("mermaid-side-failed")}
              className={SIDE_FAILED}
            >
              {result?.ok === false && <ErrorLine error={result.error} />}
              <CodeBlock filename={filename} contents={source} copy={false} />
            </div>
          ),
        };

  const pair: ComparePair | null =
    markedAsWritten === null || old?.ok !== true || next?.ok !== true
      ? null
      : {
          title,
          before: {
            label: labels.before,
            size: { width: old.width, height: old.height },
            content: <DiagramDrawing svg={markedAsWritten.before} fill />,
            source: inline(before),
          },
          after: {
            label: labels.after,
            size: { width: next.width, height: next.height },
            content: <DiagramDrawing svg={markedAsWritten.after} fill />,
            source: inline(after),
          },
        };
  const open = useViewerCompare(pair, probe);

  return (
    // The fonts are read in here.
    <div ref={probe} className={className}>
      <MediaCompare
        before={side(labels.before, shown.before, old, before, marked?.before)}
        after={side(labels.after, shown.after, next, after, marked?.after)}
        modes={["2up"]}
        align="center"
        backdrop="page"
        icon={WorkflowIcon}
        title={title}
        solo={solo}
        onSoloChange={setSolo}
        onOpen={open}
        // Given even while there is no Source (as false), so the header is
        // there from the first frame rather than arriving with the drawings.
        actions={
          !pending &&
          !neither && (
            <ContentSourceToggle
              on={showSource}
              onToggle={() => setShowSource((shown) => !shown)}
            />
          )
        }
        replacement={
          pending || showSource ? (
            sourceDiff
          ) : neither ? (
            <>
              {next?.ok === false && <ErrorLine error={next.error} />}
              {sourceDiff}
            </>
          ) : undefined
        }
      />
    </div>
  );
}

function colourPair(
  before: string,
  after: string,
  old: DiagramResult | null,
  next: DiagramResult | null,
) {
  return old?.ok === true && next?.ok === true
    ? colourChanges(
        { source: before, svg: old.svg },
        { source: after, svg: next.svg },
      )
    : null;
}

/**
 * The width a side of the comparison has, read off its cell in `MediaCompare`: half the
 * comparison, or all of it once the two stack or one is shown alone. Undefined until the sides
 * are drawn.
 */
function useSideWidth(
  probe: RefObject<HTMLElement | null>,
  drawn: boolean,
  solo: "before" | "after" | null,
): number | undefined {
  const [width, setWidth] = useState<number | undefined>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again on the commit that shows a side alone or both, whose cell is another
  useLayoutEffect(() => {
    const root = probe.current;
    if (!drawn || root === null) return;
    const read = () => {
      // A pane side by side; the stage's, the whole column, for a side alone.
      const cell = root.querySelector<HTMLElement>(
        contentSel("orz-compare-cell"),
      );
      const column = cell === null ? 0 : Math.floor(cell.clientWidth);
      setWidth(column > 0 ? column : undefined);
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    // The cells follow the comparison's own width, the stacking included.
    const observer = new ResizeObserver(read);
    observer.observe(root);
    return () => observer.disconnect();
  }, [probe, drawn, solo]);
  return width;
}

/**
 * The two drawings a side each: as written while the wider fits its side at 75% or more, and past
 * that both laid out again within the side's width, in 40px steps, alike (`fitPair`). Drawn in a
 * layout effect, so the pair as written never shows first.
 */
function useFittedPair(
  probe: RefObject<HTMLElement | null>,
  before: string,
  after: string,
  old: DiagramResult | null,
  next: DiagramResult | null,
  sideWidth: number | undefined,
): { before: DiagramResult | null; after: DiagramResult | null } {
  const within =
    old?.ok === true && next?.ok === true
      ? fitWidth(old.width >= next.width ? old : next, sideWidth)
      : undefined;
  const [fitted, setFitted] = useState<{
    old: DiagramResult;
    next: DiagramResult;
    within: number;
    pair: DiagramPair;
  } | null>(null);
  // Not what lays the pair out again: `old` and `next` are drawn anew when
  // its answers change, and a new function with the same ones changes nothing.
  const image = useMermaidImages();
  const imageNow = useRef(image);
  useLayoutEffect(() => {
    imageNow.current = image;
  });
  useLayoutEffect(() => {
    const el = probe.current;
    if (within === undefined || old === null || next === null || el === null)
      return;
    const pair = fitPair(before, after, {
      ...readFonts(el),
      ...(imageNow.current === null ? {} : { image: imageNow.current }),
      maxWidth: within,
    });
    if (pair?.before.ok && pair.after.ok)
      setFitted({ old, next, within, pair });
  }, [probe, before, after, old, next, within]);
  return fitted !== null &&
    fitted.old === old &&
    fitted.next === next &&
    fitted.within === within
    ? fitted.pair
    : { before: old, after: next };
}

const inline = (text: string): InlineSource => ({
  kind: "inline",
  text,
  lang: "mermaid",
  type: diagramType(text),
});
