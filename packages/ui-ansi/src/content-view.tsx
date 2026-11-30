import { Button } from "@orz/ui/components/button";
import { cn } from "@orz/ui/lib/utils";
import {
  ContentFallback,
  ContentLoading,
  type ContentProps,
  type ContentSource,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  ContentTitleBarMeta,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  useContentStatusBar,
  useContentTitleBar,
  useContentTitleBarSlot,
  useSourceText,
} from "@orz/ui-content";
import {
  ContentCollapse,
  ContentCollapseBody,
  ContentDownload,
  ContentFrame,
  ContentHeader,
  useAttachmentViewer,
  useCanPreview,
  useContentCollapse,
  useViewerImage,
  useViewHref,
} from "@orz/ui-content/attachment";
import { FileTerminalIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ANSI_PREVIEW_MAX_BYTES } from "./preview-limit.ts";
import { AnsiView, type AnsiViewLent } from "./view/ansi-view.tsx";

type FileSource = Extract<ContentSource, { kind: "file" }>;
type InlineSource = Extract<ContentSource, { kind: "inline" }>;

const DOCUMENT_MAX_HEIGHT = "32rem";

/** Lines past which a fence in a document is cut, as a code fence is (`FENCE_COLLAPSE_LINES`). */
const FENCE_CUT_LINES = 30;

/**
 * What a view lent a bar puts in it: its parts, then the one Copy. Its line count is what the
 * surface reports: in its status line where it has one (the viewer's footer), and otherwise in the
 * bar's meta, after a card's size.
 */
function Lend({
  slot,
  status,
  parts,
  lent,
}: {
  slot: ContentTitleBarSlot;
  status?: ContentTitleBarSlot;
  parts: ReactNode;
  lent: AnsiViewLent;
}) {
  const { copy, count } = lent;
  return (
    <>
      <ContentTitleBarControls slot={slot}>{parts}</ContentTitleBarControls>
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

interface FileProps extends ContentProps {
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
}: FileProps & { text: string }) {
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
      downloadUrl={source.url}
      onOpen={open}
      href={open === undefined ? undefined : href}
      text={text}
      maxHeight={placement === "document" ? DOCUMENT_MAX_HEIGHT : undefined}
      className={cn(
        placement === "viewer" && "h-(--attachment-pane-height)",
        className,
      )}
    />
  );
}

function LoadedFile({ source, placement, className, levels }: FileProps) {
  const text = useSourceText(source);
  const titleBar = useContentTitleBar(source);
  const status = useContentStatusBar(source);
  const collapse = useContentCollapse();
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
  // Lent a bar, the surface frames the log, names it and offers its download:
  // the view draws none of these, and fills the surface to its edges. Its own
  // row gone, a log at the document's cap no longer outgrows a card's cut, so
  // there it takes a screen, which the card cuts as it cuts every long block,
  // laying out no more rows than that; shown whole, the document's cap again.
  const cut = collapse !== null && !collapse.expanded;
  return (
    <div
      data-content-flush=""
      className={cn(
        placement === "viewer" && "h-(--attachment-pane-height)",
        className,
      )}
    >
      <AnsiView
        chrome="file"
        levels={levels}
        filename={source.name}
        text={shown}
        maxHeight={
          placement === "viewer"
            ? undefined
            : cut
              ? "100vh"
              : DOCUMENT_MAX_HEIGHT
        }
        toolbar={(parts, lent) => (
          <Lend slot={titleBar} status={status} parts={parts} lent={lent} />
        )}
        frame={false}
        className={cn(placement === "viewer" && "h-full")}
      />
    </div>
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
 * its tag, with no way to the viewer. Past `FENCE_CUT_LINES` it is cut, and its bar shows the rest
 * in place.
 */
function Fence({
  source,
  placement,
  className,
  levels,
}: ContentProps & { source: InlineSource; levels: boolean }) {
  const slot = useContentTitleBarSlot();
  const lines = source.text.split("\n").length;
  const cut =
    placement === "document" &&
    source.collapse !== false &&
    lines > FENCE_CUT_LINES;
  return (
    <ContentFrame className={className}>
      <ContentCollapse collapse={cut} lines={lines}>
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
        {/* The fade over the cut ends on the terminal's ground, not the
            card's. */}
        <ContentCollapseBody className="[--background:var(--terminal-background)]">
          <AnsiView
            chrome="pane"
            levels={levels}
            text={source.text}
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
      data-content-flush=""
      className={cn(
        placement === "viewer" && "h-(--attachment-pane-height)",
        className,
      )}
    >
      <AnsiView
        chrome="pane"
        levels={levels}
        text={source.text}
        toolbar={(parts, lent) => (
          <Lend slot={titleBar} parts={parts} lent={lent} />
        )}
        frame={false}
        className={cn(placement === "viewer" && "h-full")}
      />
    </div>
  );
}

function Source({
  source,
  placement,
  className,
  levels,
}: ContentProps & { levels: boolean }) {
  if (source.kind === "file") {
    return (
      <AnsiFile
        source={source}
        placement={placement}
        className={className}
        levels={levels}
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

export function Ansi(props: ContentProps) {
  return <Source {...props} levels={false} />;
}

export function Log(props: ContentProps) {
  return <Source {...props} levels />;
}
