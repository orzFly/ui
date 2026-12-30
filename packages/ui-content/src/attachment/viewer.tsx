import "#base/attachment-viewer.css";
import "#look/attachment-viewer.css";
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
  CommandTooltip,
  ToolbarButton,
  ToolbarFocusable,
  ToolbarItem,
  ToolbarSeparator,
} from "@orz/ui/components/toolbar";
import { usePointerHold } from "@orz/ui/hooks/use-pointer-hold";
import { writeClipboard } from "@orz/ui/lib/clipboard";
import { arrowAlong } from "@orz/ui/lib/direction";
import { isShortcut } from "@orz/ui/lib/keyboard";
import { isElement } from "@orz/ui/lib/other-window";
import { slotOf } from "@orz/ui/names";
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
  useSyncExternalStore,
} from "react";
import { useCompareMode } from "../compare/compare-mode.tsx";
import { CompareTick } from "../compare/media-compare.tsx";
import {
  formatSize,
  isHtmlFile,
  isTextFile,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  TEXT_PREVIEW_MAX_BYTES,
} from "../file-kind.ts";
import { downloadUrlOf } from "../file-url.ts";
import { partClass } from "../names.ts";
import { Content, useContentDisplay } from "../registry.tsx";
import {
  ContentStatusBar,
  ContentTitleBar,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  useContentTitleBarSlot,
} from "../title-bar.tsx";
import type { ContentSource, Dimensions } from "../types.ts";
import type { ContentView } from "../view.ts";
import {
  CompareBar,
  CompareCanvas,
  type CompareItem,
  type ComparePair,
  pairMode,
  pairTitle,
} from "./compare-canvas.tsx";
import { CompareSet } from "./compare-set.tsx";
import { ContentDownload } from "./content-commands.tsx";
import { iconFor } from "./icon.ts";
import { DEFAULT_IMAGE_LOOK, type ImageLook } from "./image-look.ts";
import { ContentTextGate, TextGateScopeProvider } from "./text-gate.tsx";
import { releaseWidth, restingWidth, type Widening } from "./use-zoom-pan.ts";
import { ViewerImageContext } from "./viewer-image.ts";
import {
  InViewerScope,
  type OpenedFrom,
  useViewerScope,
  type ViewerScope,
} from "./viewer-scope.tsx";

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
  | {
      compare: ComparePair[];
      index: number;
      /** The side the viewer opens showing alone; absent shows both. Read when the viewer opens. */
      solo?: "before" | "after";
    };

/**
 * What an opening knows of the item it opens on, from where the reader opened it (a card, say),
 * kept for that item until the viewer pages away or closes.
 */
export type AttachmentViewerOpenOptions = {
  /**
   * The reader already agreed to see this text past the auto-preview size, for the view `view`
   * names (the whole file, for a text file).
   */
  previewAnyway?: boolean;
  /** The view to open the item in, when its renderer offers it. */
  view?: ContentView;
};

export type AttachmentViewerControls = {
  /** Opens the viewer on `items[index]`, paging through `items`. */
  open(
    items: ViewerSource[],
    index: number,
    options?: AttachmentViewerOpenOptions,
  ): void;
  /** Opens the viewer on one file, paging through the set `group` gives it. */
  show(file: FileSource, options?: AttachmentViewerOpenOptions): void;
  /** Opens the viewer on `pairs[index]`, paging through `pairs`; `options.solo` opens it on that side alone. */
  openCompare(
    pairs: ComparePair[],
    index: number,
    options?: { solo?: "before" | "after" | null },
  ): void;
};

/** The options of the opening that set the state, for the item it opened on (`openingKey`). */
type Opening = {
  key: string;
  previewAnyway: boolean;
  view: ContentView | undefined;
};

type ViewerContext = {
  open(
    ...args: [
      ...Parameters<AttachmentViewerControls["open"]>,
      scope?: ViewerScope,
    ]
  ): void;
  show(
    file: FileSource,
    options?: AttachmentViewerOpenOptions,
    scope?: ViewerScope,
  ): void;
  openCompare: AttachmentViewerControls["openCompare"];
  viewHref: ((file: FileSource) => string | undefined) | undefined;
  textPreviewMaxBytes: number;
  textPreviewHardMaxBytes: number;
  /** What the last opening was told of the item it opened on, until the state changes again. */
  opening: RefObject<Opening | null>;
  /** Where the viewer was last opened from, kept while it pages. */
  openedFrom: RefObject<OpenedFrom | null>;
};

