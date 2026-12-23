import "#base/markdown.css";
import "#look/markdown.css";
import { slotOf } from "@orz/ui/names";
import { type Dimensions, isImageFile } from "@orz/ui-content";
import {
  AttachmentLink,
  type ComparePair,
  DeletedAttachmentMark,
  type FileSource,
  MissingAttachmentMark,
  PendingAttachmentMark,
  useViewerCompare,
} from "@orz/ui-content/attachment";
import {
  type CompareSide,
  DEFAULT_COMPARE_LABELS,
  MediaCompare,
} from "@orz/ui-content/compare";
import { clsx } from "clsx";
import { type SyntheticEvent, useCallback, useRef, useState } from "react";
import {
  isPairImage,
  pairLabel,
  rehypeImagePairs,
} from "./lib/rehype-image-pairs.ts";
import { partClass } from "./names.ts";
import type { MarkdownPlugin } from "./plugin.ts";
import {
  asResolved,
  type FileResolver,
  looked,
  lookupOf,
  type SourceLookup,
} from "./resolver.ts";

const PARAGRAPH = partClass("markdown-paragraph");
const PAIR = partClass("markdown-image-pair");

export type ImagePairsOptions = {
  /**
   * As `FileResolver`'s; without it, each side is drawn from its address as written. A resolved
   * file's `url` is what the comparison draws and its name what the viewer shows; one it marks
   * `deleted` is a side that failed.
   */
  resolve?: FileResolver["resolve"];
  /** As `FileResolver`'s; asked only about the sides `resolve` turned into a file. */
  useSource?: SourceLookup;
};

/** What a side's `<img>` said of the address it loaded: its natural size, or null once it failed. */
type Report = { src: string; size: Dimensions | null };

type Image = { src: string; alt: string };

/** A side as the lookup leaves it: a file to draw, or why there is none yet. */
type Side =
  | { state: "drawn"; file: FileSource }
  | { state: "pending"; file: FileSource }
  /** The lookup found no image: a link to the file it is. */
  | { state: "file"; file: FileSource }
  | { state: "missing"; name: string }
  | { state: "deleted"; name: string };

/** A name that ends in an extension, and so says what its file is. */
const EXTENSION = /\.[a-z0-9]+$/i;

/** Whether a file's name and type leave open what it is: no extension, and no type but a generic one. */
function saysNoKind(file: FileSource): boolean {
  // The type's own answer: a generic one lets the name decide.
  return !EXTENSION.test(file.name) && isImageFile({ ...file, name: "x.png" });
}

/**
 * The test `imagePairs` puts to each address of a pair, for the same options: false for one
 * `resolve` turns into text or a file that is no image, which is then drawn as anywhere else in a
 * document. An address `resolve` leaves alone is an image, as Markdown writes it, and so is a file
 * whose name and type say nothing of its kind while there is a `useSource` to say it later. It is
 * what `@orz/ui-codemirror`'s `MarkdownEditor` takes as `isImage`, so the editor marks and offers
 * the pairs the reader gets.
 */
export function pairableImage({
  resolve,
  useSource,
}: ImagePairsOptions = {}): (src: string) => boolean {
  return (src) => {
    const source = resolve?.(src) ?? null;
    if (source === null) return true;
    if (source.kind !== "file") return false;
    return (
      isImageFile(source) || (useSource !== undefined && saysNoKind(source))
    );
  };
}

/**
 * Draws a paragraph that is exactly two images with an arrow between them, `![v1](a.png) →
 * ![v2](b.png)` (or `->`), as one `MediaCompare`, its sides tagged by the two alts, or Before and
 * After where an alt is empty or only the file's name. Within an `AttachmentViewerProvider` a
 * click on either picture opens the pair in the viewer, paging through every comparison below
 * the provider, in document order. Anywhere else in a sentence, the images stay images.
 *
 * Two files that are not both images are no pair (`pairableImage`): the paragraph is left to the
 * plugins beside this one, `markdownEmbeds` for one, arrow and all. `resolve` alone decides it, so
 * an answer arriving never turns the paragraph from one into the other.
 *
 * With `useSource`, a side waits for its lookup under its tag as a `PendingAttachmentMark`, which
 * fades in only once the wait is long enough to notice, then draws the file the app found, or
 * fails with a `MissingAttachmentMark` or a `DeletedAttachmentMark`, or is an `AttachmentLink`
 * when the file turns out to be no image. The tags are the alts' and
 * `resolve`'s names alone, so they hold still when the answer comes.
 *
 * A side whose file has `dimensions` holds its box from the start, and with both the modes and the
 * viewer wait for neither picture.
 *
 * Put it before `markdownEmbeds` or after it, as you like: the embeds plugin leaves a pair alone.
 * Returns a new plugin on every call, so memoise the call along with the rest of the plugin list.
 */
