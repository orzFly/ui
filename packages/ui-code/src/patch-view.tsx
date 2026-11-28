import { Button } from "@orz/ui/components/button";
import { DropdownMenuItem } from "@orz/ui/components/dropdown-menu";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@orz/ui/components/popover";
import {
  ToolbarButton,
  ToolbarFocusable,
  ToolbarItem,
  ToolbarLabel,
  useToolbar,
  useToolbarItem,
} from "@orz/ui/components/toolbar";
import { cn } from "@orz/ui/lib/utils";
import {
  ContentTitleBarControls,
  type ContentTitleBarSlot,
} from "@orz/ui-content";
import {
  useAttachmentViewer,
  useContentCollapse,
  useViewerImage,
} from "@orz/ui-content/attachment";
import type {
  CodeViewItem,
  FileDiffMetadata,
  ParsedPatch,
} from "@pierre/diffs";
import type { CodeViewHandle } from "@pierre/diffs/react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CodeIcon,
  FileDiffIcon,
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
  PatchFiles,
  parsePatch,
  patchCommitId,
  patchFileId,
} from "./code-block.tsx";
import { FENCE_COLLAPSE_LINES, FenceFrame } from "./fence-frame.tsx";
import {
  formatCommitDate,
  type PatchCommit,
  parsePatchCommit,
} from "./patch-commit.ts";

type Parsed =
  | { kind: "pending" }
  | { kind: "patch"; patches: ParsedPatch[] }
  | { kind: "invalid" }
  // The parser's chunk never arrived (offline): nothing is known about the
  // text, so it is not called invalid.
  | { kind: "unavailable" };

type Stat = { plus: number; minus: number };

function countLines(file: FileDiffMetadata): Stat {
  let plus = 0;
  let minus = 0;
  for (const hunk of file.hunks) {
    plus += hunk.additionLines;
    minus += hunk.deletionLines;
  }
  return { plus, minus };
}

function Counts({ plus, minus }: Stat) {
  return (
    <span className="shrink-0 space-x-1 font-mono text-ui-sm tabular-nums">
      {plus > 0 && <span className="diff-addition-text">+{plus}</span>}
      {minus > 0 && <span className="diff-deletion-text">−{minus}</span>}
    </span>
  );
}

function fileLabel(file: FileDiffMetadata): string {
  return file.prevName !== undefined && file.prevName !== file.name
    ? `${file.prevName} → ${file.name}`
    : file.name;
}

// Opaque, in the colour the diffs are drawn on: the row stays pinned over
// its file's lines as they scroll under it.
const HEADER_ROW =
  "flex min-w-0 items-center gap-2 bg-background px-3 text-ui raymond:bg-(--window)";
const HEADER_HEIGHT = { height: "var(--patch-header-height)" };

