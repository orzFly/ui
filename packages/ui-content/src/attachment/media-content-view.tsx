import "#base/attachment-viewer.css";
import "#look/attachment-viewer.css";
import { isTouchWebKit } from "@orz/ui/lib/platform";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import { ZapOffIcon } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { formatSize } from "../file-kind.ts";
import { downloadUrlOf, rawUrlOf } from "../file-url.ts";
import { ContentLoading } from "../loading.tsx";
import { partClass } from "../names.ts";
import {
  ContentTitleBarControls,
  type ContentTitleBarSlot,
  useContentTitleBar,
} from "../title-bar.tsx";
import type {
  ContentProps,
  ContentRendererProps,
  Placement,
} from "../types.ts";
import { useContentView } from "../view.ts";
import {
  ContentDownload,
  ContentName,
  ContentOpen,
  ContentSourceToggle,
} from "./content-commands.tsx";
import { ContentFrame, ContentHeader } from "./content-frame.tsx";
import { fileIcon } from "./icon.ts";
import { AudioPlayer, VideoPlayer } from "./media-player.tsx";
import {
  type FrameContentOptions,
  fileOf,
  type HtmlContentOptions,
} from "./media-source.ts";
import { ContentTextGate } from "./text-gate.tsx";
import {
  DownloadOnlyPane,
  type FileSource,
  useAttachmentViewer,
  useCanPreview,
  useViewHref,
} from "./viewer.tsx";

/**
 * Where a frame loads the file from. An object URL is the file itself, in this page already, and
 * `viewHref` then says only where a tab shows it, which may be a page of the app's around it.
 */
function useFrameSrc(file: FileSource, options: FrameContentOptions): string {
  const viewHref = useViewHref(file);
  return (
    options.src?.(file) ?? (file.url?.startsWith("blob:") ? file.url : viewHref)
  );
}

/**
 * The page in its frame: filling the viewer's pane, or as tall as a card's cut and loaded once
 * scrolled near, since a reader scrolling past never asked for it.
 */
function HtmlFrame({
  file,
  options,
  placement,
  flush,
  className,
}: {
  file: FileSource;
  options: HtmlContentOptions;
  placement: Placement;
  /** Whether the surface lends it a bar: the page then fills the surface, which is its edge. */
  flush: boolean;
  className?: string;
}) {
  const src = useFrameSrc(file, options);
  const page = (
    // allow-scripts alone keeps the document on an opaque origin: a file
    // served from the app's own origin with allow-same-origin could run
    // scripts that call the app's API with the reader's cookies. Only the
    // app knows which files it serves from a site of its own, so only its
    // `sandbox` adds that token, wherever the frame is drawn.
    // @orz/ui-mail's HTML body is the reverse, allow-same-origin without
    // allow-scripts: mail never needs a script, and the page measures it.
    <iframe
      data-slot={slotOf("attachment-viewer-page")}
      src={src}
      sandbox={
        file.scriptsOff ? "" : (options.sandbox?.(file) ?? "allow-scripts")
      }
      title={file.name}
      loading={placement === "document" ? "lazy" : undefined}
      data-content-flush={flush ? "" : undefined}
      className={clsx(
        partClass("attachment-viewer-page", { placement }),
        file.scriptsOff ? undefined : className,
      )}
    />
  );
  if (!file.scriptsOff) return page;
  return (
    <div
      data-slot={slotOf("attachment-viewer-page-view")}
      data-content-flush={flush ? "" : undefined}
      className={clsx(
        partClass("attachment-viewer-page-view", { placement }),
        className,
      )}
    >
      <p
        data-slot={slotOf("attachment-viewer-page-note")}
        className={partClass("attachment-viewer-page-note")}
      >
        <ZapOffIcon
          data-slot={slotOf("attachment-viewer-page-note-icon")}
          className={partClass("attachment-viewer-page-note-icon")}
        />
        Scripts in this page aren't run.
      </p>
      {page}
    </div>
  );
}

