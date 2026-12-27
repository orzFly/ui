import "#base/ansi-view.css";
import "#look/ansi-view.css";
import { Button } from "@orz/ui/components/button";
import { slotOf } from "@orz/ui/names";
import {
  ContentFallback,
  ContentLoading,
  type ContentProps,
  type ContentRendererProps,
  type ContentSource,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  ContentTitleBarMeta,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  downloadUrlOf,
  useContentStatusBar,
  useContentTitleBar,
  useContentTitleBarSlot,
  useContentView,
  useSourceText,
} from "@orz/ui-content";
import {
  ContentCollapse,
  ContentCollapseBody,
  ContentDownload,
  ContentFrame,
  ContentHeader,
  ContentSourceToggle,
  useAttachmentViewer,
  useCanPreview,
  useContentCollapse,
  useViewerImage,
  useViewHref,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import { FileTerminalIcon } from "lucide-react";
import type { ReactNode } from "react";
import { partClass } from "./names.ts";
import { ANSI_PREVIEW_MAX_BYTES } from "./preview-limit.ts";
import { AnsiView, type AnsiViewLent } from "./view/ansi-view.tsx";

type FileSource = Extract<ContentSource, { kind: "file" }>;
type InlineSource = Extract<ContentSource, { kind: "inline" }>;

const DOCUMENT_MAX_HEIGHT = "32rem";

/**
 * Lines past which a fence in a document is cut from the first frame, as a code fence is
 * (`FENCE_COLLAPSE_LINES`). A shorter one is measured: wrapped on a phone, a line is several rows.
 */
const FENCE_CUT_LINES = 30;

/**
 * A document's lines wrap as its code does, and a cut hides the bar that would scroll them. The
 * viewer has the room, but on a phone.
 */
const wrapIn = (placement: ContentProps["placement"]) =>
  placement === "document" ? true : "narrow";

/**
 * What a view lent a bar puts in it: its parts, in `tools` where they stand ahead of Source, then
 * the one Copy. Its line count is what the surface reports: in its status line where it has one
 * (the viewer's footer), and otherwise in the bar's meta, after a card's size.
 */
function Lend({
  slot,
  tools = slot,
  status,
  parts,
  lent,
}: {
  slot: ContentTitleBarSlot;
  tools?: ContentTitleBarSlot;
  status?: ContentTitleBarSlot;
  parts: ReactNode;
  lent: AnsiViewLent;
}) {
  const { copy, count } = lent;
  return (
    <>
      <ContentTitleBarControls slot={tools}>{parts}</ContentTitleBarControls>
      {count !== undefined &&
        (status === undefined ? (
          <ContentTitleBarMeta slot={slot}>{count}</ContentTitleBarMeta>
        ) : (
          <ContentTitleBarControls slot={status}>
            {count}
          </ContentTitleBarControls>
        ))}
      <ContentTitleBarCopy slot={slot} text={copy} />
    </>
  );
}

function TooLargeFile({
  source,
  placement,
  className,
}: ContentProps & { source: FileSource }) {
  return (
    <div className={className}>
      <ContentFallback source={source} placement={placement} />{" "}
      <span>Too large to preview — download to view.</span>
    </div>
  );
}

interface FileProps extends ContentRendererProps {
  source: FileSource;
  levels: boolean;
}

/** A log file with no bar lent to it draws its own header, which opens it in the viewer. */
function OwnFile({
  source,
  placement,
  className,
  levels,
  text,
}: Omit<FileProps, "Next"> & { text: string }) {
  const viewer = useAttachmentViewer();
  const inViewer = useViewerImage() !== null;
  const canPreview = useCanPreview(source);
  const href = useViewHref(source);
  const open =
    placement === "document" && viewer !== null && !inViewer && canPreview
      ? () => viewer.show(source)
      : undefined;
  return (
    <AnsiView
      chrome="file"
      levels={levels}
      filename={source.name}
      downloadUrl={downloadUrlOf(source)}
      onOpen={open}
      href={open === undefined ? undefined : href}
      text={text}
      wrap={wrapIn(placement)}
      maxHeight={placement === "document" ? DOCUMENT_MAX_HEIGHT : undefined}
      className={clsx(
        placement === "viewer" && partClass("ansi-view-pane"),
        className,
      )}
    />
  );
}

function LoadedFile(props: FileProps) {
  const { source, placement, className, levels } = props;
  const text = useSourceText(source);
  const titleBar = useContentTitleBar(source);
  if (text.status === "loading") {
    return <ContentLoading className={className} />;
  }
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
  // Counted in UTF-16 units, not bytes: the cap is generous, and encoding a
  // 64 MiB string only to measure it would cost more than the check saves.
  if (text.text.length > ANSI_PREVIEW_MAX_BYTES) {
    return (
      <TooLargeFile
        source={source}
        placement={placement}
        className={className}
      />
    );
  }
  // The final newline would otherwise end the file on an empty numbered line.
  const shown = text.text.replace(/\r?\n$/, "");
  if (titleBar === undefined) {
    return (
      <OwnFile
        source={source}
        placement={placement}
        className={className}
        levels={levels}
        text={shown}
      />
    );
  }
  return <LentFile {...props} text={shown} slot={titleBar} />;
}

/**
 * A log file in the bar a surface lends (a card's header, the viewer's title bar): the log, or,
 * with Source, its text as the renderers after this one draw it (`codeContent`).
 */
function LentFile({
  source,
  placement,
  className,
  levels,
  Next,
  text,
  slot,
}: FileProps & { text: string; slot: ContentTitleBarSlot }) {
  const status = useContentStatusBar(source);
  const collapse = useContentCollapse();
  const { view, setView, switchable } = useContentView(source, {
    initial: "rendered",
    rendered: true,
  });
  // The log's own tools, lent here so that they stand ahead of Source in one
  // place: lent to the bar itself, they would come back after Source each
  // time the log does.
  const tools = useContentTitleBarSlot();
  const controls = (
    <ContentTitleBarControls slot={slot}>
      <ContentTitleBarOutlet slot={tools} />
      {switchable && (
        <ContentSourceToggle
          on={view === "source"}
          onToggle={() => setView(view === "source" ? "rendered" : "source")}
        />
      )}
    </ContentTitleBarControls>
  );
  if (view === "source") {
    return (
      <>
        {controls}
        <Next source={source} placement={placement} className={className} />
      </>
    );
  }
  // Lent a bar, the surface frames the log, names it and offers its download:
  // the view draws none of these, and fills the surface to its edges. Its own
  // row gone, a log at the document's cap no longer outgrows a card's cut, so
  // there it takes a screen, which the card cuts as it cuts every long block,
  // laying out no more rows than that; shown whole, the document's cap again.
  const cut = collapse !== null && !collapse.expanded;
  return (
    <>
      {controls}
      <div
        data-slot={slotOf("ansi-view-pane")}
        data-content-flush=""
        className={clsx(
          placement === "viewer" && partClass("ansi-view-pane"),
          className,
        )}
      >
        <AnsiView
          chrome="file"
          levels={levels}
          filename={source.name}
          text={text}
          wrap={wrapIn(placement)}
          maxHeight={
            placement === "viewer"
              ? undefined
              : cut
                ? "100vh"
                : DOCUMENT_MAX_HEIGHT
          }
          toolbar={(parts, lent) => (
            <Lend
              slot={slot}
              tools={tools}
              status={status}
              parts={parts}
              lent={lent}
            />
          )}
          frame={false}
        />
      </div>
    </>
  );
}

function AnsiFile(props: FileProps) {
  const { source, placement, className } = props;
  if (source.size !== undefined && source.size > ANSI_PREVIEW_MAX_BYTES) {
    return (
      <TooLargeFile
        source={source}
        placement={placement}
        className={className}
      />
    );
  }
  return <LoadedFile {...props} />;
}

/**
 * Text written into a document, which reads in place: a block of its own, named by its title or
 * its tag, with no way to the viewer. Past `FENCE_CUT_LINES`, or drawn taller than the cut, it is
 * cut, and its bar shows the rest in place.
 */
function Fence({
  source,
  placement,
  className,
  levels,
}: ContentProps & { source: InlineSource; levels: boolean }) {
  const slot = useContentTitleBarSlot();
  const lines = source.text.split("\n").length;
  const cuts = placement === "document" && source.collapse !== false;
  return (
    <ContentFrame className={className}>
      <ContentCollapse
        collapse={cuts && (lines > FENCE_CUT_LINES || "measure")}
        lines={lines}
      >
        <ContentHeader
          icon={<FileTerminalIcon />}
          name={source.title}
          lang={source.lang}
        >
          <ContentTitleBarOutlet slot={slot} />
          {source.title !== undefined && (
            <ContentDownload name={source.title} text={source.text} />
          )}
          <ContentTitleBarOutlet slot={slot} part="copy" />
        </ContentHeader>
        <ContentCollapseBody className={partClass("ansi-view-fence")}>
          <AnsiView
            chrome="pane"
            levels={levels}
            text={source.text}
            wrap={wrapIn(placement)}
            toolbar={(parts, lent) => (
              <Lend slot={slot} parts={parts} lent={lent} />
            )}
            frame={false}
          />
        </ContentCollapseBody>
      </ContentCollapse>
    </ContentFrame>
  );
}

function Inline({
  source,
  placement,
  className,
  levels,
}: ContentProps & { source: InlineSource; levels: boolean }) {
  const titleBar = useContentTitleBar(source);
  if (titleBar === undefined) {
    return (
      <Fence
        source={source}
        placement={placement}
        className={className}
        levels={levels}
      />
    );
  }
  // Lent a bar (the viewer's title bar), the surface names and frames it.
  return (
    <div
      data-slot={slotOf("ansi-view-pane")}
      data-content-flush=""
      className={clsx(
        placement === "viewer" && partClass("ansi-view-pane"),
        className,
      )}
    >
      <AnsiView
        chrome="pane"
        levels={levels}
        text={source.text}
        wrap={wrapIn(placement)}
        toolbar={(parts, lent) => (
          <Lend slot={titleBar} parts={parts} lent={lent} />
        )}
        frame={false}
      />
    </div>
  );
}

function Source({
  source,
  placement,
  className,
  levels,
  Next,
}: ContentRendererProps & { levels: boolean }) {
  if (source.kind === "file") {
    return (
      <AnsiFile
        source={source}
        placement={placement}
        className={className}
        levels={levels}
        Next={Next}
      />
    );
  }
  return (
    <Inline
      source={source}
      placement={placement}
      className={className}
      levels={levels}
    />
  );
}

export function Ansi(props: ContentRendererProps) {
  return <Source {...props} levels={false} />;
}

export function Log(props: ContentRendererProps) {
  return <Source {...props} levels />;
}
