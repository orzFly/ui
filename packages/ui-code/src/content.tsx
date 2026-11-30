import {
  type ContentProps,
  type ContentRenderer,
  type ContentSource,
  ContentTitleBarCopy,
  isMailFile,
  isTextFile,
  type Placement,
  useContentTitleBar,
} from "@orz/ui-content";
import { useContentCollapse } from "@orz/ui-content/attachment";
import { CappedCodeBlock } from "./capped-code-block.tsx";
import { fenceFilename } from "./code-block.tsx";
import {
  FENCE_COLLAPSE_LINES,
  FenceFrame,
  useInFenceFrame,
} from "./fence-frame.tsx";
import { type FileSource, FileText } from "./file-text.tsx";
import { highlightName } from "./highlight-name.ts";

function accepts(source: ContentSource): boolean {
  return source.kind === "inline" || isTextFile(source) || isMailFile(source);
}

/** The box a file's code view is drawn in, which it virtualizes against. */
function fileBox(
  placement: Placement,
  collapse: { expanded: boolean } | null,
): string {
  // The viewer's pane hands down the height it may fill.
  if (placement === "viewer") {
    return "max-h-(--attachment-pane-height) overflow-auto";
  }
  // Cut by the card's collapse, which shows the rest: one screen, so the
  // view lays out no more, never scrolled down, but a long line still
  // scrolls sideways.
  if (collapse !== null && !collapse.expanded) {
    return "max-h-screen overflow-y-hidden overflow-x-auto";
  }
  return "max-h-[70vh] overflow-auto";
}

function CodeFile({
  source,
  placement,
  text,
}: {
  source: FileSource;
  placement: Placement;
  text: string;
}) {
  const collapse = useContentCollapse();
  const titleBar = useContentTitleBar(source);
  // Copy joins the bar it is lent, a card's header or the viewer's title bar,
  // as a fence's sits in its own: beside the code it would take a column.
  const headed = titleBar !== undefined;
  return (
    <>
      {headed && <ContentTitleBarCopy slot={titleBar} text={text} />}
      <CappedCodeBlock
        filename={highlightName(source)}
        contents={text}
        lineNumbers
        offThread
        copy={!headed}
        capClassName={fileBox(placement, collapse)}
      />
    </>
  );
}

function Code({ source, placement, className }: ContentProps) {
  if (source.kind === "file") {
    return (
      <FileText source={source} placement={placement} className={className}>
        {(text) => (
          <CodeFile source={source} placement={placement} text={text} />
        )}
      </FileText>
    );
  }
  return (
    <InlineCode source={source} placement={placement} className={className} />
  );
}

function InlineCode({
  source,
  placement,
  className,
}: {
  source: Extract<ContentSource, { kind: "inline" }>;
  placement: Placement;
  className?: string;
}) {
  // A surface that frames the block itself (a diagram's source view) has
  // its own Copy already.
  const framed = useInFenceFrame();
  const titleBar = useContentTitleBar(source);
  const lent = !framed && titleBar !== undefined;
  const block = (
    <CappedCodeBlock
      filename={fenceFilename(source.lang)}
      contents={source.text}
      // The first fence in a language compiles that grammar: 520 ms for
      // TypeScript at 4x CPU throttling, in the middle of a page's load.
      offThread
      copy={false}
      // Lent a bar, the block is the surface's whole body rather than a
      // figure in a document, so it fills the box the surface gives it.
      capClassName={
        lent
          ? placement === "viewer"
            ? "max-h-(--attachment-pane-height) overflow-auto"
            : "max-h-[70vh] overflow-auto"
          : undefined
      }
    />
  );
  if (framed) return <div className={className}>{block}</div>;
  if (lent) {
    // The surface's bar already names the block and has the room for its
    // Copy, so a frame and a strip of its own would only repeat them.
    return (
      <div data-content-flush="" className={className}>
        <ContentTitleBarCopy slot={titleBar} text={source.text} />
        {block}
      </div>
    );
  }
  return (
    <div className={className}>
      <FenceFrame
        text={source.text}
        lang={source.lang}
        title={source.title}
        collapsible={
          source.collapse !== false &&
          source.text.split("\n").length > FENCE_COLLAPSE_LINES
        }
      >
        {block}
      </FenceFrame>
    </div>
  );
}

/**
 * The registry entry for code: every inline source (a fenced block, whatever its language), every
 * text file and every mail message, in either placement. It takes everything a narrower renderer
 * would, so register it after them — markdown files, mermaid diagrams, patches, `emlContent`. A
 * message is drawn as it was sent, headers and encoded parts as they are: the source view
 * `emlContent` switches to, and what an app that registers no mail renderer shows of one.
 *
 * It highlights a file in the language its name, its declared type or its kind says (`payload`
 * declared `application/json` is JSON, a `Pipfile` TOML), at most `TEXT_PREVIEW_MAX_BYTES`, and
 * draws text found larger plain. A file declared over `TEXT_PREVIEW_HARD_MAX_BYTES` is not
 * loaded. Both tokenize in the worker a
 * `CodeWorkerProvider` lends, a file inside a height cap.
 *
 * An inline source sits in a `FenceFrame`: Copy, its language or the `title` it names, and past
 * `FENCE_COLLAPSE_LINES` cut at the shared cap behind Show all unless its `collapse` is false.
 * Lent a bar (an embed card's header, the viewer's title bar), a file or an inline source lends
 * it its Copy, and inline code fills the surface edge to edge with no frame of its own.
 */
export const codeContent: ContentRenderer = {
  name: "code",
  accepts,
  display: "block",
  Component: Code,
};
