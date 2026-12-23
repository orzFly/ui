import {
  type ComponentType,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  formatSize,
  isHtmlFile,
  isJsonFile,
  isMailFile,
  isMarkdownFile,
  isMermaidFile,
  isPatchFile,
  isTextEmbed,
  isTomlFile,
  isYamlFile,
  LONG_TEXT_BYTES,
  textPreviewGate,
} from "../file-kind.ts";
import { downloadUrlOf } from "../file-url.ts";
import { useContentDepth, useContentMaxDepth } from "../registry.tsx";
import { useContentTitleBar } from "../title-bar.tsx";
import type { ContentProps, ContentRenderer } from "../types.ts";
import { DocumentCard, type DocumentCardWait } from "./document-card.tsx";
import { AttachmentLink } from "./link.tsx";
import { TextGatePanel, TextGateScopeProvider } from "./text-gate.tsx";
import {
  type FileSource,
  useAttachmentViewer,
  useCanPreview,
  useViewHref,
} from "./viewer.tsx";

export type AttachmentCardOptions = {
  /**
   * Text files above this wait for "Preview anyway", and the renderer then draws them plain.
   * Default 1 MiB. A text file of unknown size waits too, since nothing says it is under this.
   * An HTML page and a mail message are the renderer's to weigh, and wait only for their source
   * view (`ContentTextGate`), by this and `hardMaxBytes`.
   */
  maxBytes?: number;
  /** Text files above this draw a note instead of their contents. Default 10 MiB. */
  hardMaxBytes?: number;
  /**
   * How many embedded files deep a card is still drawn; past it, the file is a link chip.
   * Defaults to the provider's `maxDepth`, else 1, as `markdownContent` counts it, so the two
   * agree on which level turns into a link.
   */
  maxDepth?: number;
};

/**
 * Whether the renderers draw a text file line for line, as code or a log, rather than as what it
 * describes: a rendered document, a diff, a diagram, a page or a message.
 */
function linePerLine(file: FileSource): boolean {
  return (
    !isMarkdownFile(file) &&
    !isPatchFile(file) &&
    !isMermaidFile(file) &&
    !isHtmlFile(file) &&
    !isMailFile(file)
  );
}

/**
 * What the card will hold once the file has come, where that is known while it waits: a view that
 * keeps to the cut's height by itself (a page in its frame, a tree in its box), or a text it cuts.
 */
function waitOf(file: FileSource): DocumentCardWait | undefined {
  if (isHtmlFile(file)) return "view";
  const long =
    file.long ??
    (!isMailFile(file) &&
      !isMermaidFile(file) &&
      (file.size ?? 0) >= LONG_TEXT_BYTES);
  if (!long) return undefined;
  return isJsonFile(file) || isYamlFile(file) || isTomlFile(file)
    ? "view"
    : "cut";
}

const noSubscribe = () => () => {};

/**
 * Hands up the line count of the text the renderer below lends its card to copy: the card does
 * not load the file itself, and the renderer that did knows nothing of the card's bar. Nothing
 * until the text is lent, or for text read only when copied.
 */
function LentLines({
  source,
  onLines,
}: {
  source: FileSource;
  onLines(lines: number | undefined): void;
}) {
  const slot = useContentTitleBar(source);
  const read = () => slot?.copySnapshot();
  const text = useSyncExternalStore(slot?.subscribe ?? noSubscribe, read, read);
  const lines = typeof text === "string" ? text.split("\n").length : undefined;
  useEffect(() => onLines(lines), [lines, onLines]);
  return null;
}

/**
 * Whether the card weighs the file before drawing it, as text: an HTML page shows in its frame
 * whatever its size, and a message has a limit of its own, so their renderers weigh them.
 */
function weighed(file: FileSource): boolean {
  return !isHtmlFile(file) && !isMailFile(file);
}

