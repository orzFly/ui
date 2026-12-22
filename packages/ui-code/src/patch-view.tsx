import { Button } from "@orz/ui/components/button";
import { DropdownMenuItem } from "@orz/ui/components/dropdown-menu";
import { CommandTooltip, ToolbarMenu } from "@orz/ui/components/toolbar";
import { cn } from "@orz/ui/lib/utils";
import {
  type ContentSource,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  type ContentTitleBarSlot,
  type ContentView,
  downloadUrlOf,
  formatSize,
  TEXT_PREVIEW_MAX_BYTES,
  useContentView,
} from "@orz/ui-content";
import {
  ContentSourceToggle,
  type FileSource,
  useAttachmentViewer,
  useCanPreview,
  useContentCollapse,
  useViewerImage,
  useViewHref,
} from "@orz/ui-content/attachment";
import type { CodeViewItem, ParsedPatch } from "@pierre/diffs";
import type { CodeViewHandle } from "@pierre/diffs/react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FileDiffIcon,
  FilesIcon,
  GitCommitHorizontalIcon,
} from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CappedCodeBlock } from "./capped-code-block.tsx";
import {
  LoadingCodeFallback,
  PATCH_HEADER_ROOM,
  PatchFiles,
  parsePatch,
  patchCommitId,
  patchFileId,
} from "./code-block.tsx";
import { FenceFrame, type FenceFrameProps } from "./fence-frame.tsx";
import {
  formatCommitDate,
  type PatchCommit,
  parsePatchCommit,
} from "./patch-commit.ts";
import { type OutlinePatch, outlinePatch } from "./patch-outline.ts";
import { PatchStandIn, type StandInItem } from "./patch-stand-in.tsx";

type Parsed =
  | { kind: "pending" }
  | { kind: "patch"; patches: ParsedPatch[] }
  | { kind: "invalid" }
  // The parser's chunk never arrived (offline): nothing is known about the
  // text, so it is not called invalid.
  | { kind: "unavailable" };

type Stat = { plus: number; minus: number };

/** What the rows and menus around the diffs need of a file, whoever read it off the text. */
type PatchFile = { name: string; prevName?: string };

function Counts({ plus, minus }: Stat) {
  return (
    <span
      data-slot="patch-view-counts"
      className="shrink-0 space-x-1 font-mono text-ui-sm tabular-nums"
    >
      {plus > 0 && (
        <span data-slot="patch-view-added" className="diff-addition-text">
          +{plus}
        </span>
      )}
      {minus > 0 && (
        <span data-slot="patch-view-deleted" className="diff-deletion-text">
          −{minus}
        </span>
      )}
    </span>
  );
}

function fileLabel(file: PatchFile): string {
  return file.prevName !== undefined && file.prevName !== file.name
    ? `${file.prevName} → ${file.name}`
    : file.name;
}

// Opaque, in the colour the diffs are drawn on: the row stays pinned over
// its file's lines as they scroll under it.
const HEADER_ROW = "flex min-w-0 items-center gap-2 bg-background px-3 text-ui";
const HEADER_HEIGHT = { height: "var(--patch-header-height)" };

function CommitHeader({ commit }: { commit: PatchCommit }) {
  const date =
    commit.date === undefined ? undefined : formatCommitDate(commit.date);
  return (
    <div
      data-slot="patch-view-header"
      className={HEADER_ROW}
      style={HEADER_HEIGHT}
    >
      <GitCommitHorizontalIcon
        data-slot="patch-view-commit-icon"
        className="size-4 shrink-0 text-muted-foreground"
      />
      {commit.series !== undefined && (
        <span
          data-slot="patch-view-series"
          className="shrink-0 rounded-chip border px-1.5 text-ui-2xs leading-4 text-muted-foreground tabular-nums"
        >
          {commit.series}
        </span>
      )}
      <span
        data-slot="patch-view-subject"
        className="min-w-0 truncate font-medium"
        title={commit.subject}
      >
        {commit.subject === "" ? "Message" : commit.subject}
      </span>
      <span
        data-slot="patch-view-byline"
        className="ml-auto shrink-0 text-ui-sm text-muted-foreground"
      >
        {commit.author}
        {commit.author && date ? " · " : null}
        {date && <time>{date}</time>}
        {commit.hash !== undefined && (
          <span data-slot="patch-view-hash" className="ml-2 font-mono">
            {commit.hash.slice(0, 7)}
          </span>
        )}
      </span>
    </div>
  );
}