/**
 * Names a file across the objects that stand for it: `group` may hand the viewer its own copy
 * of the file a card opened, at another address. The app's `key` says so when there is one.
 */
function previewKey(file: FileSource): string {
  if (file.key !== undefined) return JSON.stringify([file.key]);
  return JSON.stringify([file.url ?? null, file.name, file.size ?? null]);
}

/**
 * The item an opening's options are for: a file by `previewKey`, as `group` may hand back a copy;
 * text, which has nothing else to go by, by its place in the set.
 */
function openingKey(item: ViewerSource, index: number): string {
  return item.kind === "file" ? previewKey(item) : `#${index}`;
}

/** The options the opening that mounted this item was told for it, read once. */
function useOpening(key: string): Opening | null {
  const viewer = useContext(AttachmentViewerContext);
  const [opening] = useState(() => {
    const last = viewer?.opening.current;
    return last?.key === key ? last : null;
  });
  return opening;
}

/** Draws an item in the scope it was opened from, read once as the item mounts. */
function OpenedInScope({
  itemKey,
  children,
}: {
  itemKey: string;
  children: ReactNode;
}) {
  const viewer = useContext(AttachmentViewerContext);
  const [scope] = useState(() => {
    const from = viewer?.openedFrom.current;
    return from?.keys.includes(itemKey) ? from.scope : null;
  });
  return scope === null ? (
    children
  ) : (
    <InViewerScope scope={scope}>{children}</InViewerScope>
  );
}

const AttachmentViewerContext = createContext<ViewerContext | null>(null);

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
   * file of unknown size stays a link until its size is known. A renderer's own `ContentTextGate`
   * (a page's or a message's source) weighs by this and the hard limit too.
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
  const opening = useRef<Opening | null>(null);
  const openedFrom = useRef<OpenedFrom | null>(null);
  // An app that holds the state may close by itself, stepping back through its
  // history, and what it opens next was opened from nowhere on the page.
  useLayoutEffect(() => {
    if (state === null) openedFrom.current = null;
  }, [state]);
  // Every change is reported, a second close included: an app that closes
  // by stepping back through history may have that step refused (a router
  // guarding unsaved work), and the reader must still be able to ask again.
  const setState = useCallback(
    (
      next: AttachmentViewerState | null,
      options: Opening | null = null,
      from: OpenedFrom | null = null,
    ) => {
      opening.current = options;
      openedFrom.current = from;
      if (!latest.current.controlled) setOwnState(next);
      latest.current.onStateChange?.(next);
    },
    [],
  );
  const open = useCallback(
    (
      items: ViewerSource[],
      index: number,
      options?: AttachmentViewerOpenOptions,
      scope?: ViewerScope,
    ) => {
      const item = items[index];
      setState(
        { items, index },
        item === undefined
          ? null
          : openingFor(openingKey(item, index), options),
        scope === undefined ? null : { scope, keys: items.map(openingKey) },
      );
    },
    [setState],
  );
  const show = useCallback(
    (
      file: FileSource,
      options?: AttachmentViewerOpenOptions,
      scope?: ViewerScope,
    ) =>
      setState(
        latest.current.group?.(file) ?? { items: [file], index: 0 },
        openingFor(previewKey(file), options),
        scope === undefined ? null : { scope, keys: [previewKey(file)] },
      ),
    [setState],
  );
  const openCompare = useCallback(
    (
      compare: ComparePair[],
      index: number,
      options?: { solo?: "before" | "after" | null },
    ) =>
      setState(
        options?.solo
          ? { compare, index, solo: options.solo }
          : { compare, index },
      ),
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
      opening,
      openedFrom,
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
          if (current !== null)
            setState({ ...current, index }, null, openedFrom.current);
        }}
        onClose={() => setState(null)}
        imageLook={imageLook}
        onImageLookChange={onImageLookChange}
      />
    </AttachmentViewerContext.Provider>
  );
}