export function imagePairs({
  resolve,
  useSource,
}: ImagePairsOptions = {}): MarkdownPlugin {
  const useLookup = lookupOf(useSource);

  function ImagePair({
    before,
    after,
    className,
  }: {
    before: Image;
    after: Image;
    className?: string;
  }) {
    const beforeFile = resolvedFile(before, resolve);
    const afterFile = resolvedFile(after, resolve);
    // Which sides have a file to look up decides which of them call the
    // lookup's hooks. Keyed by it, so text that turns a side into a file
    // mounts the pair afresh rather than call hooks it did not call before,
    // as an address edited to another image reloads it.
    return (
      <LookedUpPair
        key={`${beforeFile !== null}:${afterFile !== null}`}
        before={before}
        after={after}
        beforeFile={beforeFile}
        afterFile={afterFile}
        className={className}
      />
    );
  }

  function LookedUpPair({
    before,
    after,
    beforeFile,
    afterFile,
    className,
  }: {
    before: Image;
    after: Image;
    beforeFile: FileSource | null;
    afterFile: FileSource | null;
    className?: string;
  }) {
    // Fixed for this mount by ImagePair's key.
    const lookBefore = beforeFile === null ? asResolved : useLookup;
    const lookAfter = afterFile === null ? asResolved : useLookup;
    const beforeAnswer = lookBefore(
      before.src,
      beforeFile ?? addressFile(before),
    );
    const afterAnswer = lookAfter(after.src, afterFile ?? addressFile(after));
    const beforeSide = sideOf(before, beforeFile, beforeAnswer);
    const afterSide = sideOf(after, afterFile, afterAnswer);

    const [beforeReport, setBeforeReport] = useState<Report>();
    const [afterReport, setAfterReport] = useState<Report>();
    const beforeSize = sizeOf(beforeSide, beforeReport);
    const afterSize = sizeOf(afterSide, afterReport);
    // Named by `resolve` rather than by the lookup, so a tag and the header
    // hold still when the answer comes.
    const names = {
      before: (beforeFile ?? addressFile(before)).name,
      after: (afterFile ?? addressFile(after)).name,
    };
    const labels = {
      before: pairLabel(
        before.alt,
        before.src,
        DEFAULT_COMPARE_LABELS.before,
        names.before,
      ),
      after: pairLabel(
        after.alt,
        after.src,
        DEFAULT_COMPARE_LABELS.after,
        names.after,
      ),
    };
    const pair: ComparePair | null =
      beforeSide.state !== "drawn" ||
      afterSide.state !== "drawn" ||
      beforeSize.failed ||
      afterSize.failed ||
      beforeSize.size === null ||
      afterSize.size === null
        ? null
        : {
            before: {
              label: labels.before,
              size: beforeSize.size,
              file: beforeSide.file,
            },
            after: {
              label: labels.after,
              size: afterSize.size,
              file: afterSide.file,
            },
          };

    const anchor = useRef<HTMLDivElement>(null);
    const open = useViewerCompare(pair, anchor);

    const side = (
      label: string,
      image: Image,
      drawn: Side,
      { size, loading, failed }: SideSize,
      onReport: (report: Report) => void,
    ): CompareSide => {
      switch (drawn.state) {
        case "pending":
          // Waiting, not failed: the box stays open for the picture.
          return {
            label,
            size,
            loading,
            content:
              size === null ? (
                <PendingAttachmentMark file={drawn.file} />
              ) : null,
          };
        case "file":
          return {
            label,
            size: null,
            failed: true,
            content: <AttachmentLink file={drawn.file} />,
          };
        case "missing":
          return {
            label,
            size: null,
            failed: true,
            content: <MissingAttachmentMark name={drawn.name} />,
          };
        case "deleted":
          return {
            label,
            size: null,
            failed: true,
            content: <DeletedAttachmentMark name={drawn.name} />,
          };
        case "drawn":
          return {
            label,
            size,
            loading,
            failed,
            content: (
              <PairImage
                src={drawn.file.url ?? image.src}
                alt={image.alt}
                held={loading || failed ? size : null}
                onReport={onReport}
              />
            ),
          };
      }
    };

    return (
      <div
        ref={anchor}
        data-slot={slotOf("markdown-image-pair")}
        className={PAIR}
      >
        <MediaCompare
          before={side(
            labels.before,
            before,
            beforeSide,
            beforeSize,
            setBeforeReport,
          )}
          after={side(
            labels.after,
            after,
            afterSide,
            afterSize,
            setAfterReport,
          )}
          // Named as the viewer names a pair.
          title={
            names.before === names.after
              ? names.after
              : `${names.before} → ${names.after}`
          }
          onOpen={open}
          className={className}
        />
      </div>
    );
  }

  return {
    name: "image-pairs",
    rehypePlugins: [
      [rehypeImagePairs, { isImage: pairableImage({ resolve, useSource }) }],
    ],
    components: {
      img: function PairedImage({ Next, node, ...props }) {
        if (!isPairImage(node) || node === undefined) {
          return <Next node={node} {...props} />;
        }
        return (
          <ImagePair
            before={{
              src: String(node.properties.dataPairBeforeSrc ?? ""),
              alt: String(node.properties.dataPairBeforeAlt ?? ""),
            }}
            after={{ src: props.src ?? "", alt: props.alt ?? "" }}
            className={props.className}
          />
        );
      },
      // A comparison is block content, which a <p> cannot hold: the paragraph
      // becomes a <div> with its typography, keeping its props (a source-line
      // stamp, a decoration class).
      p: function PairParagraph({ Next, node, ...props }) {
        const holdsPair = (node?.children ?? []).some(
          (child) => child.type === "element" && isPairImage(child),
        );
        if (!holdsPair) return <Next node={node} {...props} />;
        const { children, className, ...rest } = props;
        return (
          <div
            data-slot={slotOf("markdown-paragraph")}
            {...rest}
            className={clsx(PARAGRAPH, className)}
          >
            {children}
          </div>
        );
      },
    },
  };
}

