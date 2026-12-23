import "#base/markdown.css";
import "#look/markdown.css";
import { Button } from "@orz/ui/components/button";
import { slotOf } from "@orz/ui/names";
import {
  ContentFallback,
  ContentLoading,
  type ContentProps,
  type ContentRenderer,
  type ContentSource,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  formatSize,
  isMarkdownFile,
  useContentDepth,
  useContentMaxDepth,
  useContentTitleBar,
  useContentView,
  useSourceText,
} from "@orz/ui-content";
import {
  ContentSourceToggle,
  DocumentCard,
  fileIcon,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import { type ComponentType, useContext } from "react";
import { Markdown, MarkdownPluginsContext } from "./markdown.tsx";
import { partClass } from "./names.ts";
import type { MarkdownPlugin } from "./plugin.ts";

const SOURCE = partClass("markdown-source");
const SOURCE_NOTE = partClass("markdown-source-note");
const SOURCE_CODE = partClass("markdown-source-code");

export type MarkdownContentOptions = {
  /**
   * Plugins for a document drawn outside any `<Markdown>`, such as in a viewer. Inside one, the
   * enclosing document's plugins win, so an embed is drawn the way its host is, without those the
   * host marks `inherited: false`.
   */
  plugins?: readonly MarkdownPlugin[];
  /**
   * How many embedded documents deep a document still renders in `"document"` placement; past it,
   * the document is a link. Defaults to the provider's `maxDepth`, else 1: a document inside a
   * document shows its own documents as links, which is what stops a document that embeds itself.
   */
  maxDepth?: number;
};

const NOTHING: ContentSource = { kind: "inline", text: "" };

/**
 * Past this a markdown file opens as its source, and renders on request. Highlighting can move
 * off the main thread, react-markdown's tree cannot: 64 KiB of dense markdown blocked the tab for
 * 1.0 s and 256 KiB for 3.4 s. Counted in characters, since the text is already decoded by then.
 */
export const MARKDOWN_RENDER_MAX_CHARS = 128 * 1024;

type DocumentProps = ContentProps & {
  text: string;
  plugins: readonly MarkdownPlugin[] | undefined;
  Next: ComponentType<ContentProps>;
};

/**
 * Rendered, or the markdown as written, drawn by the renderers after this one (`codeContent`). A
 * large one opens as written, unless the surface opened it rendered. Source and Copy go into the
 * title bar the surface lends (a viewer, an embed card); a large document with none is framed as a
 * card of its own, which lends them its header.
 */
function MarkdownDocument(props: DocumentProps) {
  const { source, text, className } = props;
  const titleBar = useContentTitleBar(source);
  const large = text.length > MARKDOWN_RENDER_MAX_CHARS;
  const { view, setView } = useContentView(source, {
    initial: large ? "source" : "rendered",
    rendered: true,
  });
  const showSource = view === "source";
  const onToggle = () => setView(showSource ? "rendered" : "source");
  // A document drawn in another one's flow, with no surface of its own,
  // needs no bar, unless it opens as written: then it is framed as a card of
  // its own, for the toggle back.
  if (titleBar === undefined && large && source.kind === "file") {
    return (
      <DocumentCard
        name={source.name}
        icon={fileIcon(source)}
        meta={source.size === undefined ? undefined : formatSize(source.size)}
        titleBarFor={source}
        lines={showSource ? lineCount(text) : undefined}
        className={className}
      >
        <DocumentView
          {...props}
          className={undefined}
          showSource={showSource}
          onToggle={onToggle}
        />
      </DocumentCard>
    );
  }
  return (
    <DocumentView {...props} showSource={showSource} onToggle={onToggle} />
  );
}

/** Lines as the code view numbers them, which leaves out a final newline's empty one. */
function lineCount(text: string): number {
  return text.replace(/\r?\n$/, "").split("\n").length;
}

/** The document rendered or as written, with Source and Copy in the title bar it is lent. */
function DocumentView({
  source,
  placement,
  className,
  text,
  plugins,
  Next,
  showSource,
  onToggle,
}: DocumentProps & { showSource: boolean; onToggle: () => void }) {
  const titleBar = useContentTitleBar(source);
  const large = text.length > MARKDOWN_RENDER_MAX_CHARS;
  const fill = large && placement === "viewer";
  return (
    <>
      {titleBar !== undefined && (
        <>
          <ContentTitleBarControls slot={titleBar}>
            <ContentSourceToggle on={showSource} onToggle={onToggle} />
          </ContentTitleBarControls>
          {/* In either view; the code view lends its own Copy of the same
              text, which takes this one's place while it shows. */}
          <ContentTitleBarCopy slot={titleBar} text={text} />
        </>
      )}
      {showSource ? (
        // Edge to edge, as a code file is in the same surface; only the
        // note keeps an inset, the title bar's where the surface hands one
        // down.
        <div
          data-slot={slotOf("markdown-source")}
          data-content-flush=""
          data-fill={fill || undefined}
          className={clsx(SOURCE, className)}
        >
          {large && (
            <p
              data-slot={slotOf("markdown-source-note")}
              className={SOURCE_NOTE}
            >
              Too large to render automatically.
            </p>
          )}
          {fill ? (
            <div
              data-slot={slotOf("markdown-source-code")}
              className={SOURCE_CODE}
            >
              <Next source={source} placement={placement} />
            </div>
          ) : (
            <Next source={source} placement={placement} />
          )}
        </div>
      ) : (
        <Markdown plugins={plugins} className={className}>
          {text}
        </Markdown>
      )}
    </>
  );
}

/**
 * The registry entry for markdown files, in either placement. Register it ahead of any renderer
 * that takes every text file, since the first renderer that accepts wins; that renderer draws the
 * file's source when the reader toggles to it, and a file over `MARKDOWN_RENDER_MAX_CHARS` opens
 * that way. Embedded in a `<Markdown>`, a document's headings start a level below its host's.
 *
 * Returns a new renderer on every call, so call it once, where the renderer list is built.
 */
export function markdownContent(
  options: MarkdownContentOptions = {},
): ContentRenderer {
  function MarkdownFile({
    source,
    placement,
    className,
    Next,
  }: ContentProps & { Next: ComponentType<ContentProps> }) {
    const depth = useContentDepth();
    const providerMaxDepth = useContentMaxDepth();
    const hostPlugins = useContext(MarkdownPluginsContext);
    const maxDepth = options.maxDepth ?? providerMaxDepth ?? 1;
    // A viewer is never limited: it is what a reader opens on purpose.
    const limited = placement === "document" && depth > maxDepth;
    // A document past the limit is drawn as a link, so nothing is loaded for it.
    const text = useSourceText(limited ? NOTHING : source);
    if (limited) {
      return (
        <ContentFallback
          source={source}
          placement={placement}
          className={className}
        />
      );
    }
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
    return (
      <MarkdownDocument
        source={source}
        placement={placement}
        className={className}
        text={text.text}
        plugins={hostPlugins ?? options.plugins}
        Next={Next}
      />
    );
  }

  return {
    name: "markdown",
    accepts: (source) => source.kind === "file" && isMarkdownFile(source),
    display: "block",
    Component: MarkdownFile,
  };
}
