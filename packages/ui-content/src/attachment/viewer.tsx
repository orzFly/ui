import { Button } from "@orz/ui/components/button";
import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
  DialogTitleBar,
} from "@orz/ui/components/dialog";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@orz/ui/components/dropdown-menu";
import {
  ToolbarButton,
  ToolbarFocusable,
  ToolbarItem,
} from "@orz/ui/components/toolbar";
import { usePointerHold } from "@orz/ui/hooks/use-pointer-hold";
import { writeClipboard } from "@orz/ui/lib/clipboard";
import { cn } from "@orz/ui/lib/utils";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileIcon,
  MaximizeIcon,
  MinimizeIcon,
} from "lucide-react";
import {
  type CSSProperties,
  createContext,
  createElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useCompareMode } from "../compare/compare-mode.tsx";
import { CompareTick } from "../compare/media-compare.tsx";
import {
  formatSize,
  isHtmlFile,
  isTextFile,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  TEXT_PREVIEW_MAX_BYTES,
  textPreviewGate,
} from "../file-kind.ts";
import { Content, useContentDisplay } from "../registry.tsx";
import {
  ContentTitleBar,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  useContentTitleBarSlot,
} from "../title-bar.tsx";
import type { ContentSource } from "../types.ts";
import {
  CompareBar,
  CompareCanvas,
  type ComparePair,
  pairMode,
  pairTitle,
} from "./compare-canvas.tsx";
import { CompareSet } from "./compare-set.tsx";
import { fileIcon } from "./icon.ts";
import { DEFAULT_IMAGE_LOOK, type ImageLook } from "./image-look.ts";
import { releaseWidth, restingWidth, type Widening } from "./use-zoom-pan.ts";
import { ViewerImageContext } from "./viewer-image.ts";

export type FileSource = Extract<ContentSource, { kind: "file" }>;

/**
 * Text the viewer draws through the renderers, as it draws a file: a diagram's
 * source, say, which a renderer zooms with `ZoomCanvas`. `title` heads the
 * viewer.
 */
export type InlineSource = Extract<ContentSource, { kind: "inline" }> & {
  title?: string;
  /** What the text draws, named after `lang` in the viewer's footer: a diagram's type, say. */
  type?: string;
};

/** What the viewer pages through: files, and text drawn as a file is. */
export type ViewerSource = FileSource | InlineSource;

/**
 * What the viewer is showing, and the position in it: a set of files, or
 * the comparisons on a page, each two versions at one zoom.
 */
export type AttachmentViewerState =
  | { items: ViewerSource[]; index: number }
  | { compare: ComparePair[]; index: number };

export type AttachmentViewerControls = {
  /** Opens the viewer on `items[index]`, paging through `items`. */
  open(items: ViewerSource[], index: number): void;
  /**
   * Opens the viewer on one file, paging through the set `group` gives it. `previewAnyway`
   * says the reader has already agreed to see this text file past the auto-preview size (in a
   * card, say), so the viewer draws it without asking again until it pages away.
   */
  show(file: FileSource, options?: { previewAnyway?: boolean }): void;
  /** Opens the viewer on `pairs[index]`, paging through `pairs`. */
  openCompare(pairs: ComparePair[], index: number): void;
};

type ViewerContext = AttachmentViewerControls & {
  viewHref: ((file: FileSource) => string | undefined) | undefined;
  textPreviewMaxBytes: number;
  textPreviewHardMaxBytes: number;
  /** `previewKey` of the file the last opening was told the reader agreed to preview. */
  agreed: RefObject<string | null>;
};

/**
 * Names a file across the objects that stand for it: `group` may hand the viewer its own copy
 * of the file a card opened, at another address. The app's `key` says so when there is one.
 */
function previewKey(file: FileSource): string {
  if (file.key !== undefined) return JSON.stringify([file.key]);
  return JSON.stringify([file.url ?? null, file.name, file.size ?? null]);
}

const AttachmentViewerContext = createContext<ViewerContext | null>(null);