/**
 * Frames a text file or a mail message embedded in a document: a `DocumentCard` whose body is
 * drawn by the renderers after this one. Register it first, so an embed is framed before anything
 * draws it.
 *
 * Returns a new renderer on every call, so call it once, where the renderer list is built.
 */
export function attachmentCard(
  options: AttachmentCardOptions = {},
): ContentRenderer {
  const limits = { max: options.maxBytes, hardMax: options.hardMaxBytes };

  function AttachmentCard({
    source,
    className,
    Next,
  }: ContentProps & { Next: ComponentType<ContentProps> }) {
    const depth = useContentDepth();
    const providerMaxDepth = useContentMaxDepth();
    const viewer = useAttachmentViewer();
    const canPreview = useCanPreview(source as FileSource);
    const href = useViewHref(source as FileSource);
    const [asked, setAsked] = useState(false);
    const [lines, setLines] = useState<number>();
    // Whether the reader asked for the text in a gate the renderer drew (a
    // page's source), for ⤢ to carry to the viewer. Read at the click.
    const agreed = useRef(false);
    const scope = useMemo(
      () => ({
        max: limits.max,
        hardMax: limits.hardMax,
        onAgreed: (yes: boolean) => {
          agreed.current = yes;
        },
      }),
      [],
    );
    if (source.kind !== "file") return null;
    const maxDepth = options.maxDepth ?? providerMaxDepth ?? 1;
    // A document inside a document card shows its own documents as links,
    // which is what stops a document that embeds itself.
    if (depth > maxDepth) {
      return <AttachmentLink file={source} className={className} />;
    }
    // The frame and name the address gives, while the app looks the file up.
    // The renderer below draws this wait as it draws the wait for the text,
    // so to the reader looking the file up and reading it are one wait.
    if (source.pending) {
      return (
        <DocumentCard
          name={source.name}
          href={href}
          downloadUrl={downloadUrlOf(source)}
          wait={waitOf(source)}
          className={className}
        >
          <Next source={source} placement="document" />
        </DocumentCard>
      );
    }
    const meta =
      source.size === undefined ? undefined : formatSize(source.size);
    const own = weighed(source);
    const gate = !own
      ? "auto"
      : source.size === undefined
        ? "unknown"
        : textPreviewGate({ ...source, size: source.size }, limits);
    if (gate === "refuse" || (gate !== "auto" && !asked)) {
      return (
        <DocumentCard
          name={source.name}
          meta={meta}
          href={href}
          downloadUrl={downloadUrlOf(source)}
          // Not asked to preview it: the viewer weighs the file by its own
          // limits, as the card did.
          onOpenName={
            viewer !== null && canPreview
              ? () => viewer.show(source)
              : undefined
          }
          className={className}
        >
          <TextGatePanel
            gate={gate}
            placement="document"
            onPreview={() => setAsked(true)}
          />
        </DocumentCard>
      );
    }
    return (
      <DocumentCard
        name={source.name}
        meta={meta}
        href={href}
        downloadUrl={downloadUrlOf(source)}
        titleBarFor={source}
        // Only when the viewer would draw it: a text file of unknown size
        // would open on the download pane.
        onExpand={
          viewer !== null && canPreview
            ? ({ view }) =>
                viewer.show(source, {
                  // The reader is looking at the text already, asked for or
                  // not. A page or a message is past the gate only where its
                  // source showed through one.
                  previewAnyway: own || (view === "source" && agreed.current),
                  view,
                })
            : undefined
        }
        lines={lines}
        wait={waitOf(source)}
        className={className}
      >
        <TextGateScopeProvider value={scope}>
          <Next source={source} placement="document" />
        </TextGateScopeProvider>
        {linePerLine(source) && (
          <LentLines source={source} onLines={setLines} />
        )}
      </DocumentCard>
    );
  }

  return {
    name: "attachment-card",
    accepts: (source, placement) =>
      source.kind === "file" &&
      placement === "document" &&
      (isTextEmbed(source) || isMailFile(source)),
    display: "block",
    Component: AttachmentCard,
  };
}
