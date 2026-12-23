import "#base/asciinema-player.css";
import "#look/asciinema-player.css";
import { Button } from "@orz/ui/components/button";
import { slotOf } from "@orz/ui/names";
import {
  ContentFallback,
  ContentLoading,
  type ContentProps,
  type ContentRendererProps,
  type ContentSource,
  downloadUrlOf,
  formatSize,
  useContentTitleBar,
  useSourceText,
} from "@orz/ui-content";
import {
  ContentDownload,
  ContentHeader,
  ContentName,
  ContentOpen,
  useAttachmentViewer,
  useCanPreview,
  useViewHref,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import { FilePlayIcon } from "lucide-react";
import { useMemo } from "react";
import { AsciinemaPlayer } from "./asciinema-player.tsx";
import { isCastError, scanCast } from "./cast.ts";
import { partClass } from "./names.ts";
import { CAST_MAX_BYTES } from "./preview-limit.ts";

type FileSource = Extract<ContentSource, { kind: "file" }>;
type CastProps = ContentRendererProps & { source: FileSource };

function TooLargeCast({ source, placement, className }: ContentProps) {
  return (
    <div className={className}>
      <ContentFallback source={source} placement={placement} />{" "}
      <span>Too large to preview — download to view.</span>
    </div>
  );
}

/**
 * The recording's name, size, Download and ⤢ over the player in a document. The viewer plays it
 * bigger, so the name and ⤢ open it there; a cast's own title is the author's words, set as prose.
 */
function CastHeader({
  source,
  title,
  placement,
}: {
  source: FileSource;
  title?: string;
  placement: ContentProps["placement"];
}) {
  const viewer = useAttachmentViewer();
  const canPreview = useCanPreview(source);
  const href = useViewHref(source);
  const download = downloadUrlOf(source);
  const open =
    viewer !== null && canPreview && placement === "document"
      ? () => viewer.show(source)
      : undefined;
  return (
    <ContentHeader
      icon={<FilePlayIcon />}
      name={
        <ContentName href={href} onOpen={open}>
          {title ?? source.name}
        </ContentName>
      }
      mono={title === undefined}
      meta={source.size === undefined ? undefined : formatSize(source.size)}
    >
      {download !== undefined && (
        <ContentDownload name={source.name} href={download} />
      )}
      {open !== undefined && <ContentOpen href={href} onOpen={open} />}
    </ContentHeader>
  );
}

function LoadedCast({ source, placement, className, Next }: CastProps) {
  const text = useSourceText(source);
  // Lent a bar, the surface names the recording and holds its commands.
  const lent = useContentTitleBar(source) !== undefined;
  const scan = useMemo(
    () =>
      text.status === "ready" && text.text.length <= CAST_MAX_BYTES
        ? scanCast(text.text)
        : undefined,
    [text.status, text.text],
  );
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
  // UTF-16 units, not bytes; a cast is JSON-escaped and almost all ASCII.
  if (text.text.length > CAST_MAX_BYTES) {
    return (
      <TooLargeCast
        source={source}
        placement={placement}
        className={className}
      />
    );
  }
  if (scan === undefined || isCastError(scan)) {
    // A broken recording still offers what the renderers after this one
    // make of the file: a download link, at least.
    return (
      <div className={className}>
        <Next source={source} placement={placement} />
        {scan !== undefined && (
          <p
            data-slot={slotOf("asciinema-player-note")}
            className={partClass("asciinema-player-note")}
          >
            {scan.error}
          </p>
        )}
      </div>
    );
  }
  return (
    <AsciinemaPlayer
      cast={text.text}
      // The viewer's pane scrolls what is taller than it, which would take
      // the bar out of sight under a tall terminal.
      fit={placement === "viewer" ? "both" : "width"}
      header={
        lent ? undefined : (
          <CastHeader
            source={source}
            title={scan.title}
            placement={placement}
          />
        )
      }
      className={clsx(
        placement === "viewer" && partClass("asciinema-player-pane"),
        className,
      )}
    />
  );
}

export function Cast(props: ContentRendererProps) {
  const { source, placement, className } = props;
  if (source.kind !== "file") return null;
  if (source.size !== undefined && source.size > CAST_MAX_BYTES) {
    return (
      <TooLargeCast
        source={source}
        placement={placement}
        className={className}
      />
    );
  }
  return <LoadedCast {...props} source={source} />;
}