/** What the title's icon is chosen from for a comparison of drawings. */
const IMAGE_LIKE: FileSource = {
  kind: "file",
  name: "",
  mime: "image/svg+xml",
};

type ImageLookProps = {
  /** The image background and scaling, controlled. Default: held in memory by the viewer. */
  imageLook?: ImageLook;
  /** Called when the reader picks another background or scaling. */
  onImageLookChange?(look: ImageLook): void;
};

export type AttachmentViewerProviderProps = {
  /** Where a browser tab shows this file; undefined when it would only download. */
  viewHref?: (file: FileSource) => string | undefined;
  /** The set paging covers when a single file is opened; null pages nothing. */
  group?: (file: FileSource) => { items: FileSource[]; index: number } | null;
  /**
   * Text files above this wait for "Preview anyway" and then draw plain. Default 1 MiB. A text
   * file of unknown size stays a link until its size is known.
   */
  textPreviewMaxBytes?: number;
  /** Text files above this never preview; the viewer says so. Default 10 MiB. */
  textPreviewHardMaxBytes?: number;
  /**
   * What the viewer shows, controlled; null is closed. Default: held by the provider, which
   * opens on a click below it.
   */
  state?: AttachmentViewerState | null;
  /**
   * Called with what the viewer should show next: an opening from anything below the provider,
   * a page, or null when the reader closes it.
   */
  onStateChange?(state: AttachmentViewerState | null): void;
  children?: ReactNode;
} & ImageLookProps;

/**
 * Owns one viewer dialog for everything below it: link chips, inline images,
 * list rows and document cards all open this one rather than mounting a
 * dialog each, and the comparisons below it that `useViewerCompare` puts in
 * its set page as one. A nested provider shadows the outer one.
 */
export function AttachmentViewerProvider({
  viewHref,
  group,
  textPreviewMaxBytes = TEXT_PREVIEW_MAX_BYTES,
  textPreviewHardMaxBytes = TEXT_PREVIEW_HARD_MAX_BYTES,
  state: controlledState,
  onStateChange,
  imageLook,
  onImageLookChange,
  children,
}: AttachmentViewerProviderProps) {
  const [ownState, setOwnState] = useState<AttachmentViewerState | null>(null);
  const controlled = controlledState !== undefined;
  const state = controlled ? controlledState : ownState;
  // Read at click time, so an inline `group` or `onStateChange` does not
  // change the controls and re-render every chip that holds them.
  const latest = useRef({ state, controlled, group, onStateChange });
  latest.current = { state, controlled, group, onStateChange };

  // Held apart from the state, which a controlled app may hand back as a
  // copy; every change but the opening that set it forgets it, a page too.
  const agreed = useRef<string | null>(null);
  // Every change is reported, a second close included: an app that closes
  // by stepping back through history may have that step refused (a router
  // guarding unsaved work), and the reader must still be able to ask again.
  const setState = useCallback(
    (next: AttachmentViewerState | null, agreedKey: string | null = null) => {
      agreed.current = agreedKey;
      if (!latest.current.controlled) setOwnState(next);
      latest.current.onStateChange?.(next);
    },
    [],
  );
  const open = useCallback(
    (items: ViewerSource[], index: number) => setState({ items, index }),
    [setState],
  );
  const show = useCallback(
    (file: FileSource, options?: { previewAnyway?: boolean }) =>
      setState(
        latest.current.group?.(file) ?? { items: [file], index: 0 },
        options?.previewAnyway ? previewKey(file) : null,
      ),
    [setState],
  );
  const openCompare = useCallback(
    (compare: ComparePair[], index: number) => setState({ compare, index }),
    [setState],
  );
  const value = useMemo(
    () => ({
      open,
      show,
      openCompare,
      viewHref,
      textPreviewMaxBytes,
      textPreviewHardMaxBytes,
      agreed,
    }),
    [
      open,
      show,
      openCompare,
      viewHref,
      textPreviewMaxBytes,
      textPreviewHardMaxBytes,
    ],
  );

  return (
    <AttachmentViewerContext.Provider value={value}>
      <CompareSet openCompare={openCompare}>{children}</CompareSet>
      <AttachmentViewer
        state={state}
        onNavigate={(index) => {
          const current = latest.current.state;
          if (current !== null) setState({ ...current, index });
        }}
        onClose={() => setState(null)}
        imageLook={imageLook}
        onImageLookChange={onImageLookChange}
      />
    </AttachmentViewerContext.Provider>
  );
}