/** The file `resolve` turns a side's address into, or null when it names none. */
function resolvedFile(
  image: Image,
  resolve: ImagePairsOptions["resolve"],
): FileSource | null {
  const source = resolve?.(image.src) ?? null;
  return source?.kind === "file" ? withUrl(source, image) : null;
}

/** A side drawn from its address as written. */
function addressFile(image: Image): FileSource {
  return { kind: "file", name: nameOf(image), url: image.src };
}

/** What the viewer needs of a side: its address, and a name to show and download it by. */
function withUrl(file: FileSource, image: Image): FileSource {
  return file.url === undefined ? { ...file, url: image.src } : file;
}

/** Where a side stands, from `resolve`'s file and the lookup's answer about it. */
function sideOf(
  image: Image,
  resolved: FileSource | null,
  answer: ReturnType<SourceLookup>,
): Side {
  if (resolved === null) return { state: "drawn", file: addressFile(image) };
  const look = looked(answer, resolved);
  switch (look.state) {
    case "pending":
      return { state: "pending", file: look.source };
    case "missing":
      return { state: "missing", name: resolved.name };
    case "deleted":
      return { state: "deleted", name: look.source.name };
    case "found": {
      // Text has no address of its own; the file it was resolved from does.
      const file = look.source.kind === "file" ? look.source : resolved;
      return {
        state: look.source === file && isImageFile(file) ? "drawn" : "file",
        file: withUrl(file, image),
      };
    }
  }
}

type SideSize = { size: Dimensions | null; loading: boolean; failed: boolean };

/** How large to draw a side, from what the app knows of its file and what its `<img>` reported. */
function sizeOf(side: Side, report: Report | undefined): SideSize {
  if (side.state !== "drawn" && side.state !== "pending") {
    return { size: null, loading: false, failed: true };
  }
  const known = side.file.dimensions ?? null;
  const now =
    side.state === "drawn" && report?.src === side.file.url
      ? report
      : undefined;
  if (now === undefined) {
    // An address edited to another image keeps the last one's box until the
    // new one says its size.
    const size = known ?? report?.size ?? null;
    return { size, loading: known !== null, failed: false };
  }
  return {
    size: now.size ?? known,
    loading: false,
    failed: now.size === null,
  };
}

function nameOf(image: Image): string {
  try {
    const last = new URL(image.src, "http://x").pathname.split("/").pop();
    if (last) return decodeURIComponent(last);
  } catch {
    // An address that does not parse, or a segment that does not decode, is
    // named by its alt instead.
  }
  return image.alt || "image";
}

/** A side's `<img>`, reporting its natural size once it has one, or null when it fails. */
function PairImage({
  src,
  alt,
  held,
  onReport,
}: {
  src: string;
  alt: string;
  /** The size its box is held at while there is no picture in it. */
  held: Dimensions | null;
  onReport(report: Report): void;
}) {
  const report = useCallback(
    (img: HTMLImageElement) =>
      onReport({
        src,
        size: { width: img.naturalWidth, height: img.naturalHeight },
      }),
    [src, onReport],
  );
  // An image cached, or rendered on the server, can finish or fail before
  // React listens for it.
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img?.complete) return;
      if (img.naturalWidth > 0) report(img);
      else img.decode().catch(() => onReport({ src, size: null }));
    },
    [src, report, onReport],
  );
  return (
    <img
      ref={ref}
      {...(held === null ? undefined : { ...held, loading: "lazy" })}
      src={src}
      alt={alt}
      draggable={false}
      onLoad={(e: SyntheticEvent<HTMLImageElement>) => report(e.currentTarget)}
      onError={() => onReport({ src, size: null })}
    />
  );
}