/**
 * Changed lines past which a file's diff starts folded, behind "Load diff". Not a speed
 * limit — a 40,000-line file drew in 0.1 s — but a reading one: a generated
 * file that size buries the files around it.
 */
export const LARGE_DIFF_LINES = 2000;

function FileHeader({
  file,
  stat,
  folded,
  onToggle,
  onLoad,
}: {
  file: PatchFile;
  stat: Stat;
  /** Drawn as this row alone. */
  folded: boolean;
  /** Absent where there is no other file to fold this one away for. */
  onToggle?: () => void;
  /** Present while a large diff is held back. */
  onLoad?: () => void;
}) {
  const label = fileLabel(file);
  const name = folded ? `Expand ${label}` : `Collapse ${label}`;
  return (
    // No marker of its own: the block's already says these are diffs.
    <div
      data-slot="patch-view-header"
      className={cn(HEADER_ROW, onToggle !== undefined && "pl-1.5")}
      style={HEADER_HEIGHT}
    >
      {onToggle !== undefined && (
        <CommandTooltip enabled text={name}>
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            // Ghost draws an expanded button pressed, as for an open menu;
            // this one is expanded whenever its file's diff shows, so only
            // hover and a press draw it.
            className="text-muted-foreground hover:text-foreground aria-expanded:not-hover:border-transparent aria-expanded:not-hover:bg-transparent aria-expanded:not-hover:text-muted-foreground aria-expanded:not-hover:not-active:shadow-none"
            aria-expanded={!folded}
            aria-label={name}
            onClick={onToggle}
          >
            {folded ? <ChevronRightIcon /> : <ChevronDownIcon />}
          </Button>
        </CommandTooltip>
      )}
      <span
        data-slot="patch-view-file-name"
        className="min-w-0 truncate font-mono text-ui-sm"
        title={label}
      >
        {label}
      </span>
      <span
        data-slot="patch-view-file-end"
        className="ml-auto flex shrink-0 items-center gap-2"
      >
        {onLoad !== undefined && (
          <Button type="button" size="xs" variant="outline" onClick={onLoad}>
            Load diff
          </Button>
        )}
        <Counts {...stat} />
      </span>
    </div>
  );
}

type FilesMenuProps = {
  files: PatchFile[];
  stats: Stat[];
  /** Takes the reader to a file; absent where nothing could scroll to one. */
  onJump?: (index: number) => void;
};

/**
 * "3 files +24 −5 ⌄", a menu of the bar it stands in: a row per file, its directory muted ahead of
 * its name, then its counts. In the ⋯ it is a submenu of the same rows.
 */
function FilesMenu({ files, stats, onJump }: FilesMenuProps) {
  const total = stats.reduce(
    (sum, s) => ({ plus: sum.plus + s.plus, minus: sum.minus + s.minus }),
    { plus: 0, minus: 0 },
  );
  return (
    <ToolbarMenu
      icon={<FilesIcon />}
      label={`${files.length} files`}
      value={<Counts {...total} />}
      align="end"
      contentClassName="max-h-[55vh] w-96 max-w-[calc(100vw-2rem)]"
    >
      {files.map((file, index) => {
        // A long path gives up its directories, never the file's own name.
        const slash = file.name.lastIndexOf("/");
        return (
          <DropdownMenuItem
            // Two entries may name one file (a multi-commit patch); the
            // position is what tells them apart.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above
            key={index}
            title={fileLabel(file)}
            disabled={onJump === undefined}
            onSelect={() => onJump?.(index)}
            className="justify-between gap-3"
          >
            <span
              data-slot="patch-view-menu-path"
              className="flex min-w-0 font-mono text-ui-sm"
            >
              <span
                data-slot="patch-view-menu-directory"
                className="min-w-0 truncate text-muted-foreground"
              >
                {file.name.slice(0, slash + 1)}
              </span>
              <span data-slot="patch-view-menu-name" className="shrink-0">
                {file.name.slice(slash + 1)}
              </span>
            </span>
            <Counts {...(stats[index] ?? { plus: 0, minus: 0 })} />
          </DropdownMenuItem>
        );
      })}
    </ToolbarMenu>
  );
}