/** The page or its source, in the bar the surface lends: Source switches between them. */
function HtmlViews({
  source,
  placement,
  className,
  Next,
  slot,
  options,
}: ContentRendererProps & {
  slot: ContentTitleBarSlot;
  options: HtmlContentOptions;
}) {
  const file = fileOf(source);
  const { view, setView, switchable } = useContentView(source, {
    initial: "rendered",
    rendered: true,
  });
  return (
    <>
      <ContentTitleBarControls slot={slot}>
        {switchable && (
          <ContentSourceToggle
            on={view === "source"}
            onToggle={() => setView(view === "source" ? "rendered" : "source")}
          />
        )}
      </ContentTitleBarControls>
      {view === "source" ? (
        // The frame streams the page whatever its size; the text is read
        // and highlighted, so it waits on the surface's limits as text does.
        <ContentTextGate file={file} placement={placement}>
          <Next source={source} placement={placement} className={className} />
        </ContentTextGate>
      ) : (
        <HtmlFrame
          file={file}
          options={options}
          placement={placement}
          flush
          className={className}
        />
      )}
    </>
  );
}

/** `htmlContent`'s component, for the options it was made with. */
export function htmlFile(options: HtmlContentOptions) {
  return function HtmlFile(props: ContentRendererProps) {
    const { source, placement, className, Next } = props;
    const file = fileOf(source);
    const slot = useContentTitleBar(source);
    // Loading the address before the app has looked it up would follow a
    // redirect for an alias, or show a deleted file's error page.
    if (file.pending) return <ContentLoading className={className} />;
    if (slot === undefined) {
      // In a document with no card to frame the page, it reads as the text
      // it is; drawn into a viewer of the app's own, the frame keeps an edge.
      if (placement === "document") return <Next {...props} />;
      return (
        <HtmlFrame
          file={file}
          options={options}
          placement={placement}
          flush={false}
          className={className}
        />
      );
    }
    return (
      <HtmlViews
        source={source}
        placement={placement}
        className={className}
        Next={Next}
        slot={slot}
        options={options}
      />
    );
  };
}

const PDF = "application/pdf";
const NO_PDF_HERE = "This PDF can't be shown here.";
/** How far into a file its `%PDF-` may stand, as the readers of the format take it. */
const PDF_HEAD = 1024;

/**
 * The file as an object URL that can only be a PDF, or null where its bytes cannot be read or are no
 * PDF's. An `<embed>` runs what the server calls a page, whatever its own `type` says, so a file's
 * own address, of which nobody has said what it answers with, is never given to one: only bytes that
 * begin as a PDF, under a type set here.
 */
async function pdfObjectUrl(
  url: string,
  signal: AbortSignal,
): Promise<string | null> {
  const response = await fetch(url, { signal });
  if (!response.ok) return null;
  const blob = await response.blob();
  const head = await blob.slice(0, PDF_HEAD).text();
  if (!head.includes("%PDF-")) return null;
  return URL.createObjectURL(blob.slice(0, blob.size, PDF));
}

/** `undefined` while the file is read, and always null where `wanted` is false. */
function usePdfObjectUrl(
  url: string | undefined,
  wanted: boolean,
): string | null | undefined {
  const [read, setRead] = useState<{ of?: string; url: string | null }>();
  useEffect(() => {
    if (!wanted || url === undefined) return;
    const aborted = new AbortController();
    let made: string | null = null;
    pdfObjectUrl(url, aborted.signal)
      .catch(() => null)
      .then((object) => {
        made = object;
        if (!aborted.signal.aborted) setRead({ of: url, url: object });
        else if (object !== null) URL.revokeObjectURL(object);
      });
    return () => {
      aborted.abort();
      if (made !== null) URL.revokeObjectURL(made);
    };
  }, [url, wanted]);
  if (!wanted || url === undefined) return null;
  return read?.of === url ? read?.url : undefined;
}

/** Whether the page's policy (`object-src`) has kept an `<embed>` of `url` out. */
function useRefused(url: string | null | undefined): boolean {
  const [refused, setRefused] = useState<string>();
  // Listening before the browser gets to say so of the embed this render puts in.
  useLayoutEffect(() => {
    if (!url) return;
    const onViolation = (event: SecurityPolicyViolationEvent) => {
      if (event.disposition === "report") return;
      if (event.effectiveDirective !== "object-src") return;
      // The policy names a blob: by its scheme alone, and another origin's address by the origin.
      const at = new URL(url, document.baseURI).href;
      if (at.startsWith(event.blockedURI)) setRefused(url);
    };
    document.addEventListener("securitypolicyviolation", onViolation);
    return () =>
      document.removeEventListener("securitypolicyviolation", onViolation);
  }, [url]);
  return Boolean(url) && refused === url;
}

