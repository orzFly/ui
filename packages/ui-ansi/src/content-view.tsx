import { Button } from "@orz/ui/components/button";
import { cn } from "@orz/ui/lib/utils";
import {
  ContentFallback,
  ContentLoading,
  type ContentProps,
  type ContentSource,
  ContentTitleBarControls,
  useContentTitleBar,
  useSourceText,
} from "@orz/ui-content";
import { useContentCollapse } from "@orz/ui-content/attachment";
import { ANSI_PREVIEW_MAX_BYTES } from "./preview-limit.ts";
import { AnsiView } from "./view/ansi-view.tsx";

type FileSource = Extract<ContentSource, { kind: "file" }>;

const DOCUMENT_MAX_HEIGHT = "32rem";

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

function LoadedFile({ source, placement, className, levels }: FileProps) {
  const text = useSourceText(source);
  const titleBar = useContentTitleBar(source);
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
  const maxHeight = placement === "document" ? DOCUMENT_MAX_HEIGHT : undefined;
  if (titleBar === undefined) {
    return (
      <AnsiView
        chrome="file"
        levels={levels}
        filename={source.name}
        downloadUrl={source.url}
        text={shown}
        maxHeight={maxHeight}
        className={cn(
          placement === "viewer" && "h-(--attachment-pane-height)",
          className,
        )}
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
        maxHeight={placement === "document" && cut ? "100vh" : maxHeight}
        toolbar={(parts) => (
          <ContentTitleBarControls slot={titleBar}>
            {parts}
          </ContentTitleBarControls>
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
    <AnsiView
      chrome="pane"
      levels={levels}
      text={source.text}
      className={className}
      maxHeight={placement === "document" ? DOCUMENT_MAX_HEIGHT : undefined}
    />
  );
}

export function Ansi(props: ContentProps) {
  return <Source {...props} levels={false} />;
}

export function Log(props: ContentProps) {
  return <Source {...props} levels />;
}