/** The nearest provider's controls, or null outside one. */
export function useAttachmentViewer(): AttachmentViewerControls | null {
  return useContext(AttachmentViewerContext);
}

/**
 * Where an anchor to this file points: the provider's `viewHref`, else the file's `url`. A
 * `pending` file is its `url` as written: the app cannot say where a file it is still looking up
 * is viewed.
 */
export function useViewHref(file: FileSource): string {
  const viewer = useContext(AttachmentViewerContext);
  if (file.pending) return file.url ?? "";
  return viewer?.viewHref?.(file) ?? file.url ?? "";
}

/**
 * Whether the viewer has something to draw for this file, which is what
 * decides if a plain click on it is hijacked into the viewer. Text needs a
 * known size — a file whose size the app does not know yet stays a link
 * until it does; a size past the limits still opens the viewer, which says
 * why it shows nothing. HTML has no size cap: the browser streams it into
 * the iframe instead of this tab highlighting it. A `pending` file is not
 * opened: there is nothing to draw it from yet.
 */
export function useCanPreview(file: FileSource): boolean {
  const display = useContentDisplay(file, "viewer");
  if (file.pending) return false;
  if (display === null) return false;
  if (isTextFile(file) && !isHtmlFile(file)) return file.size !== undefined;
  return true;
}

function useGate(file: FileSource): "auto" | "ask" | "refuse" {
  const viewer = useContext(AttachmentViewerContext);
  if (!isTextFile(file) || isHtmlFile(file) || file.size === undefined) {
    return "auto";
  }
  return textPreviewGate(
    { ...file, size: file.size },
    {
      max: viewer?.textPreviewMaxBytes,
      hardMax: viewer?.textPreviewHardMaxBytes,
    },
  );
}

/**
 * A text file past the auto-preview size waits to be asked, and is then
 * drawn: the code renderer draws text that large plain. Past the hard limit
 * it never previews.
 */
function LargeTextPane({
  gate,
  onPreview,
}: {
  gate: "ask" | "refuse";
  onPreview(): void;
}) {
  const viewer = useContext(AttachmentViewerContext);
  const hardMax =
    viewer?.textPreviewHardMaxBytes ?? TEXT_PREVIEW_HARD_MAX_BYTES;
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-ui text-muted-foreground">
      <FileIcon className="size-8" />
      {gate === "refuse" ? (
        <>
          <span className="font-medium text-foreground">
            This file is too large to preview.
          </span>
          <span>Previews stop at {formatSize(hardMax)}.</span>
        </>
      ) : (
        <>
          <span className="font-medium text-foreground">
            Large files aren't previewed automatically.
          </span>
          <Button variant="outline" size="sm" onClick={onPreview}>
            Preview anyway
          </Button>
        </>
      )}
    </div>
  );
}

/** Paging can land on types that only download — say so instead of a blank pane. */
function DownloadOnlyPane({ file }: { file: FileSource }) {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-ui text-muted-foreground">
      <FileIcon className="size-8" />
      <span className="font-medium text-foreground">{file.name}</span>
      <span>No inline preview for this file type.</span>
      {file.url !== undefined && (
        <a
          href={file.url}
          download={file.name}
          className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
        >
          <DownloadIcon className="size-3.5" />
          Download
        </a>
      )}
    </div>
  );
}

/** Inline text has no size to gate on and nothing to download: it is drawn. */
function InlineBody({
  source,
  maximized,
  slot,
}: {
  source: InlineSource;
  maximized: boolean;
  slot: ContentTitleBarSlot;
}) {
  return (
    <ViewerPane maximized={maximized}>
      <ContentTitleBar source={source} slot={slot}>
        <Content source={source} placement="viewer" />
      </ContentTitleBar>
    </ViewerPane>
  );
}