/** How the diffs' box is capped; see `PatchView`'s `fit`. */
const FIT_CLASS = {
  flow: "max-h-[70vh] overflow-auto",
  // Not --attachment-pane-height: maximized, that is 100%, which resolves
  // against the auto-height wrappers in between to no cap at all, and the
  // view lays out every line. The 3.5rem leaves room for a frame's own bar
  // inside the 75vh pane.
  pane: "max-h-[calc(75vh-3.5rem)] overflow-auto",
  // Any cap past the cut works: the collapse around hides the rest, and its
  // bar shows it all rather than the diffs scrolling. One screen is past the
  // cut, and keeps the view from laying out every line while it is measured.
  clipped: "max-h-screen overflow-hidden",
} as const;

type Fit = keyof typeof FIT_CLASS;

/** The box the diffs are drawn in: the collapse around picks it, where there is one. */
function useFit(fit: Fit): Fit {
  const collapse = useContentCollapse();
  if (collapse === null) return fit;
  return collapse.expanded ? "flow" : "clipped";
}

export type PatchViewProps = {
  /** Names the raw view's highlighting. */
  filename: string;
  text: string;
  /** Line numbers on the raw view, as whole files have them. */
  lineNumbers?: boolean;
  /**
   * Say so when the text is not a patch. A file named .patch promised one; a
   * fence tagged `diff` holding a bare +/- snippet never did.
   */
  invalidNote?: boolean;
  /**
   * The box the diffs, or the text as written, scroll in outside a `ContentCollapse`, which has
   * to be capped for the view to virtualize. `flow` (default): within a document, up to 70vh. `pane`: the attachment
   * viewer, within its 75vh pane. `clipped`: one screen, not scrolled. Inside a collapse the
   * collapse picks: `clipped` while cut or short, since nothing the reader can do would scroll
   * back; `flow` once expanded in place, as choosing a file from the files menu does.
   */
  fit?: Fit;
  /**
   * In a frame of its own, cut a patch taller than 1.5 times the cap behind a bar that opens it
   * in the viewer (in place where there is none). Default true; false keeps the 70vh scroller.
   */
  collapsible?: boolean;
  /**
   * The slot of the title bar around, lent for the controls and the text Copy copies
   * (`useContentTitleBar`). Without one the patch draws a frame of its own.
   */
  titleBar?: ContentTitleBarSlot;
  /** A filename for the patch: the name of the frame it draws, which offers it as a download. */
  title?: string;
  /** A fence's tag as written, which names the frame it draws without a `title`. Default `patch`. */
  lang?: string;
  /**
   * The file the patch was read from. In a frame of its own the file names it, with its size,
   * links to it and is what Download saves, and ⤢ and the cut bar open the file itself in the
   * viewer. It takes the place of `title` and `lang`, which name text written into a document.
   */
  file?: FileSource;
  /**
   * Draw the diffs as they mount. By default a patch is headers and lines in plain text, at its
   * full height, until it is about to scroll into view, as a `CodeBlock` is.
   */
  eager?: boolean;
};

type Drawn = {
  files: PatchFile[];
  stats: Stat[];
  commits: (PatchCommit | null)[];
  messages: (string | null)[];
  large: Set<number>;
};

/** A parsed patch as its outline, whose counts and names are pierre's own. */
function outlineOf(patches: ParsedPatch[]): OutlinePatch[] {
  return patches.map(({ patchMetadata, files }) => ({
    preamble: patchMetadata,
    files: files.map(({ name, prevName, hunks }) => ({
      name,
      prevName,
      plus: hunks.reduce((sum, hunk) => sum + hunk.additionLines, 0),
      minus: hunks.reduce((sum, hunk) => sum + hunk.deletionLines, 0),
      rows: [],
      last: 0,
    })),
  }));
}

