import "#base/attachment-viewer.css";
import "#look/attachment-viewer.css";
import "#base/zoom-canvas.css";
import "#look/zoom-canvas.css";
import { isPlainClick } from "@orz/ui/lib/link";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import {
  type FileLike,
  isAudioFile,
  isHtmlFile,
  isImageFile,
  isPdfFile,
  isVideoFile,
} from "../file-kind.ts";
import { partClass } from "../names.ts";
import { useContentTitleBar } from "../title-bar.tsx";
import type {
  ContentProps,
  ContentRenderer,
  ContentSource,
  Placement,
} from "../types.ts";
import { ImageCanvas } from "./image-canvas.tsx";
import { ImagePlace } from "./image-place.tsx";
import { PendingAttachmentMark } from "./marks.tsx";
import {
  type FrameContentOptions,
  fileOf,
  type HtmlContentOptions,
} from "./media-source.ts";
import { useAttachmentViewer, useViewHref } from "./viewer.tsx";
import { useViewerImage } from "./viewer-image.ts";

export type {
  FrameContentOptions,
  HtmlContentOptions,
} from "./media-source.ts";

function acceptsFile(
  kind: (file: FileLike) => boolean,
  placements: readonly Placement[],
) {
  return (source: ContentSource, placement: Placement) =>
    source.kind === "file" &&
    source.url !== undefined &&
    placements.includes(placement) &&
    kind(source);
}

const BOTH: readonly Placement[] = ["document", "viewer"];
const VIEWER: readonly Placement[] = ["viewer"];

/**
 * Images, in either placement. In a document, under an attachment viewer,
 * the image is a link to the file whose plain click opens the viewer; outside
 * one it is a plain image. In a document its alt is the source's `alt`, else
 * the file's name, which also stands in for an empty `alt` where the image is
 * the link. A source with `dimensions` holds its place there until it arrives,
 * and loads once scrolled near (`ImagePlace`). In the viewer it zooms and pans,
 * with its controls in the viewer's title bar.
 */
export function imageContent(): ContentRenderer {
  function ImageFile({ source, placement, className }: ContentProps) {
    const file = fileOf(source);
    const viewer = useAttachmentViewer();
    const viewHref = useViewHref(file);
    const viewerImage = useViewerImage();
    const titleBar = useContentTitleBar(source);
    // Loading the address before the app has looked it up would flash a
    // broken picture for a deleted file, and follow a redirect for an alias.
    if (
      file.pending &&
      (placement === "viewer" || file.dimensions === undefined)
    ) {
      return <PendingAttachmentMark file={file} className={className} />;
    }
    if (
      placement === "viewer" &&
      viewerImage !== null &&
      titleBar !== undefined &&
      file.url !== undefined
    ) {
      return (
        <ImageCanvas
          src={file.url}
          alt={file.name}
          toolbar={titleBar}
          look={viewerImage.look}
          onLookChange={viewerImage.setLook}
          className={className}
        />
      );
    }
    if (placement === "viewer") {
      return (
        <img
          data-slot={slotOf("zoom-canvas-still")}
          src={file.url}
          alt={file.name}
          className={clsx(partClass("zoom-canvas-still"), className)}
        />
      );
    }
    // Under a viewer the picture is all the link holds, and names it: an
    // empty alt would leave the link with no name.
    const alt =
      viewer === null ? (file.alt ?? file.name) : file.alt || file.name;
    const picture = (
      <ImagePlace
        src={file.pending ? undefined : file.url}
        dimensions={file.dimensions}
        alt={alt}
      >
        {(placed) => (
          <img
            {...placed}
            data-slot={
              viewer === null
                ? undefined
                : slotOf("attachment-viewer-linked-image")
            }
            src={file.url}
            alt={alt}
            className={
              viewer === null
                ? className
                : clsx(partClass("attachment-viewer-linked-image"), className)
            }
          />
        )}
      </ImagePlace>
    );
    if (viewer === null || file.pending) return picture;
    return (
      // A link to the file, as a thumbnail in `AttachmentList` is: Tab
      // reaches it, a modified click opens the file where the reader asked,
      // and the viewer hands the focus back to it on close (UI-249).
      <a
        data-slot={slotOf("attachment-viewer-image-link")}
        href={viewHref}
        className={partClass("attachment-viewer-image-link")}
        onClick={(e) => {
          if (!isPlainClick(e)) return;
          e.preventDefault();
          viewer.show(file);
        }}
      >
        {picture}
      </a>
    );
  }

  return {
    name: "image",
    accepts: acceptsFile(isImageFile, BOTH),
    display: "inline",
    Component: ImageFile,
  };
}

/**
 * HTML files, as the page in a frame sandboxed to `allow-scripts` unless `sandbox` says otherwise,
 * or as their source, drawn by the renderers after this one (`codeContent`) and switched to with
 * Source in the bar the surface lends. In the viewer the frame fills the pane. In an
 * `attachmentCard` it is as tall as the card's cut, so the card draws no bar under it, and loads
 * once scrolled near; the page shows whatever its size, and only its source waits on the card's
 * limits (`ContentTextGate`). In a document with no card around, the file is its source. The frame
 * is fetched the first time it draws.
 */
export function htmlContent(options: HtmlContentOptions = {}): ContentRenderer {
  return {
    name: "html",
    accepts: acceptsFile(isHtmlFile, BOTH),
    display: "block",
    loadComponent: () =>
      import("./media-content-view.tsx").then((view) => view.htmlFile(options)),
  };
}

/**
 * PDFs, in the browser's own viewer. Not offered in documents. On an iPhone or an iPad, whose
 * frames show the first page alone, it is an `<embed>`, where the page's policy lets one in
 * (`object-src`): of the address `src` gives, whose type the server has to fix, or, without `src`,
 * of the file's bytes, read first. The frame is fetched the first time it draws.
 */
export function pdfContent(options: FrameContentOptions = {}): ContentRenderer {
  return {
    name: "pdf",
    accepts: acceptsFile(isPdfFile, VIEWER),
    display: "block",
    loadComponent: () =>
      import("./media-content-view.tsx").then((view) => view.pdfFile(options)),
  };
}

/**
 * Video under the shared control bar, in either placement. The player is fetched the first time
 * it draws.
 */
export function videoContent(): ContentRenderer {
  return {
    name: "video",
    accepts: acceptsFile(isVideoFile, BOTH),
    display: "block",
    loadComponent: () =>
      import("./media-content-view.tsx").then((view) => view.VideoFile),
  };
}

/**
 * Audio under the shared control bar, in either placement. The player is fetched the first time
 * it draws.
 */
export function audioContent(): ContentRenderer {
  return {
    name: "audio",
    accepts: acceptsFile(isAudioFile, BOTH),
    display: "block",
    loadComponent: () =>
      import("./media-content-view.tsx").then((view) => view.AudioFile),
  };
}