function ViewerBody({
  file,
  maximized,
  slot,
}: {
  file: FileSource;
  maximized: boolean;
  slot: ContentTitleBarSlot;
}) {
  const canPreview = useCanPreview(file);
  const gate = useGate(file);
  const viewer = useContext(AttachmentViewerContext);
  // For this opening only: the body is keyed by file.
  const [asked, setAsked] = useState(
    () => viewer?.agreed.current === previewKey(file),
  );
  return (
    <ViewerPane maximized={maximized}>
      {!canPreview ? (
        <DownloadOnlyPane file={file} />
      ) : gate === "refuse" || (gate === "ask" && !asked) ? (
        <LargeTextPane gate={gate} onPreview={() => setAsked(true)} />
      ) : (
        <ContentTitleBar source={file} slot={slot}>
          <Content source={file} placement="viewer" />
        </ContentTitleBar>
      )}
    </ViewerPane>
  );
}

/** The viewer's scrolling body, between its title row and its footer. */
function ViewerPane({
  maximized,
  children,
}: {
  maximized: boolean;
  children: ReactNode;
}) {
  return (
    <DialogBody
      // Inset as the title row and footer are: a renderer draws to its own
      // edges, and the scrollbar sits by it rather than on the frame.
      className={cn(
        "mx-0 overflow-auto px-0",
        maximized ? "flex-1" : "max-h-[75vh]",
      )}
      // A renderer in "viewer" placement no longer knows the pane it is drawn
      // in, so the pane hands down the height it may fill.
      style={
        {
          "--attachment-pane-height": maximized ? "100%" : "75vh",
        } as CSSProperties
      }
    >
      {children}
    </DialogBody>
  );
}

// A footer's actions are text with an icon, smaller than a touch target.
const FOOTER_ACTION =
  "relative inline-flex items-center gap-1 font-medium hover:underline touch:hit-area";

const COPIED_MS = 1500;

/**
 * Copies `text`, and turns its icon into a check a moment: the reader is
 * looking at it. A failure is the clipboard helper's toast.
 */