function openingFor(
  key: string,
  options: AttachmentViewerOpenOptions | undefined,
): Opening | null {
  if (options?.previewAnyway !== true && options?.view === undefined) {
    return null;
  }
  return {
    key,
    previewAnyway: options.previewAnyway === true,
    view: options.view,
  };
}

/** The nearest provider's controls, or null outside one. */
export function useAttachmentViewer(): AttachmentViewerControls | null {
  const viewer = useContext(AttachmentViewerContext);
  const scope = useViewerScope();
  return useMemo(
    () =>
      viewer === null || scope === null
        ? viewer
        : {
            open: (items, index, options) =>
              viewer.open(items, index, options, scope),
            show: (file, options) => viewer.show(file, options, scope),
            openCompare: viewer.openCompare,
          },
    [viewer, scope],
  );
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

/**
 * Paging can land on types that only download — say so instead of a blank pane. Download is the
 * title bar's, where it stands for every file. `why` where it is not the type's doing.
 */
export function DownloadOnlyPane({
  file,
  why = "No inline preview for this file type.",
}: {
  file: FileSource;
  why?: string;
}) {
  return (
    <div
      data-slot={slotOf("attachment-viewer-no-preview")}
      className={partClass("attachment-viewer-no-preview")}
    >
      <FileIcon
        data-slot={slotOf("attachment-viewer-no-preview-icon")}
        className={partClass("attachment-viewer-no-preview-icon")}
      />
      <span
        dir="auto"
        data-slot={slotOf("attachment-viewer-no-preview-name")}
        className={partClass("attachment-viewer-no-preview-name")}
      >
        {file.name}
      </span>
      <span>{why}</span>
    </div>
  );
}

/** The spots the viewer lends the renderer drawing its item: in the title bar and the footer. */
type Lent = { slot: ContentTitleBarSlot; status: ContentTitleBarSlot };

/** Inline text has no size to gate on and nothing to download: it is drawn. */
function InlineBody({
  source,
  index,
  slot,
  status,
}: { source: InlineSource; index: number } & Lent) {
  // For this opening only: the body is keyed by its place.
  const opening = useOpening(openingKey(source, index));
  return (
    <ViewerPane>
      <ContentTitleBar source={source} slot={slot} view={opening?.view}>
        <ContentStatusBar source={source} slot={status}>
          <Content source={source} placement="viewer" />
        </ContentStatusBar>
      </ContentTitleBar>
    </ViewerPane>
  );
}

function ViewerBody({ file, slot, status }: { file: FileSource } & Lent) {
  const canPreview = useCanPreview(file);
  const viewer = useContext(AttachmentViewerContext);
  // For this opening only: the body is keyed by file.
  const opening = useOpening(previewKey(file));
  const agreed = opening?.previewAnyway === true;
  const max = viewer?.textPreviewMaxBytes;
  const hardMax = viewer?.textPreviewHardMaxBytes;
  const scope = useMemo(
    () => ({ max, hardMax, agreed }),
    [max, hardMax, agreed],
  );
  const drawn = (
    <ContentTitleBar source={file} slot={slot} view={opening?.view}>
      <ContentStatusBar source={file} slot={status}>
        <Content source={file} placement="viewer" />
      </ContentStatusBar>
    </ContentTitleBar>
  );
  return (
    <ViewerPane>
      {!canPreview ? (
        <DownloadOnlyPane file={file} />
      ) : (
        // A text file is weighed whole: the code renderer draws text past
        // the auto-preview size plain, once asked. HTML has no cap; a
        // renderer that shows text of its own weighs it in a gate of its
        // own, by the same limits.
        <TextGateScopeProvider value={scope}>
          {isTextFile(file) && !isHtmlFile(file) ? (
            <ContentTextGate file={file} placement="viewer">
              {drawn}
            </ContentTextGate>
          ) : (
            drawn
          )}
        </TextGateScopeProvider>
      )}
    </ViewerPane>
  );
}

/** What the pane's height is worked out from (attachment-viewer.base.css). */
const BESIDE = "--orz-attachment-viewer-beside";

/**
 * How much of `dialog`'s height is not `pane`'s: its padding, its title bar, its footer and the gaps.
 * From the styles, which keep the fraction of a pixel and do not count the scale the dialog opens
 * with. A dialog too short for them scrolls, and is as tall as what it holds.
 */
function heightBeside(dialog: HTMLElement, pane: HTMLElement): number {
  const height = (el: HTMLElement) =>
    Number.parseFloat(getComputedStyle(el).height) || 0;
  const hidden = dialog.scrollHeight - dialog.clientHeight;
  return Math.max(height(dialog) + hidden - height(pane), 0);
}

/**
 * The viewer's scrolling body, between its title row and its footer. A renderer in "viewer"
 * placement does not know the pane it is drawn in: the pane hands down the height it may fill
 * (`--orz-attachment-pane-height`), which is the look's base to say, as it follows from whether the
 * dialog is maximized and whether the view fills the pane edge to edge (`data-content-flush` on
 * its root).
 */
function ViewerPane({ children }: { children: ReactNode }) {
  const paneRef = useRef<HTMLDivElement>(null);
  // Kept on the dialog, so the next file's pane starts from it.
  useLayoutEffect(() => {
    const pane = paneRef.current;
    const dialog = pane?.parentElement;
    if (!pane || !dialog) return;
    const measure = () => {
      const beside = `${heightBeside(dialog, pane)}px`;
      if (dialog.style.getPropertyValue(BESIDE) !== beside)
        dialog.style.setProperty(BESIDE, beside);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // A footer that wraps, or comes later, moves one of the two.
    const ro = new ResizeObserver(measure);
    ro.observe(dialog);
    ro.observe(pane);
    return () => ro.disconnect();
  }, []);
  return (
    <DialogBody ref={paneRef} className={partClass("attachment-viewer-pane")}>
      {children}
    </DialogBody>
  );
}

const FOOTER_ACTION = partClass("attachment-viewer-action");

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
        data-slot={slotOf("attachment-viewer-action")}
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
        {copied ? <CheckIcon data-icon="copied" /> : <CopyIcon />}
        {children}
      </button>
      <span
        data-slot={slotOf("attachment-viewer-spoken")}
        className={partClass("attachment-viewer-spoken")}
        aria-live="polite"
      >
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}

const noSubscribe = () => () => {};
const NOTHING_LENT: ReturnType<ContentTitleBarSlot["snapshot"]> = [];
const nothingLent = () => NOTHING_LENT;

/** Whether anything put in `slot` draws, rather than only holding its place. */
function useLends(slot: ContentTitleBarSlot | undefined): boolean {
  const entries = useSyncExternalStore(
    slot?.subscribe ?? noSubscribe,
    slot?.snapshot ?? nothingLent,
    slot?.snapshot ?? nothingLent,
  );
  return entries.some(([, node]) => node != null && node !== false);
}

/**
 * What is shown, cut to fit on the left, then what its renderer reports in `status`, kept whole;
 * a comparison's per-side actions on the right. An empty status draws nothing, its "·" included,
 * and a row with nothing in it is not drawn.
 */
function FooterRow({
  meta,
  status,
  children,
}: {
  meta: string;
  status?: ContentTitleBarSlot;
  children?: ReactNode;
}) {
  const reports = useLends(status);
  if (meta === "" && children === undefined && !reports) return null;
  return (
    <div
      data-slot={slotOf("attachment-viewer-footer")}
      className={partClass("attachment-viewer-footer")}
    >
      <span
        data-slot={slotOf("attachment-viewer-report")}
        className={partClass("attachment-viewer-report")}
      >
        <span
          dir="auto"
          data-slot={slotOf("attachment-viewer-meta")}
          className={partClass("attachment-viewer-meta")}
        >
          {meta}
        </span>
        {status !== undefined && (
          <span
            data-slot={slotOf("viewer-status")}
            className={partClass("viewer-status")}
          >
            <ContentTitleBarOutlet slot={status} />
          </span>
        )}
      </span>
      {children !== undefined && (
        <span
          data-slot={slotOf("attachment-viewer-actions")}
          className={partClass("attachment-viewer-actions")}
        >
          {children}
        </span>
      )}
    </div>
  );
}

const joined = (parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(" · ");

/** A file's footer: its type and size, then what its renderer reports. */
function ViewerFooter({
  file,
  status,
}: {
  file: FileSource;
  status: ContentTitleBarSlot;
}) {
  return (
    <FooterRow
      meta={joined([
        file.mime,
        file.size !== undefined ? formatSize(file.size) : undefined,
      ])}
      status={status}
    />
  );
}

/** Inline text's footer: its language and what it draws. */
function InlineFooter({
  source,
  status,
}: {
  source: InlineSource;
  status: ContentTitleBarSlot;
}) {
  return (
    <FooterRow meta={joined([source.lang, source.type])} status={status} />
  );
}

/**
 * A comparison's footer. Of two images: the new side's type and both sizes,
 * and each side to download. Of two drawings: the new side's language and
 * what it draws, both when the two draw different things, and each side's
 * source to copy. Its actions stay here rather than in the title bar, which
 * has one place for each and no room to say which side it acts on. No new
 * tab: the comparison is the thing being looked at. Nothing when the pair
 * carries neither, rather than an empty row.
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
    const download =
      side.file === undefined ? undefined : downloadUrlOf(side.file);
    if (side.file !== undefined && download !== undefined)
      return [
        <a
          key={which}
          data-slot={slotOf("attachment-viewer-action")}
          href={download}
          download={side.file.name}
          data-side={which}
          aria-label={`Download ${side.label}`}
          className={FOOTER_ACTION}
        >
          <CompareTick which={which} />
          <DownloadIcon />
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

/**
 * A rule between the item's own commands in the title bar (what its renderer lent, Download, Open
 * in new tab, Copy) and the viewer's, whenever it has any: `own` says the viewer draws some of its
 * own accord. A component of its own, so that only it follows the slot: the viewer re-rendering
 * on each change would draw the renderer again, which puts its controls again.
 */
function ItemSeparator({
  slot,
  own,
}: {
  slot: ContentTitleBarSlot;
  own: boolean;
}) {
  const controls = useLends(slot);
  const copy = useSyncExternalStore(
    slot.subscribe,
    slot.copySnapshot,
    slot.copySnapshot,
  );
  return own || controls || copy !== undefined ? <ToolbarSeparator /> : null;
}

/**
 * Open in new tab: where the block's ⤢ stands in a document, since the viewer is where that
 * leads. Among the first commands into the ⋯, where it is a link row.
 */
function OpenInNewTab({ href }: { href: string }) {
  return (
    <ToolbarButton asChild tooltip="Open in new tab" priority={-1}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open in new tab"
      >
        <ExternalLinkIcon />
      </a>
    </ToolbarButton>
  );
}

/** ‹ or ›, towards the file before or the one after: the other way round on a page read from the right. */
function PageIcon({ back = false }: { back?: boolean }) {
  const Icon = back ? ChevronLeftIcon : ChevronRightIcon;
  return (
    <Icon
      data-slot={slotOf("attachment-viewer-pages-icon")}
      className={partClass("attachment-viewer-pages-icon")}
    />
  );
}

/** One of the paging arrows, named by its tooltip. */
function PageButton({
  name,
  onClick,
  children,
}: {
  name: string;
  onClick(): void;
  children: ReactNode;
}) {
  return (
    <ToolbarFocusable>
      <CommandTooltip enabled text={name}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={name}
          onClick={onClick}
        >
          {children}
        </Button>
      </CommandTooltip>
    </ToolbarFocusable>
  );
}

/**
 * Radix's choice of what takes the focus on open: the first Tab stop that is not a link and is
 * shown. Its walk, from @radix-ui/react-focus-scope.
 */
function openingFocus(container: HTMLElement): HTMLElement | null {
  const walker = container.ownerDocument.createTreeWalker(
    container,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        const element = node as HTMLElement & { disabled?: boolean };
        const hiddenInput =
          element.tagName === "INPUT" &&
          (element as HTMLInputElement).type === "hidden";
        if (element.disabled || element.hidden || hiddenInput)
          return NodeFilter.FILTER_SKIP;
        return element.tabIndex >= 0
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      },
    },
  );
  while (walker.nextNode()) {
    const element = walker.currentNode as HTMLElement;
    if (element.tagName === "A") continue;
    if (element.checkVisibility?.({ checkVisibilityCSS: true }) ?? true)
      return element;
  }
  return null;
}

