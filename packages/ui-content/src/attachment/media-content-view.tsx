import { ToolbarButton } from "@orz/ui/components/toolbar";
import { cn } from "@orz/ui/lib/utils";
import { Download } from "lucide-react";
import { useState } from "react";
import { ContentLoading } from "../loading.tsx";
import { useContentTitleBar } from "../title-bar.tsx";
import type {
  ContentProps,
  ContentRendererProps,
  Placement,
} from "../types.ts";
import { ContentFrame, ContentHeader } from "./content-frame.tsx";
import { fileIcon } from "./icon.ts";
import { AudioPlayer, VideoPlayer } from "./media-player.tsx";
import {
  type FrameContentOptions,
  fileOf,
  type HtmlContentOptions,
} from "./media-source.ts";
import { type FileSource, useViewHref } from "./viewer.tsx";

/**
 * A frame lent the viewer's title bar fills the pane edge to edge, the pane being its edge;
 * elsewhere it draws its own.
 */
function useFrameEdge(source: ContentProps["source"]) {
  const flush = useContentTitleBar(source) !== undefined;
  return {
    "data-content-flush": flush ? "" : undefined,
    edge: flush ? "block" : "rounded-item border",
  };
}

/** `htmlContent`'s component, for the options it was made with. */
export function htmlFile(options: HtmlContentOptions) {
  return function HtmlFile({ source, className }: ContentProps) {
    const file = fileOf(source);
    const viewHref = useViewHref(file);
    const { edge, ...flush } = useFrameEdge(source);
    return (
      // allow-scripts alone keeps the document on an opaque origin: a file
      // served from the app's own origin with allow-same-origin could run
      // scripts that call the app's API with the reader's cookies. Only the
      // app knows which files it serves from a site of its own, so only its
      // `sandbox` adds that token.
      // @orz/ui-mail's HTML body is the reverse, allow-same-origin without
      // allow-scripts: mail never needs a script, and the page measures it.
      <iframe
        src={options.src?.(file) ?? viewHref}
        sandbox={options.sandbox?.(file) ?? "allow-scripts"}
        title={file.name}
        {...flush}
        className={cn(
          "h-(--attachment-pane-height) w-full bg-white",
          edge,
          className,
        )}
      />
    );
  };
}

/** `pdfContent`'s component, for the options it was made with. */
export function pdfFile(options: FrameContentOptions) {
  return function PdfFile({ source, className }: ContentProps) {
    const file = fileOf(source);
    const viewHref = useViewHref(file);
    const { edge, ...flush } = useFrameEdge(source);
    return (
      // No sandbox: Chromium's PDF viewer refuses to run in a sandboxed frame.
      <iframe
        src={options.src?.(file) ?? viewHref}
        title={file.name}
        {...flush}
        className={cn("h-(--attachment-pane-height) w-full", edge, className)}
      />
    );
  };
}

const UNPLAYABLE = "This browser can't play this file.";

/** The name and Download over a player in a document; in the viewer the title bar has both. */
function MediaHeader({ file }: { file: FileSource }) {
  const Icon = fileIcon(file);
  return (
    <ContentHeader
      icon={<Icon />}
      name={<span title={file.name}>{file.name}</span>}
    >
      {file.url !== undefined && (
        <ToolbarButton asChild size="icon-xs">
          <a href={file.url} download={file.name} aria-label="Download">
            <Download />
          </a>
        </ToolbarButton>
      )}
    </ContentHeader>
  );
}

/**
 * A player's place while the app looks its file up: the header the address can name over the
 * wait, and no element to start fetching it.
 */
function PendingMedia({
  file,
  placement,
  className,
}: {
  file: FileSource;
  placement: Placement;
  className?: string;
}) {
  if (placement === "viewer") return <ContentLoading className={className} />;
  return (
    <ContentFrame className={className}>
      <MediaHeader file={file} />
      <div className="p-3">
        <ContentLoading />
      </div>
    </ContentFrame>
  );
}

/** A file the browser cannot play still gets what the renderers after this one make of it. */
function Unplayable({
  source,
  placement,
  className,
  Next,
}: ContentRendererProps) {
  return (
    <div className={className}>
      <Next source={source} placement={placement} />
      <p className="text-muted-foreground text-ui-sm">{UNPLAYABLE}</p>
    </div>
  );
}

/** `videoContent`'s component. */
export function VideoFile(props: ContentRendererProps) {
  const { source, placement, className } = props;
  const file = fileOf(source);
  const [failed, setFailed] = useState(false);
  if (file.pending) {
    return (
      <PendingMedia file={file} placement={placement} className={className} />
    );
  }
  if (failed) return <Unplayable {...props} />;
  return (
    <VideoPlayer
      src={file.url ?? ""}
      title={file.name}
      header={
        placement === "document" ? <MediaHeader file={file} /> : undefined
      }
      onError={() => setFailed(true)}
      className={cn(
        // The bar is 2.25rem tall; the picture takes the rest of the pane.
        placement === "viewer" &&
          "[&_video]:max-h-[calc(var(--attachment-pane-height)-2.25rem)]",
        className,
      )}
    />
  );
}

/** `audioContent`'s component. */
export function AudioFile(props: ContentRendererProps) {
  const { source, placement, className } = props;
  const file = fileOf(source);
  const [failed, setFailed] = useState(false);
  if (file.pending) {
    return (
      <PendingMedia file={file} placement={placement} className={className} />
    );
  }
  if (failed) return <Unplayable {...props} />;
  return (
    <AudioPlayer
      src={file.url ?? ""}
      title={file.name}
      header={
        placement === "document" ? <MediaHeader file={file} /> : undefined
      }
      onError={() => setFailed(true)}
      className={cn(placement === "viewer" && "w-full", className)}
    />
  );
}