function CopyAction({
  text,
  which,
  "aria-label": ariaLabel,
  children,
}: {
  text: string;
  /** The comparison's side it copies, ticked as its download is. */
  which?: "before" | "after";
  "aria-label"?: string;
  children: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <>
      <button
        type="button"
        data-side={which}
        aria-label={ariaLabel}
        className={FOOTER_ACTION}
        onClick={async () => {
          if (!(await writeClipboard(text))) return;
          clearTimeout(timer.current);
          setCopied(true);
          timer.current = setTimeout(() => setCopied(false), COPIED_MS);
        }}
      >
        {which !== undefined && <CompareTick which={which} />}
        {copied ? (
          <CheckIcon data-icon="copied" className="size-3.5" />
        ) : (
          <CopyIcon className="size-3.5" />
        )}
        {children}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}

/** What is shown, cut to fit on the left, and what can be done with it on the right. */
function FooterRow({ meta, children }: { meta: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-ui-sm text-muted-foreground">
      <span className="truncate">{meta}</span>
      <span className="flex shrink-0 items-center gap-3">{children}</span>
    </div>
  );
}

const joined = (parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(" · ");

function ViewerFooter({ file }: { file: FileSource }) {
  const viewer = useContext(AttachmentViewerContext);
  const tab = viewer?.viewHref?.(file);
  return (
    <FooterRow
      meta={joined([
        file.mime,
        file.size !== undefined ? formatSize(file.size) : undefined,
      ])}
    >
      {tab !== undefined && (
        <a
          href={tab}
          target="_blank"
          rel="noopener noreferrer"
          className={FOOTER_ACTION}
        >
          <ExternalLinkIcon className="size-3.5" />
          Open in new tab
        </a>
      )}
      {file.url !== undefined && (
        <a href={file.url} download={file.name} className={FOOTER_ACTION}>
          <DownloadIcon className="size-3.5" />
          Download
        </a>
      )}
    </FooterRow>
  );
}

/** Inline text's footer: its language and what it draws, and the text to copy. */
function InlineFooter({ source }: { source: InlineSource }) {
  return (
    <FooterRow meta={joined([source.lang, source.type])}>
      <CopyAction text={source.text}>Copy</CopyAction>
    </FooterRow>
  );
}

/**
 * A comparison's footer. Of two images: the new side's type and both sizes,
 * and each side to download. Of two drawings: the new side's language and
 * what it draws, both when the two draw different things, and each side's
 * source to copy. No new tab: the comparison is the thing being looked at.
 * Nothing when the pair carries neither, rather than an empty row.
 */
function CompareFooter({ pair }: { pair: ComparePair }) {
  const before = pair.before.file;
  const after = pair.after.file;
  const from = pair.before.source;
  const to = pair.after.source;
  const meta =
    after !== undefined
      ? joined([
          after.mime,
          before?.size !== undefined && after.size !== undefined
            ? `${formatSize(before.size)} → ${formatSize(after.size)}`
            : undefined,
        ])
      : joined([
          to?.lang,
          from?.type !== undefined &&
          to?.type !== undefined &&
          from.type !== to.type
            ? `${from.type} → ${to.type}`
            : to?.type,
        ]);
  const actions = (["before", "after"] as const).flatMap((which) => {
    const side = pair[which];
    if (side.file?.url !== undefined)
      return [
        <a
          key={which}
          href={side.file.url}
          download={side.file.name}
          data-side={which}
          aria-label={`Download ${side.label}`}
          className={FOOTER_ACTION}
        >
          <CompareTick which={which} />
          <DownloadIcon className="size-3.5" />
          {side.label}
        </a>,
      ];
    if (side.source !== undefined)
      return [
        <CopyAction
          key={which}
          text={side.source.text}
          which={which}
          aria-label={`Copy the source of ${side.label}`}
        >
          {side.label}
        </CopyAction>,
      ];
    return [];
  });
  if (meta === "" && actions.length === 0) return null;
  return <FooterRow meta={meta}>{actions}</FooterRow>;
}

function keepsArrowKeys(target: EventTarget): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest("input, textarea, select, video, audio, [role=slider]") !==
        null)
  );
}

export type AttachmentViewerProps = {
  /** null, or an index outside `items`: closed. */
  state: AttachmentViewerState | null;
  onNavigate(index: number): void;
  onClose(): void;
} & ImageLookProps;

/**
 * The viewer dialog, controlled: one file at a time drawn by the registry in
 * "viewer" placement, or a download pane when nothing can draw it. A set
 * pages with ‹ › / arrow keys, and the controls live in the title bar, never
 * floated over the content.
 */
