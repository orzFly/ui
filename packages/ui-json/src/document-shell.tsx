import { Button } from "@orz/ui/components/button";
import { cn } from "@orz/ui/lib/utils";
import {
  ContentLoading,
  type ContentRendererProps,
  type ContentSource,
  ContentTitleBarControls,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  useContentTitleBar,
  useContentTitleBarSlot,
  useContentView,
  useSourceText,
} from "@orz/ui-content";
import { ContentSourceToggle } from "@orz/ui-content/attachment";
import {
  type ComponentType,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { importOnce } from "./import-once.ts";
import type { TreeDocumentProps } from "./loaded-document.tsx";
import type { ParseJsonResult } from "./parse.ts";
import { WarningStrip } from "./warning-strip.tsx";

export type FileSource = Extract<ContentSource, { kind: "file" }>;

export type DocumentParse = (text: string) => ParseJsonResult;

export type DocumentContentProps = ContentRendererProps & {
  source: FileSource;
  /**
   * Resolves to the parser, asked for the first time the tree shows. Kept by reference: a new
   * function loads again, and a new parser parses again.
   */
  load: () => Promise<DocumentParse>;
  /** The format's name in the parse error: "Not valid YAML: …". */
  format: string;
  /** Past this a file has no tree, by its size or, unknown, by its text's length. */
  maxBytes: number;
};

// The tree and the view under it are only reached through this import, so a
// bundler splits them off this chunk: a card that shows the file's text, as
// it opens, fetches none of it until the reader asks for the tree.
const loadTree = importOnce(() => import("./loaded-document.tsx"));

/**
 * A file's text drawn as a `JsonView` tree, or as the text itself through the renderers after
 * this one, switched with Source in the bar a surface lends: in a card it opens as text, in the
 * viewer as a tree. A tree that cannot be drawn (the text does not parse, the reader did not
 * arrive, the text is too long) leaves the text with the reason above it, and no Source. With no
 * bar lent, a document draws the text and the viewer the tree.
 */
export function DocumentContent(props: DocumentContentProps) {
  const { source, placement, className, Next, maxBytes } = props;
  const slot = useContentTitleBar(source);
  // Before the text is read: the text is held and parsed whole before the tree is drawn.
  if (source.size !== undefined && source.size > maxBytes) {
    return <Next source={source} placement={placement} className={className} />;
  }
  if (slot === undefined) {
    if (placement === "document") {
      return (
        <Next source={source} placement={placement} className={className} />
      );
    }
    return <TreeView {...props} slot={undefined} tools={undefined} />;
  }
  return <DocumentViews {...props} slot={slot} />;
}

function DocumentViews(
  props: DocumentContentProps & { slot: ContentTitleBarSlot },
) {
  const { source, placement, className, Next, slot } = props;
  const [failed, setFailed] = useState(false);
  const { view, setView, switchable } = useContentView(source, {
    initial: placement === "document" ? "source" : "rendered",
    rendered: !failed,
  });
  // The tree's tools, lent here so that they stand ahead of Source in one
  // place: lent to the bar itself, they would come back after it each time
  // the tree does.
  const tools = useContentTitleBarSlot();
  return (
    <>
      <ContentTitleBarControls slot={slot}>
        <ContentTitleBarOutlet slot={tools} />
        {switchable && (
          <ContentSourceToggle
            on={view === "source"}
            onToggle={() => setView(view === "source" ? "rendered" : "source")}
          />
        )}
      </ContentTitleBarControls>
      {/* A tree that failed stays mounted under its reason, so that its
          Retry can bring it back. */}
      {view === "rendered" || failed ? (
        <TreeView {...props} tools={tools} onFailed={setFailed} />
      ) : (
        <Next source={source} placement={placement} className={className} />
      )}
    </>
  );
}

type Loaded =
  | { status: "loading" }
  | {
      status: "ready";
      Tree: ComponentType<TreeDocumentProps>;
      parse: DocumentParse;
    }
  | { status: "error"; error: Error; retrying: boolean };

/** The tree's view and the format's reader, fetched together; Retry fetches them again. */
function useReader(load: () => Promise<DocumentParse>) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{
    load: () => Promise<DocumentParse>;
    attempt: number;
    loaded: Loaded;
  }>();
  useEffect(() => {
    let live = true;
    Promise.all([loadTree(), load()]).then(
      ([{ TreeDocument }, parse]) => {
        if (live) {
          setSettled({
            load,
            attempt,
            loaded: { status: "ready", Tree: TreeDocument, parse },
          });
        }
      },
      (error: unknown) => {
        if (!live) return;
        setSettled({
          load,
          attempt,
          loaded: {
            status: "error",
            error: error instanceof Error ? error : new Error(String(error)),
            retrying: false,
          },
        });
      },
    );
    return () => {
      live = false;
    };
  }, [load, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  let loaded: Loaded = { status: "loading" };
  if (settled?.load === load) {
    if (settled.attempt === attempt) loaded = settled.loaded;
    // The failure stays, its Retry disabled, until the next attempt settles.
    else if (settled.loaded.status === "error") {
      loaded = { ...settled.loaded, retrying: true };
    }
  }
  return { loaded, retry };
}

/**
 * The tree, or, where it cannot be drawn, the text under the reason, telling `onFailed` which.
 * A text that failed to load is the renderers' after this one to report, with their retry; the
 * tree is not called failed for it.
 */
function TreeView({
  source,
  placement,
  className,
  Next,
  load,
  format,
  maxBytes,
  slot,
  tools,
  onFailed,
}: DocumentContentProps & {
  slot: ContentTitleBarSlot | undefined;
  tools: ContentTitleBarSlot | undefined;
  onFailed?: (failed: boolean) => void;
}) {
  const text = useSourceText(source);
  const { loaded, retry } = useReader(load);
  const tooLarge = text.status === "ready" && text.text.length > maxBytes;
  const parse = loaded.status === "ready" ? loaded.parse : undefined;
  const parsed = useMemo(
    () =>
      text.status === "ready" && !tooLarge && parse
        ? parse(text.text)
        : undefined,
    [text.status, text.text, tooLarge, parse],
  );
  let reason: ReactNode = null;
  if (tooLarge) {
    reason = <WarningStrip className="border-b-0">{TOO_LARGE}</WarningStrip>;
  } else if (text.status === "ready" && loaded.status === "error") {
    reason = (
      <WarningStrip
        className="border-b-0"
        action={
          <Button
            size="xs"
            variant="outline"
            disabled={loaded.retrying}
            onClick={retry}
          >
            Retry
          </Button>
        }
      >
        Couldn't load the {format} reader: {loaded.error.message}
      </WarningStrip>
    );
  } else if (parsed !== undefined && !parsed.ok) {
    const { message, line, column } = parsed.error;
    // Reading again would fail the same way, so there is no retry.
    reason = (
      <WarningStrip className="border-b-0">
        Not valid {format}: {message} at line {line}, column {column}
      </WarningStrip>
    );
  }
  const failed = reason !== null;
  // Before paint, so that Source never shows over a tree that is not there.
  useLayoutEffect(() => {
    onFailed?.(failed);
  }, [failed, onFailed]);

  if (
    text.status === "loading" ||
    (text.status === "ready" && !tooLarge && loaded.status === "loading")
  ) {
    return <ContentLoading className={className} />;
  }
  if (text.status === "error") {
    return <Next source={source} placement={placement} className={className} />;
  }
  // Lent a bar, the surface frames the tree and holds its commands: the view
  // draws neither, and fills the surface to its edges. So does the text drawn
  // as code below a reason it is not a tree; in the viewer that one takes the
  // pane's height whole, the code scrolling in what the reason leaves.
  const flush = slot !== undefined ? "" : undefined;
  const shared = flush !== undefined && placement === "viewer";
  if (reason !== null) {
    // The text still shows, as code, below the reason it is not a tree.
    return (
      <div
        data-slot="json-view-as-text"
        data-content-flush={flush}
        className={cn(shared && SHARED_PANE, className)}
      >
        {reason}
        <Next
          source={source}
          placement={placement}
          className={shared ? REST_OF_PANE : undefined}
        />
      </div>
    );
  }
  if (parsed === undefined || !parsed.ok || loaded.status !== "ready") {
    return <ContentLoading className={className} />;
  }
  const { Tree } = loaded;
  return (
    <Tree
      source={source}
      placement={placement}
      className={className}
      document={parsed.document}
      text={text.text}
      slot={slot}
      tools={tools}
    />
  );
}

const TOO_LARGE = "Too large to show as a tree.";

/** The pane's height, shared by a reason the text is no tree and the code below it. */
const SHARED_PANE = "flex h-(--attachment-pane-height) flex-col";
/**
 * The code's part of it: what the reason leaves, handed down as the pane's height. A container's
 * height, since the code's cap is a percentage of nothing through the wrappers between.
 */
const REST_OF_PANE =
  "min-h-0 flex-1 [container-type:size] [--attachment-pane-height:100cqh]";
