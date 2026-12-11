import { Button } from "@orz/ui/components/button";
import {
  ContentFallback,
  ContentLoading,
  type ContentProps,
  type ContentSource,
  ContentTitleBarControls,
  rawUrlOf,
  useContentStatusBar,
  useContentTitleBar,
} from "@orz/ui-content";
import { useEffect, useState } from "react";
import { HexView } from "./hex-view.tsx";
import { HEX_PREVIEW_MAX_BYTES } from "./preview-limit.ts";
import { type ByteSource, blobSource } from "./source.ts";

type FileSource = Extract<ContentSource, { kind: "file" }>;

type Bytes =
  | { status: "loading" }
  | { status: "ready"; source: ByteSource }
  | { status: "too-large" }
  | { status: "error"; error: Error };

function useFileBytes(url: string, attempt: number): Bytes {
  const [bytes, setBytes] = useState<{ key: string; bytes: Bytes }>();
  const key = `${attempt}:${url}`;
  useEffect(() => {
    const controller = new AbortController();
    const settle = (next: Bytes) => {
      if (!controller.signal.aborted) setBytes({ key, bytes: next });
    };
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`${response.status} ${response.statusText}`.trim());
        }
        const blob = await response.blob();
        settle(
          blob.size > HEX_PREVIEW_MAX_BYTES
            ? { status: "too-large" }
            : { status: "ready", source: blobSource(blob) },
        );
      })
      .catch((error: unknown) =>
        settle({
          status: "error",
          error: error instanceof Error ? error : new Error(String(error)),
        }),
      );
    return () => controller.abort();
  }, [url, key]);
  // A result for an earlier url or attempt is stale: show loading until this one settles.
  return bytes?.key === key ? bytes.bytes : { status: "loading" };
}

function TooLarge({ source, placement, className }: ContentProps) {
  return (
    <div className={className}>
      <ContentFallback source={source} placement={placement} />{" "}
      <span>Too large to preview — download to view.</span>
    </div>
  );
}

function LoadedHex({
  source,
  url,
  placement,
  className,
}: ContentProps & { source: FileSource; url: string }) {
  const [attempt, setAttempt] = useState(0);
  const bytes = useFileBytes(url, attempt);
  const titleBar = useContentTitleBar(source);
  const status = useContentStatusBar(source);
  if (bytes.status === "loading") {
    return <ContentLoading className={className} />;
  }
  if (bytes.status === "too-large") {
    return (
      <TooLarge source={source} placement={placement} className={className} />
    );
  }
  if (bytes.status === "error") {
    return (
      <div className={className}>
        <ContentFallback source={source} placement={placement} />{" "}
        <span>{bytes.error.message}</span>{" "}
        <Button
          size="xs"
          variant="outline"
          onClick={() => setAttempt((n) => n + 1)}
        >
          Retry
        </Button>
      </div>
    );
  }
  // The view fills its parent; the viewer sets the pane's height. A page that
  // draws the file in place sets none, and the grid, which takes its rows from
  // the height it is given, would shrink to its status line: a fixed height
  // stands in there. Inline, so the package needs no Tailwind source scanning
  // for one class. Lent a bar, the surface frames the view, which fills it to
  // its edges; lent a status line, the view says there what its own status bar
  // would.
  return (
    <div
      data-content-flush={titleBar !== undefined ? "" : undefined}
      className={className}
      style={{ height: "var(--attachment-pane-height, 32rem)" }}
    >
      <HexView
        source={bytes.source}
        columns="auto"
        aria-label={source.name}
        frame={titleBar === undefined}
        statusBar={
          status === undefined
            ? undefined
            : (said) => (
                <ContentTitleBarControls slot={status}>
                  {said}
                </ContentTitleBarControls>
              )
        }
      />
    </div>
  );
}

export function Hex(props: ContentProps) {
  const { source, placement, className } = props;
  const url = source.kind === "file" ? rawUrlOf(source) : undefined;
  if (source.kind !== "file" || url === undefined) return null;
  // The bytes are fetched apart from useSourceText, which knows to wait.
  if (source.pending) return <ContentLoading className={className} />;
  if (source.size !== undefined && source.size > HEX_PREVIEW_MAX_BYTES) {
    return (
      <TooLarge source={source} placement={placement} className={className} />
    );
  }
  return <LoadedHex {...props} source={source} url={url} />;
}