export function AttachmentViewer({
  state,
  onNavigate,
  onClose,
  imageLook,
  onImageLookChange,
}: AttachmentViewerProps) {
  // "Maximize" fills the browser window without entering system fullscreen;
  // the dialog stays a modal.
  const [maximized, setMaximized] = useState(false);
  const slot = useContentTitleBarSlot();
  // Held here rather than in the image, so paging and reopening keep it.
  const [ownLook, setOwnLook] = useState(DEFAULT_IMAGE_LOOK);
  const look = imageLook ?? ownLook;
  const lastHeight = useRef<number | null>(null);
  const [dialog, setDialog] = useState<HTMLElement | null>(null);
  const widening = useRef<Widening>(restingWidth());

  const item =
    state !== null && "items" in state ? state.items[state.index] : undefined;
  const file = item?.kind === "file" ? item : undefined;
  const inline = item?.kind === "inline" ? item : undefined;
  const pair =
    state !== null && "compare" in state
      ? state.compare[state.index]
      : undefined;
  const count =
    state === null
      ? 0
      : "items" in state
        ? state.items.length
        : state.compare.length;
  const noun = pair !== undefined ? "comparison" : "attachment";
  // The comparisons a document in here draws page among themselves, not
  // with the page's: undefined outside a provider, where nothing opens them.
  const openCompare = useContext(AttachmentViewerContext)?.openCompare;
  // Paging between pictures tweens from one's height to the next; from
  // anything else, including a closed viewer, the picture lands at once. The
  // width a zoom widened the dialog to goes the same way, at once. Run after
  // the body's own layout effects, so a canvas the new item mounted has
  // already counted itself.
  const canvases = useRef(0);
  const itemKey =
    state === null ? null : `${"items" in state ? "i" : "c"}${state.index}`;
  useLayoutEffect(() => {
    if (itemKey !== null && (pair !== undefined || canvases.current > 0))
      return;
    lastHeight.current = null;
    releaseWidth(dialog, widening);
    widening.current = restingWidth();
  }, [itemKey, pair, dialog]);

  // While the pointer is on the title bar, or near it, the image keeps the
  // height it had when the pointer arrived, and takes its own once the
  // pointer has gone: the dialog is centred, so a height change slides the
  // title bar out from under the pointer, and the next click on + lands on
  // the image and toggles back to fit, or the next click on › misses. The
  // whole bar is the region, since the toolbar's parts stand in its row with
  // no box of their own around them, and crossing from one to the next is
  // not a leave. Measured on the DOM rather than through React: the zoom
  // menu's items, portalled out to the body, sit inside the bar in React's
  // tree, and choosing Fit or 100% there, a press off the region, lets go.
  // Closing unmounts the region, and the hold with it.
  const [holdRegion, setHoldRegion] = useState<HTMLElement | null>(null);
  const holding = usePointerHold(() => [holdRegion], holdRegion !== null);
  const [held, setHeld] = useState<number | null>(null);
  useLayoutEffect(() => {
    setHeld(holding ? lastHeight.current : null);
  }, [holding]);
  const open = item !== undefined || pair !== undefined;
  // A comparison's mode carries across paging, shared with the comparisons
  // on the page when a CompareModeProvider holds them all. Its split and
  // opacity carry across paging and modes, and start over at every opening.
  const [chosenMode, setMode] = useCompareMode();
  const [cut, setCut] = useState(50);
  const [fade, setFade] = useState(50);
  useEffect(() => {
    if (open) return;
    setCut(50);
    setFade(50);
  }, [open]);

  const image = useMemo(
    () => ({
      maximized,
      look,
      setLook: (next: ImageLook) => {
        if (imageLook === undefined) setOwnLook(next);
        onImageLookChange?.(next);
      },
      lastHeight,
      held,
      dialog,
      widening,
      canvases,
    }),
    [maximized, look, imageLook, onImageLookChange, held, dialog],
  );

  const step = (delta: number) => {
    if (state === null || count < 2) return;
    onNavigate((state.index + delta + count) % count);
  };
  const title =
    pair !== undefined
      ? pairTitle(pair)
      : inline !== undefined
        ? (inline.title ?? inline.lang ?? "Snippet")
        : (file?.name ?? "");
  const position = `${(state?.index ?? 0) + 1} / ${count}`;

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        ref={setDialog}
        aria-describedby={undefined}
        showCloseButton={false}
        onKeyDown={(e) => {
          // A focused video seeks, and a field moves its caret, on the same
          // keys: those belong to whatever the body drew. A menu opened from
          // the title bar (its ⋯, the zoom readout's) is drawn outside the
          // dialog, and its keys only reach here through React's tree.
          if (
            e.defaultPrevented ||
            keepsArrowKeys(e.target) ||
            !e.currentTarget.contains(e.target as Node)
          )
            return;
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
        className={cn(
          "flex flex-col bg-background",
          // Maximized: fill the viewport (clearing the centering translate)
          // but stay a modal — Esc still closes it. sm:max-w-none is needed
          // to beat the dialog's built-in sm:max-w-sm cap.
          maximized
            ? "top-0 left-0 h-full max-h-none w-full max-w-none translate-x-0 translate-y-0 rounded-none sm:max-w-none"
            : "sm:max-w-5xl",
        )}
      >
        {open && (
          <CompareSet openCompare={openCompare}>
            <DialogTitleBar ref={setHoldRegion} aria-label={title}>
              <DialogTitle
                icon={createElement(
                  fileIcon(file ?? pair?.after.file ?? IMAGE_LIKE),
                )}
              >
                {title}
              </DialogTitle>
              <ContentTitleBarOutlet slot={slot} />
              {count > 1 && (
                <ToolbarItem
                  priority={2}
                  className="gap-1"
                  overflow={
                    <>
                      <DropdownMenuLabel className="tabular-nums">
                        {position}
                      </DropdownMenuLabel>
                      <DropdownMenuItem onSelect={() => step(-1)}>
                        <ChevronLeftIcon />
                        Previous {noun}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => step(1)}>
                        <ChevronRightIcon />
                        Next {noun}
                      </DropdownMenuItem>
                    </>
                  }
                >
                  <ToolbarFocusable>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Previous ${noun}`}
                      onClick={() => step(-1)}
                    >
                      <ChevronLeftIcon />
                    </Button>
                  </ToolbarFocusable>
                  {/* Under raymond a small sunken box on the caption, its
                      digits in the window text on the face. */}
                  <span className="text-ui-sm whitespace-nowrap text-muted-foreground tabular-nums raymond:bg-(--3d-face) raymond:px-1 raymond:font-normal raymond:leading-3.5 raymond:text-foreground raymond:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]">
                    {position}
                  </span>
                  <ToolbarFocusable>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Next ${noun}`}
                      onClick={() => step(1)}
                    >
                      <ChevronRightIcon />
                    </Button>
                  </ToolbarFocusable>
                </ToolbarItem>
              )}
              <ToolbarButton
                size="icon-sm"
                aria-label={maximized ? "Restore size" : "Maximize"}
                onClick={() => setMaximized((m) => !m)}
              >
                {maximized ? <MinimizeIcon /> : <MaximizeIcon />}
              </ToolbarButton>
              <DialogCloseButton />
            </DialogTitleBar>
            {/* Keyed by file, so paging starts the next one scrolled to its top. */}
            {file !== undefined && (
              <>
                <ViewerImageContext.Provider value={image}>
                  <ViewerBody
                    key={`${state?.index}:${file.key ?? file.url ?? file.name}`}
                    file={file}
                    maximized={maximized}
                    slot={slot}
                  />
                </ViewerImageContext.Provider>
                <ViewerFooter file={file} />
              </>
            )}
            {inline !== undefined && (
              <>
                <ViewerImageContext.Provider value={image}>
                  <InlineBody
                    key={`${state?.index}:inline`}
                    source={inline}
                    maximized={maximized}
                    slot={slot}
                  />
                </ViewerImageContext.Provider>
                <InlineFooter key={state?.index} source={inline} />
              </>
            )}
            {pair !== undefined && (
              <>
                <ViewerPane maximized={maximized}>
                  <CompareCanvas
                    key={`${state?.index}:${pair.before.file?.url ?? pair.before.label} ${pair.after.file?.url ?? pair.after.label}`}
                    pair={pair}
                    mode={pairMode(pair, chosenMode)}
                    maximized={maximized}
                    toolbar={slot}
                    look={look}
                    onLookChange={image.setLook}
                    lastHeight={lastHeight}
                    held={held}
                    dialog={dialog}
                    widening={widening}
                    cut={cut}
                    onCut={setCut}
                    fade={fade}
                  />
                </ViewerPane>
                <CompareBar
                  pair={pair}
                  mode={pairMode(pair, chosenMode)}
                  onModeChange={setMode}
                  fade={fade}
                  onFade={setFade}
                />
                {/* Keyed by page, so a copy's check does not carry over to the next. */}
                {pair.footer ?? (
                  <CompareFooter key={state?.index} pair={pair} />
                )}
              </>
            )}
          </CompareSet>
        )}
      </DialogContent>
    </Dialog>
  );
}