function drawnOf(patches: OutlinePatch[]): Drawn {
  const files = patches.flatMap((patch) => patch.files);
  const stats = files.map(({ plus, minus }) => ({ plus, minus }));
  const commits = patches.map((patch) =>
    parsePatchCommit(patch.preamble ?? ""),
  );
  const messages = commits.map((commit) => commit?.body ?? null);
  // A lone file is what the reader opened the patch for.
  const large = new Set<number>();
  if (files.length > 1) {
    stats.forEach((stat, index) => {
      if (stat.plus + stat.minus > LARGE_DIFF_LINES) large.add(index);
    });
  }
  return { files, stats, commits, messages, large };
}

/**
 * The text read at once, to stand in for its diffs until pierre has parsed and drawn it; null for
 * one that is not a patch, and for one over 1 MiB, whose reading would hold the page: it fills
 * its capped box as text too.
 */
function useOutline(text: string): OutlinePatch[] | null {
  return useMemo(
    () => (text.length > TEXT_PREVIEW_MAX_BYTES ? null : outlinePatch(text)),
    [text],
  );
}

type ViewRef = RefObject<CodeViewHandle<undefined, undefined> | null>;

/** A file the reader chose from the files menu, brought to the top once its box can scroll. */
type Jump = { index: number };

/** The files menu while the diffs show, and Source: the way to the text as written. */
function PatchControls({
  drawn,
  fit,
  raw,
  onRaw,
  onJump,
}: {
  drawn: Drawn;
  fit: Fit;
  raw: boolean;
  onRaw: () => void;
  onJump: (index: number) => void;
}) {
  // Read where the controls are drawn: in a card's title bar that is inside
  // the card's collapse, as the diffs are; in the patch's own frame, inside
  // the frame's.
  const collapse = useContentCollapse();
  const box = useFit(fit);
  const { files, stats } = drawn;
  // A cut is lifted to reach a file past it, so that no row is inert; only a
  // box its caller clipped, with no cut to lift, has nowhere to scroll.
  const reachable = collapse !== null || box !== "clipped";
  return (
    <>
      {files.length > 1 && !raw && (
        <FilesMenu
          files={files}
          stats={stats}
          onJump={
            reachable
              ? (index) => {
                  collapse?.expand();
                  onJump(index);
                }
              : undefined
          }
        />
      )}
      <ContentSourceToggle on={raw} onToggle={onRaw} />
    </>
  );
}