function CommitHeader({ commit }: { commit: PatchCommit }) {
  const date =
    commit.date === undefined ? undefined : formatCommitDate(commit.date);
  return (
    <div className={HEADER_ROW} style={HEADER_HEIGHT}>
      <GitCommitHorizontalIcon className="size-4 shrink-0 text-muted-foreground" />
      {commit.series !== undefined && (
        // Under raymond a static edge, Windows 2000's one-pixel sunken border.
        <span className="shrink-0 rounded-chip border px-1.5 text-ui-2xs leading-4 text-muted-foreground tabular-nums raymond:border-transparent raymond:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]">
          {commit.series}
        </span>
      )}
      <span className="min-w-0 truncate font-medium" title={commit.subject}>
        {commit.subject === "" ? "Message" : commit.subject}
      </span>
      <span className="ml-auto shrink-0 text-ui-sm text-muted-foreground">
        {commit.author}
        {commit.author && date ? " · " : null}
        {date && <time>{date}</time>}
        {commit.hash !== undefined && (
          <span className="ml-2 font-mono">{commit.hash.slice(0, 7)}</span>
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
  file: FileDiffMetadata;
  stat: Stat;
  /** Drawn as this row alone. */
  folded: boolean;
  /** Absent where there is no other file to fold this one away for. */
  onToggle?: () => void;
  /** Present while a large diff is held back. */
  onLoad?: () => void;
}) {
  const label = fileLabel(file);
  return (
    <div
      className={cn(HEADER_ROW, onToggle !== undefined && "pl-1.5")}
      style={HEADER_HEIGHT}
    >
      {onToggle !== undefined && (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          // Ghost draws an expanded button pressed, as for an open menu; this
          // one is expanded whenever its file's diff shows, so only hover and
          // a press draw it.
          className="text-muted-foreground aria-expanded:not-hover:bg-transparent aria-expanded:not-hover:text-muted-foreground aria-expanded:not-hover:not-active:shadow-none raymond:aria-expanded:not-hover:not-active:shadow-none"
          aria-expanded={!folded}
          aria-label={folded ? `Expand ${label}` : `Collapse ${label}`}
          onClick={onToggle}
        >
          {folded ? <ChevronRightIcon /> : <ChevronDownIcon />}
        </Button>
      )}
      <FileDiffIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate font-mono text-ui-sm" title={label}>
        {label}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-2">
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

function FileList({
  files,
  stats,
  onJump,
}: {
  files: FileDiffMetadata[];
  stats: Stat[];
  /** Absent where nothing could scroll to the file. */
  onJump?: (index: number) => void;
}) {
  return (
    <ul className="divide-y text-ui-sm">
      {files.map((file, index) => {
        // A long path gives up its directories, never the file's own name.
        const slash = file.name.lastIndexOf("/");
        const row = (
          <>
            <span className="flex min-w-0 font-mono">
              <span className="min-w-0 truncate text-muted-foreground">
                {file.name.slice(0, slash + 1)}
              </span>
              <span className="shrink-0">{file.name.slice(slash + 1)}</span>
            </span>
            <Counts {...(stats[index] ?? { plus: 0, minus: 0 })} />
          </>
        );
        const rowClass =
          "flex w-full items-center justify-between gap-3 px-2.5 py-1.5";
        return (
          // Two entries may name one file (a multi-commit patch); the
          // position is what tells them apart.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above
          <li key={index} title={fileLabel(file)}>
            {onJump !== undefined ? (
              <button
                type="button"
                onClick={() => onJump(index)}
                className={cn(
                  rowClass,
                  "cursor-pointer text-left hover:bg-muted",
                )}
              >
                {row}
              </button>
            ) : (
              <div className={rowClass}>{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type FilesMenuProps = {
  files: FileDiffMetadata[];
  stats: Stat[];
  onJump?: (index: number) => void;
};

/**
 * "3 files +24 −5 ⌄", a part of the bar it stands in: in the ⋯ a row that, chosen, opens the
 * list against the ⋯, as a `FilterMenu` gone into the ⋯ does.
 */
function FilesMenu(props: FilesMenuProps) {
  const [open, setOpen] = useState(false);
  const total = props.stats.reduce(
    (sum, s) => ({ plus: sum.plus + s.plus, minus: sum.minus + s.minus }),
    { plus: 0, minus: 0 },
  );
  return (
    <ToolbarItem
      overflow={({ close }) => (
        <DropdownMenuItem
          onSelect={() => {
            close({ restoreFocus: false });
            // Once the ⋯ menu has let go of the focus, which the list takes.
            queueMicrotask(() => setOpen(true));
          }}
        >
          <span className="flex-1 tabular-nums">
            {props.files.length} files
          </span>
          <Counts {...total} />
          <ChevronRightIcon aria-hidden />
        </DropdownMenuItem>
      )}
    >
      <FilesPopover
        {...props}
        total={total}
        open={open}
        onOpenChange={setOpen}
      />
    </ToolbarItem>
  );
}

/** The trigger and its list, inside the `ToolbarItem`, so it reads whether that is in the ⋯. */
function FilesPopover({
  files,
  stats,
  onJump,
  total,
  open,
  onOpenChange: setOpen,
}: FilesMenuProps & {
  total: Stat;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const fromMore = useToolbarItem()?.overflowed === true;
  const more = useToolbar()?.overflowTriggerRef;
  const trigger = useRef<HTMLButtonElement>(null);
  const anchorOf = () => (fromMore ? more?.current : null) ?? trigger.current;
  // Always mounted: Radix wraps the trigger in an anchor of its own only
  // without one, and swapping that wrapper in and out remounts the trigger.
  const anchor = {
    get contextElement() {
      return anchorOf() ?? undefined;
    },
    getBoundingClientRect: () =>
      anchorOf()?.getBoundingClientRect() ?? new DOMRect(),
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor virtualRef={{ current: anchor }} />
      <ToolbarFocusable>
        <PopoverTrigger asChild>
          <Button
            ref={trigger}
            type="button"
            size="xs"
            variant="ghost"
            className="font-normal text-muted-foreground"
          >
            <span className="tabular-nums">{files.length} files</span>
            <Counts {...total} />
            <ChevronDownIcon />
          </Button>
        </PopoverTrigger>
      </ToolbarFocusable>
      <PopoverContent
        align="end"
        // The padding matches the width cap's 1rem a side. At the default 8px
        // a phone-wide list was pushed to 8px from one edge and 24px from the
        // other, out past a dialog it opened from, whose own margin is 1rem.
        collisionPadding={16}
        className="max-h-[55vh] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto p-0"
        onCloseAutoFocus={(event) => {
          // Opened from the ⋯ menu, the focus goes back to the ⋯.
          if (!fromMore) return;
          event.preventDefault();
          more?.current?.focus({ preventScroll: true });
        }}
      >
        <FileList
          files={files}
          stats={stats}
          onJump={
            onJump === undefined
              ? undefined
              : (index) => {
                  setOpen(false);
                  onJump(index);
                }
          }
        />
      </PopoverContent>
    </Popover>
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
   * The box the diffs scroll in outside a `ContentCollapse`, which has to be capped for the view
   * to virtualize. `flow` (default): within a document, up to 70vh. `pane`: the attachment
   * viewer, within its 75vh pane. `clipped`: one screen, not scrolled. Inside a collapse the
   * collapse picks: `clipped` while cut or short, so the file list does not jump, since nothing
   * the reader can do would scroll back; `flow` once expanded in place.
   */
  fit?: Fit;
  /**
   * In a frame of its own, cut a patch taller than 1.5 times the cap behind a bar that opens it
   * in the viewer (in place where there is none). Default true; false keeps the 70vh scroller.
   */
  collapsible?: boolean;
  /**
   * The slot of the title bar around, lent for the controls (`useContentTitleBar`). Without one
   * the patch draws a frame of its own, with Copy.
   */
  titleBar?: ContentTitleBarSlot;
  /** A filename for the patch, which the frame it draws offers as a download. */
  title?: string;
  /** A fence's tag, shown in the frame while the text is not drawn as a patch. */
  lang?: string;
};

type Drawn = {
  files: FileDiffMetadata[];
  stats: Stat[];
  commits: (PatchCommit | null)[];
  messages: (string | null)[];
  large: Set<number>;
};

type ViewRef = RefObject<CodeViewHandle<undefined, undefined> | null>;

/** The file list and the way back to the text as written. */
function PatchControls({
  drawn,
  fit,
  raw,
  onRaw,
  collapsed,
  onUnfold,
  view,
}: {
  drawn: Drawn;
  fit: Fit;
  raw: boolean;
  onRaw: () => void;
  collapsed: ReadonlySet<number>;
  onUnfold: (index: number) => void;
  view: ViewRef;
}) {
  // Read where the controls are drawn: in a card's title bar that is inside
  // the card's collapse, as the diffs are; in the patch's own frame, inside
  // the frame's.
  const box = useFit(fit);
  const { files, stats } = drawn;
  return (
    <>
      {files.length > 1 && !raw && (
        <FilesMenu
          files={files}
          stats={stats}
          onJump={
            box === "clipped"
              ? undefined
              : (index) => {
                  if (collapsed.has(index)) onUnfold(index);
                  view.current?.scrollTo({
                    type: "item",
                    id: patchFileId(index),
                    align: "start",
                  });
                }
          }
        />
      )}
      <ToolbarButton
        type="button"
        size="xs"
        aria-pressed={raw}
        tooltip={raw ? "Back to the diff" : "The patch as written"}
        className={cn(
          "font-normal text-muted-foreground",
          raw && "bg-muted text-foreground pressed-cue",
        )}
        onClick={onRaw}
      >
        <CodeIcon />
        <ToolbarLabel>raw</ToolbarLabel>
      </ToolbarButton>
    </>
  );
}

/** One diff per file under its commit, in the box `fit` and the collapse around pick. */
function PatchDiffs({
  patches,
  drawn,
  fit,
  text,
  collapsed,
  onFold,
  view,
}: {
  patches: ParsedPatch[];
  drawn: Drawn;
  fit: Fit;
  text: string;
  collapsed: ReadonlySet<number>;
  onFold: (index: number, shut: boolean) => void;
  view: ViewRef;
}) {
  const box = useFit(fit);
  const clipped = box === "clipped";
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
  return (
    <PatchFiles
      patches={patches}
      messages={drawn.messages}
      collapsedFiles={collapsed}
      text={text}
      viewRef={view}
      renderHeader={(item: CodeViewItem<undefined>) => headers.get(item.id)}
      className={FIT_CLASS[box]}
    />
  );
}

/** The text while it is parsed, in the box the diffs will take. */
function PendingPatch({ text, fit }: { text: string; fit: Fit }) {
  return (
    <LoadingCodeFallback contents={text} className={FIT_CLASS[useFit(fit)]} />
  );
}

/**
 * A unified diff drawn as one diff per file, each commit's subject, author and
 * message above its files. The file list and the way back to the text as
 * written are controls of the surface around it: a card or viewer lends a spot
 * in its title bar, and a fence, which has none, gets a frame with one, and,
 * under an attachment viewer, a way to open the patch there.
 * Text that does not parse cleanly stays that text: see `parsePatch` for why a
 * half-parsed patch is never drawn.
 */
export function PatchView({
  filename,
  text,
  lineNumbers = false,
  invalidNote = false,
  fit = "flow",
  collapsible = true,
  titleBar,
  title,
  lang,
}: PatchViewProps) {
  const [parsed, setParsed] = useState<Parsed>({ kind: "pending" });
  const [raw, setRaw] = useState(false);
  // What the reader set by hand, by file position; the rest follow `large`.
  const [folded, setFolded] = useState<ReadonlyMap<number, boolean>>(
    () => new Map(),
  );
  const view = useRef<CodeViewHandle<undefined, undefined>>(null);
  const viewer = useAttachmentViewer();
  // Already in the viewer, the patch is what it would open.
  const inViewer = useViewerImage() !== null;

  useEffect(() => {
    let live = true;
    setParsed({ kind: "pending" });
    setFolded(new Map());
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
  const drawn = useMemo((): Drawn | null => {
    if (patches === null) return null;
    const files = patches.flatMap((patch) => patch.files);
    const stats = files.map(countLines);
    const commits = patches.map((patch) =>
      parsePatchCommit(patch.patchMetadata ?? ""),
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
  }, [patches]);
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

  // With no title bar to borrow, text not (yet) drawn as a patch is still a
  // code block, framed and cut as every other one is.
  const framed = titleBar === undefined;
  const asCode = collapsible && text.split("\n").length > FENCE_COLLAPSE_LINES;
  if (parsed.kind === "pending") {
    return framed ? (
      <FenceFrame text={text} lang={lang} title={title} collapsible={asCode}>
        <LoadingCodeFallback contents={text} />
      </FenceFrame>
    ) : (
      <PendingPatch text={text} fit={fit} />
    );
  }
  if (patches === null || drawn === null) {
    const code = (
      <CappedCodeBlock
        filename={filename}
        contents={text}
        lineNumbers={lineNumbers}
        copy={!framed}
      />
    );
    return (
      <>
        {parsed.kind === "invalid" && invalidNote && (
          <p className="mb-2 text-ui-sm text-muted-foreground">
            Not a valid patch — showing the text.
          </p>
        )}
        {framed ? (
          <FenceFrame
            text={text}
            lang={lang}
            title={title}
            collapsible={asCode}
          >
            {code}
          </FenceFrame>
        ) : (
          code
        )}
      </>
    );
  }

  const controls = (
    <PatchControls
      drawn={drawn}
      fit={fit}
      raw={raw}
      onRaw={() => setRaw((shown) => !shown)}
      collapsed={collapsed}
      onUnfold={(index) => fold(index, false)}
      view={view}
    />
  );
  const body = raw ? (
    <CappedCodeBlock
      filename={filename}
      contents={text}
      lineNumbers={lineNumbers}
      // A frame of the patch's own has Copy in its bar.
      copy={!framed}
    />
  ) : (
    <PatchDiffs
      patches={patches}
      drawn={drawn}
      fit={fit}
      text={text}
      collapsed={collapsed}
      onFold={fold}
      view={view}
    />
  );

  if (!framed) {
    return (
      <>
        <ContentTitleBarControls slot={titleBar}>
          {controls}
        </ContentTitleBarControls>
        {body}
      </>
    );
  }
  // Under raymond the patch is one document: the frame's sunken well, its
  // files run together on it (styles.css parts them).
  return (
    <FenceFrame
      text={text}
      title={title}
      icon={<FileDiffIcon />}
      lang={title === undefined ? "patch" : undefined}
      collapsible={collapsible && "measure"}
      onOpen={
        viewer !== null && !inViewer
          ? () =>
              viewer.open(
                [
                  {
                    kind: "inline",
                    text,
                    lang: lang ?? "patch",
                    title: title ?? "Patch",
                  },
                ],
                0,
              )
          : undefined
      }
      actions={controls}
    >
      <div className="p-2 raymond:p-0">{body}</div>
    </FenceFrame>
  );
}