const stopHere = (event: Event) => event.stopPropagation();

/**
 * Leaves what is done over `el` to `el`, which scrolls its own pages where no script sees it. The scroll
 * lock of an open dialog listens on the document and refuses a finger, or a wheel, over whatever it does
 * not find a scroller in: an `<embed>` then stayed at its first page. It is not to hear of these. The
 * page behind stays still, which the lock holds by its style.
 */
function leaveScrolling(el: HTMLElement | null) {
  for (const type of ["touchmove", "wheel"])
    el?.addEventListener(type, stopHere, { passive: true });
}

const neverChanges = () => () => {};

/** `pdfContent`'s component, for the options it was made with. */
export function pdfFile(options: FrameContentOptions) {
  return function PdfFile({ source, className }: ContentProps) {
    const file = fileOf(source);
    const src = useFrameSrc(file, options);
    // Lent the viewer's title bar, it fills the pane edge to edge, the pane
    // being its edge.
    const flush = useContentTitleBar(source) !== undefined;
    // Safari on a phone or a tablet draws the first page alone in an <iframe>, and every page in an
    // <embed>, which scrolls them. Everywhere else the frame is the browser's viewer whole.
    const firstPageOnly = useSyncExternalStore(
      neverChanges,
      isTouchWebKit,
      () => false,
    );
    // An address the app names for the frame is one it answers for, its type with it, and may be one
    // no script can read (a storage bucket's). Any other file is read.
    const named = firstPageOnly && options.src !== undefined;
    const read = usePdfObjectUrl(rawUrlOf(file), firstPageOnly && !named);
    const pages = named ? src : read;
    const refused = useRefused(pages);
    const shared = {
      "data-slot": slotOf("attachment-viewer-pdf"),
      title: file.name,
      "data-content-flush": flush ? "" : undefined,
      className: clsx(partClass("attachment-viewer-pdf"), className),
    };
    if (pages === undefined) return <ContentLoading className={className} />;
    if (pages !== null && !refused) {
      return (
        <embed
          key={pages}
          ref={leaveScrolling}
          {...shared}
          type={PDF}
          src={pages}
        />
      );
    }
    // A frame there draws nothing at all of an object URL, not even the first page.
    if (firstPageOnly && src.startsWith("blob:")) {
      return <DownloadOnlyPane file={file} why={NO_PDF_HERE} />;
    }
    // No sandbox: Chromium's PDF viewer refuses to run in a sandboxed frame.
    return <iframe {...shared} src={src} title={file.name} />;
  };
}

const UNPLAYABLE = "This browser can't play this file.";

/**
 * The name, size, Download and ⤢ over a player in a document; in the viewer the title bar has
 * them. The viewer draws the file bigger, so the name and ⤢ open it there.
 */
function MediaHeader({ file }: { file: FileSource }) {
  const Icon = fileIcon(file);
  const viewer = useAttachmentViewer();
  const canPreview = useCanPreview(file);
  const href = useViewHref(file);
  const download = downloadUrlOf(file);
  const open =
    viewer !== null && canPreview ? () => viewer.show(file) : undefined;
  return (
    <ContentHeader
      icon={<Icon />}
      name={
        <ContentName href={href} onOpen={open}>
          {file.name}
        </ContentName>
      }
      meta={file.size === undefined ? undefined : formatSize(file.size)}
    >
      {download !== undefined && (
        <ContentDownload name={file.name} href={download} />
      )}
      {open !== undefined && <ContentOpen href={href} onOpen={open} />}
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
      <div
        data-slot={slotOf("attachment-viewer-pending")}
        className={partClass("attachment-viewer-pending")}
      >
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
      <p
        data-slot={slotOf("attachment-viewer-unplayable")}
        className={partClass("attachment-viewer-unplayable")}
      >
        {UNPLAYABLE}
      </p>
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
      className={clsx(
        placement === "viewer" && partClass("attachment-viewer-video"),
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
      className={clsx(
        placement === "viewer" && partClass("attachment-viewer-audio"),
        className,
      )}
    />
  );
}