/** One diff per file under its commit, in the box `fit` and the collapse around pick. */
function PatchDiffs({
  patches,
  outline,
  drawn,
  fit,
  text,
  collapsed,
  onFold,
  view,
  jump,
  onJumped,
  eager,
}: {
  /** Null until pierre has parsed them. */
  patches: ParsedPatch[] | null;
  /** Null where there is none; the text as written stands in then. */
  outline: OutlinePatch[] | null;
  drawn: Drawn;
  fit: Fit;
  text: string;
  collapsed: ReadonlySet<number>;
  onFold: (index: number, shut: boolean) => void;
  view: ViewRef;
  jump: Jump | null;
  onJumped: () => void;
  eager: boolean;
}) {
  const box = useFit(fit);
  const clipped = box === "clipped";
  // Not while the box is clipped, where a scroll would leave the diffs moved
  // with no way back. Nor on the commit that lifted the cut: the view reads
  // its box's height from a ResizeObserver, which hears the new box only
  // after the next layout, and would clamp the scroll to the clipped one.
  useEffect(() => {
    if (jump === null || clipped) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        view.current?.scrollTo({
          type: "item",
          id: patchFileId(jump.index),
          align: "start",
        });
        onJumped();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [jump, clipped, view, onJumped]);
  const headers = useMemo(() => {
    const rows = new Map<string, ReactNode>();
    drawn.commits.forEach((commit, index) => {
      if (commit !== null) {
        rows.set(patchCommitId(index), <CommitHeader commit={commit} />);
      }
    });
    drawn.files.forEach((file, index) => {
      const shut = collapsed.has(index);
      rows.set(
        patchFileId(index),
        <FileHeader
          file={file}
          stat={drawn.stats[index] ?? { plus: 0, minus: 0 }}
          folded={shut}
          onToggle={
            drawn.files.length > 1
              ? () => {
                  // Folding a file whose top has scrolled above the box would
                  // leave the reader among files further down; bring its
                  // header back to the top, so the next file follows it.
                  // `start` resolves from the item's top, which its own
                  // folding leaves alone.
                  const code = view.current?.getInstance();
                  const top = code?.getTopForItem(patchFileId(index));
                  if (
                    !shut &&
                    !clipped &&
                    code !== undefined &&
                    top !== undefined &&
                    top < code.getScrollTop()
                  ) {
                    view.current?.scrollTo({
                      type: "item",
                      id: patchFileId(index),
                      align: "start",
                    });
                  }
                  onFold(index, !shut);
                }
              : undefined
          }
          onLoad={
            shut && drawn.large.has(index)
              ? () => onFold(index, false)
              : undefined
          }
        />,
      );
    });
    return rows;
  }, [drawn, collapsed, clipped, onFold, view]);
  const items = useMemo(() => {
    if (outline === null) return null;
    let position = 0;
    return outline.flatMap((patch, index): StandInItem[] => {
      const files = patch.files.map(({ rows, last }) => {
        const at = position++;
        const id = patchFileId(at);
        return {
          id,
          header: headers.get(id),
          rows: collapsed.has(at) ? undefined : rows,
          digits: String(last).length,
        };
      });
      const message = drawn.messages[index];
      if (message == null) return files;
      const id = patchCommitId(index);
      return [{ id, header: headers.get(id), message }, ...files];
    });
  }, [outline, headers, collapsed, drawn]);
  return (
    <PatchFiles
      patches={patches}
      standIn={
        items === null ? (
          <LoadingCodeFallback contents={text} className={FIT_CLASS[box]} />
        ) : (
          <PatchStandIn
            items={items}
            className={cn(PATCH_HEADER_ROOM, FIT_CLASS[box])}
          />
        )
      }
      messages={drawn.messages}
      collapsedFiles={collapsed}
      text={text}
      viewRef={view}
      renderHeader={(item: CodeViewItem<undefined>) => headers.get(item.id)}
      className={FIT_CLASS[box]}
      eager={eager}
    />
  );
}

/** A text that is likely no patch while pierre has yet to say so, as it is drawn once it has. */
function PendingPatch({
  text,
  lineNumbers,
  fit,
}: {
  text: string;
  lineNumbers: boolean;
  fit: Fit;
}) {
  return (
    <LoadingCodeFallback
      contents={text.replace(/\r?\n$/, "")}
      lineNumbers={lineNumbers}
      className={FIT_CLASS[useFit(fit)]}
    />
  );
}

/**
 * The text as written, Source's and a text that is not a patch, in the box the diffs take: in a
 * flush pane, which never scrolls, it is its own scroller, and nowhere does it lay out every line.
 */
function RawPatch({
  filename,
  text,
  lineNumbers,
  fit,
}: {
  filename: string;
  text: string;
  lineNumbers: boolean;
  fit: Fit;
}) {
  const box = useFit(fit);
  return (
    <CappedCodeBlock
      filename={filename}
      contents={text}
      lineNumbers={lineNumbers}
      // Also what makes the block take its cap below the plain-text limit.
      offThread
      // Copy is the bar's, the frame's own or the one lent.
      copy={false}
      // Cut, a long numbered line still scrolls sideways, as a file's does.
      capClassName={
        box === "clipped"
          ? "max-h-screen overflow-y-hidden overflow-x-auto"
          : FIT_CLASS[box]
      }
    />
  );
}

/**
 * A unified diff drawn as one diff per file, each commit's subject, author and
 * message above its files. The files menu, Source and Copy are commands of the
 * surface around it: a card or viewer lends a spot in its title bar, and a
 * fence, which has none, gets a frame with a header of its own, and, under an
 * attachment viewer, a way to open the patch there, showing the diffs or the
 * text as the frame does. The header is there from the first frame, while the
 * text is parsed, and its commands join it as they can act. Text that does not
 * parse cleanly stays that text: see `parsePatch` for why a half-parsed patch
 * is never drawn.
 */
export function PatchView(props: PatchViewProps) {
  return <PatchViewOf {...props} />;
}

/**
 * `PatchView` for the source a surface lent `titleBar` for (`of`), whose view the patch starts in
 * and reports there: what `patchContent` draws.
 */
export function PatchViewOf({
  filename,
  text,
  lineNumbers = false,
  invalidNote = false,
  fit = "flow",
  collapsible = true,
  titleBar,
  title,
  lang,
  file,
  eager = false,
  of,
}: PatchViewProps & { of?: ContentSource }) {
  const [parsed, setParsed] = useState<Parsed>({ kind: "pending" });
  // What the reader set by hand, by file position; the rest follow `large`.
  const [folded, setFolded] = useState<ReadonlyMap<number, boolean>>(
    () => new Map(),
  );
  const [jump, setJump] = useState<Jump | null>(null);
  const jumped = useCallback(() => setJump(null), []);
  const view = useRef<CodeViewHandle<undefined, undefined>>(null);

  useEffect(() => {
    let live = true;
    setParsed({ kind: "pending" });
    setFolded(new Map());
    setJump(null);
    // A fence body arrives without its last newline. The patch's own
    // "\ No newline at end of file" markers carry that fact, not this one.
    parsePatch(text.endsWith("\n") ? text : `${text}\n`).then(
      (patches) => {
        if (live) {
          setParsed(
            patches === null ? { kind: "invalid" } : { kind: "patch", patches },
          );
        }
      },
      () => {
        if (live) setParsed({ kind: "unavailable" });
      },
    );
    return () => {
      live = false;
    };
  }, [text]);

  const patches = parsed.kind === "patch" ? parsed.patches : null;
  const outline = useOutline(text);
  // pierre's reading is the one drawn, so it is the one counted once it is there.
  const drawn = useMemo((): Drawn | null => {
    const read =
      patches !== null
        ? outlineOf(patches)
        : parsed.kind === "pending"
          ? outline
          : null;
    return read === null ? null : drawnOf(read);
  }, [patches, parsed.kind, outline]);
  const collapsed = useMemo(() => {
    const shut = new Set<number>();
    drawn?.files.forEach((_, index) => {
      if (folded.get(index) ?? drawn.large.has(index)) shut.add(index);
    });
    return shut;
  }, [drawn, folded]);
  const fold = useCallback(
    (index: number, shut: boolean) =>
      setFolded((was) => new Map(was).set(index, shut)),
    [],
  );
  // With no source lent a bar, the view is only held here; this object is
  // never lent one.
  const own = useMemo<ContentSource>(
    () => ({ kind: "inline", text, lang: lang ?? "patch" }),
    [text, lang],
  );
  const { view: shown, setView } = useContentView(of ?? own, {
    initial: "rendered",
    rendered: patches !== null,
  });
  const raw = shown === "source";

  const framed = titleBar === undefined;
  const body =
    parsed.kind === "pending" && drawn === null ? (
      <PendingPatch text={text} lineNumbers={lineNumbers} fit={fit} />
    ) : drawn === null || (raw && patches !== null) ? (
      <RawPatch
        filename={filename}
        text={text}
        lineNumbers={lineNumbers}
        fit={fit}
      />
    ) : (
      <PatchDiffs
        patches={patches}
        outline={outline}
        drawn={drawn}
        fit={fit}
        text={text}
        collapsed={collapsed}
        onFold={fold}
        view={view}
        jump={jump}
        onJumped={jumped}
        eager={eager}
      />
    );
  // Only once parsed: nothing is drawn disabled to hold its place, and Copy,
  // after them, never moves.
  const controls = patches !== null && drawn !== null && (
    <PatchControls
      drawn={drawn}
      fit={fit}
      raw={raw}
      onRaw={() => setView(raw ? "rendered" : "source")}
      onJump={(index) => {
        if (collapsed.has(index)) fold(index, false);
        setJump({ index });
      }}
    />
  );
  // From the first frame where the outline has settled it, so it moves nothing.
  const invalid =
    parsed.kind === "invalid" ||
    (parsed.kind === "pending" &&
      outline === null &&
      text.length <= TEXT_PREVIEW_MAX_BYTES);
  const note = invalid && invalidNote && (
    <p
      data-slot="patch-view-note"
      className="mb-2 text-ui-sm text-muted-foreground"
    >
      Not a valid patch — showing the text.
    </p>
  );

  if (!framed) {
    return (
      <>
        {note}
        {controls !== false && (
          <ContentTitleBarControls slot={titleBar}>
            {controls}
          </ContentTitleBarControls>
        )}
        <ContentTitleBarCopy slot={titleBar} text={text} />
        {body}
      </>
    );
  }
  const one =
    patches !== null && drawn?.files.length === 1 ? drawn.stats[0] : undefined;
  const frame: Omit<PatchFrameProps, "view"> = {
    text,
    icon: <FileDiffIcon />,
    meta:
      one !== undefined && one.plus + one.minus > 0 ? (
        <Counts {...one} />
      ) : undefined,
    collapsible: collapsible && "measure",
    actions: controls,
    children: body,
  };
  // One frame through every state, so a parse neither remounts it nor moves
  // its header: a cut lifted while the text was parsed stays lifted.
  return (
    <>
      {note}
      {file === undefined ? (
        <TextPatchFrame
          {...frame}
          title={title}
          lang={lang ?? "patch"}
          view={shown}
        />
      ) : (
        <FilePatchFrame {...frame} file={file} view={shown} />
      )}
    </>
  );
}

/** What a patch's own frame takes whatever it was read from. */
type PatchFrameProps = Omit<
  FenceFrameProps,
  "title" | "lang" | "href" | "downloadUrl" | "onOpen" | "openOnCut"
> & {
  text: string;
  /** What the frame shows, which the viewer opens on. */
  view: ContentView;
};

/** The frame of a patch written into a document, which the viewer opens as that text. */
function TextPatchFrame({
  title,
  lang,
  view,
  ...frame
}: PatchFrameProps & { title?: string; lang: string }) {
  const viewer = useAttachmentViewer();
  // Already in the viewer, the patch is what it would open.
  const inViewer = useViewerImage() !== null;
  const open =
    viewer !== null && !inViewer
      ? () =>
          viewer.open([{ kind: "inline", text: frame.text, lang, title }], 0, {
            view,
          })
      : undefined;
  return (
    <FenceFrame
      {...frame}
      title={title}
      lang={lang}
      onOpen={open}
      openOnCut={open}
    />
  );
}

/**
 * The frame of a patch file drawn with no bar lent it: a file is named by its name, never by a
 * tag, and the viewer opens the file, with its type, size and Download, not text taken out of it.
 */
function FilePatchFrame({
  file,
  meta,
  view,
  ...frame
}: PatchFrameProps & { file: FileSource }) {
  const viewer = useAttachmentViewer();
  const canPreview = useCanPreview(file);
  const href = useViewHref(file);
  const inViewer = useViewerImage() !== null;
  const open =
    viewer !== null && canPreview && !inViewer
      ? () => viewer.show(file, { view })
      : undefined;
  const size = file.size === undefined ? undefined : formatSize(file.size);
  return (
    <FenceFrame
      {...frame}
      title={file.name}
      href={href}
      downloadUrl={downloadUrlOf(file)}
      meta={
        size === undefined || meta === undefined ? (
          (size ?? meta)
        ) : (
          <>
            {size} · {meta}
          </>
        )
      }
      onOpen={open}
      openOnCut={open}
    />
  );
}