const TEXT_INPUT = /^(?:text|search|email|url|tel|password|number)$/;

function isTextField(element: HTMLElement): boolean {
  return (
    element.isContentEditable ||
    element.tagName === "TEXTAREA" ||
    (element.tagName === "INPUT" &&
      TEXT_INPUT.test((element as HTMLInputElement).type))
  );
}

function keepsArrowKeys(target: EventTarget): boolean {
  return (
    isElement(target) &&
    (target.isContentEditable ||
      target.closest("input, textarea, select, video, audio, [role=slider]") !==
        null)
  );
}

/**
 * The pair with each image at the size it turned out to have: one opened before its pictures
 * arrived carries what the app said of them. The very pair where that was right.
 */
function asMeasured(
  pair: ComparePair,
  measured: ReadonlyMap<string, Dimensions>,
): ComparePair {
  const sizeOf = ({ file }: CompareItem) =>
    file?.url === undefined ? undefined : measured.get(file.url);
  const before = sizeOf(pair.before);
  const after = sizeOf(pair.after);
  if (before === undefined && after === undefined) return pair;
  return {
    ...pair,
    before: { ...pair.before, size: before ?? pair.before.size },
    after: { ...pair.after, size: after ?? pair.after.size },
  };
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
  const status = useContentTitleBarSlot();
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
  const given =
    state !== null && "compare" in state
      ? state.compare[state.index]
      : undefined;
  const [measured, setMeasured] = useState<ReadonlyMap<string, Dimensions>>(
    () => new Map(),
  );
  const pair = useMemo(
    () => (given === undefined ? undefined : asMeasured(given, measured)),
    [given, measured],
  );
  const count =
    state === null
      ? 0
      : "items" in state
        ? state.items.length
        : state.compare.length;
  const noun = pair !== undefined ? "comparison" : "attachment";
  const provider = useContext(AttachmentViewerContext);
  // The comparisons a document in here draws page among themselves, not
  // with the page's: undefined outside a provider, where nothing opens them.
  const openCompare = provider?.openCompare;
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
  // not a leave. A menu the bar opens (the zoom readout's, the ⋯) moves with
  // it and counts with it while open; choosing Fit or 100% there closes it
  // and lets go, so the choice shows at once. Closing unmounts the region,
  // and the hold with it.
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
  // So does the side shown alone, which a mode ends, and which an opening
  // takes from the state.
  const [chosenMode, setMode] = useCompareMode();
  const [cut, setCut] = useState(50);
  const [fade, setFade] = useState(50);
  const [solo, setSolo] = useState<"before" | "after" | null>(null);
  // Read in the render that opens a comparison, so no frame shows both
  // first, and never again while it is open: an app may hand back a new
  // state object on every render, its `solo` still the opening's. A
  // document in here opens its comparisons in this viewer while it is open.
  const comparing = pair !== undefined;
  const [wasComparing, setWasComparing] = useState(false);
  if (comparing !== wasComparing) {
    setWasComparing(comparing);
    setSolo(
      comparing && state !== null && "compare" in state
        ? (state.solo ?? null)
        : null,
    );
  }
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
  // The name the block's header gives it: a file's, a fence's title, else
  // its tag as written, or a comparison's.
  const title =
    pair !== undefined
      ? pairTitle(pair)
      : inline !== undefined
        ? inline.title || inline.lang || "text"
        : (file?.name ?? "");
  // Set as code, as the block's header sets it, unless it is an author's
  // own words: a comparison's title, or its fallback.
  const mono =
    pair === undefined ||
    (pair.title === undefined &&
      (pair.before.file ?? pair.after.file) !== undefined);
  const tab = file !== undefined ? provider?.viewHref?.(file) : undefined;
  const download = file !== undefined ? downloadUrlOf(file) : undefined;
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
        // A search a renderer put in the title bar would otherwise take the
        // focus on open, and on a phone bring up the keyboard: the dialog
        // takes it then, and the arrow keys still page.
        onOpenAutoFocus={(event) => {
          const dialog = event.currentTarget as HTMLElement;
          const first = openingFocus(dialog);
          if (first === null || !isTextField(first)) return;
          event.preventDefault();
          dialog.focus({ preventScroll: true });
        }}
        onKeyDown={(e) => {
          // A focused video seeks, and a field moves its caret, on the same
          // keys: those belong to whatever the body drew. A menu opened from
          // the title bar (its ⋯, the zoom readout's) is drawn outside the
          // dialog, and its keys only reach here through React's tree.
          if (
            e.defaultPrevented ||
            isShortcut(e) ||
            keepsArrowKeys(e.target) ||
            !e.currentTarget.contains(e.target as Node)
          )
            return;
          const way = arrowAlong(e.key, e.currentTarget);
          if (way !== undefined) step(way === "on" ? 1 : -1);
        }}
        // Filling the window, it stays a modal: Esc still closes it.
        data-maximized={maximized ? "" : undefined}
        className={partClass("attachment-viewer")}
      >
        {open && (
          <CompareSet openCompare={openCompare}>
            <DialogTitleBar ref={setHoldRegion} aria-label={title}>
              <DialogTitle
                icon={createElement(iconFor({ file, inline, pair }))}
              >
                <span
                  dir="auto"
                  data-slot={slotOf("attachment-viewer-title")}
                  title={title}
                  data-mono={mono ? "" : undefined}
                  className={partClass("attachment-viewer-title")}
                >
                  {title}
                </span>
              </DialogTitle>
              {/* A block header's commands, one step out: ⤢ leads here, so
                  its place holds a new tab. */}
              <ContentTitleBarOutlet slot={slot} />
              {file !== undefined && download !== undefined && (
                <ContentDownload name={file.name} href={download} />
              )}
              {tab !== undefined && <OpenInNewTab href={tab} />}
              <ContentTitleBarOutlet
                key={itemKey}
                slot={slot}
                part="copy"
                fallback={inline?.text}
              />
              <ItemSeparator
                slot={slot}
                own={
                  download !== undefined ||
                  tab !== undefined ||
                  inline !== undefined
                }
              />
              {count > 1 && (
                <ToolbarItem
                  priority={2}
                  className={partClass("attachment-viewer-pages")}
                  overflow={
                    <>
                      <DropdownMenuLabel
                        className={partClass("attachment-viewer-pages-label")}
                      >
                        {position}
                      </DropdownMenuLabel>
                      <DropdownMenuItem onSelect={() => step(-1)}>
                        <PageIcon back />
                        Previous {noun}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => step(1)}>
                        <PageIcon />
                        Next {noun}
                      </DropdownMenuItem>
                    </>
                  }
                >
                  <PageButton
                    name={`Previous ${noun}`}
                    onClick={() => step(-1)}
                  >
                    <PageIcon back />
                  </PageButton>
                  <span
                    data-slot={slotOf("attachment-viewer-position")}
                    className={partClass("attachment-viewer-position")}
                  >
                    {position}
                  </span>
                  <PageButton name={`Next ${noun}`} onClick={() => step(1)}>
                    <PageIcon />
                  </PageButton>
                </ToolbarItem>
              )}
              <ToolbarButton
                aria-label="Maximize"
                aria-pressed={maximized}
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
                  <OpenedInScope
                    key={`${state?.index}:${file.key ?? file.url ?? file.name}`}
                    itemKey={previewKey(file)}
                  >
                    <ViewerBody file={file} slot={slot} status={status} />
                  </OpenedInScope>
                </ViewerImageContext.Provider>
                <ViewerFooter file={file} status={status} />
              </>
            )}
            {inline !== undefined && (
              <>
                <ViewerImageContext.Provider value={image}>
                  <OpenedInScope
                    key={`${state?.index}:inline`}
                    itemKey={openingKey(inline, state?.index ?? 0)}
                  >
                    <InlineBody
                      source={inline}
                      index={state?.index ?? 0}
                      slot={slot}
                      status={status}
                    />
                  </OpenedInScope>
                </ViewerImageContext.Provider>
                <InlineFooter
                  key={state?.index}
                  source={inline}
                  status={status}
                />
              </>
            )}
            {pair !== undefined && (
              <>
                <ViewerPane>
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
                    solo={solo}
                    onMeasure={(url, size) =>
                      setMeasured((known) => new Map(known).set(url, size))
                    }
                  />
                </ViewerPane>
                <CompareBar
                  pair={pair}
                  mode={pairMode(pair, chosenMode)}
                  onModeChange={setMode}
                  fade={fade}
                  onFade={setFade}
                  solo={solo}
                  onSoloChange={setSolo}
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
