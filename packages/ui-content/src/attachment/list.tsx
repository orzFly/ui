import "#base/attachment-list.css";
import "#look/attachment-list.css";
import { Button } from "@orz/ui/components/button";
import { Card, CardHeader, CardTitle } from "@orz/ui/components/card";
import { Checkbox, SelectSlot } from "@orz/ui/components/checkbox";
import { SelectionBar } from "@orz/ui/components/selection-bar";
import { Timestamp } from "@orz/ui/components/timestamp";
import {
  Toolbar,
  ToolbarItem,
  ToolbarItemText,
} from "@orz/ui/components/toolbar";
import { type Selection, useSelection } from "@orz/ui/hooks/use-selection";
import { useSweepSelect } from "@orz/ui/hooks/use-sweep-select";
import { isolates } from "@orz/ui/lib/bidi";
import { isPlainClick } from "@orz/ui/lib/link";
import { cls, slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  DownloadIcon,
  PaperclipIcon,
} from "lucide-react";
import {
  Fragment,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { formatSize, isImageFile } from "../file-kind.ts";
import { downloadUrlOf } from "../file-url.ts";
import { partClass } from "../names.ts";
import { fileIcon } from "./icon.ts";
import {
  type FileSource,
  useAttachmentViewer,
  useCanPreview,
  useViewHref,
} from "./viewer.tsx";
import { CHECKER } from "./zoom-canvas.tsx";

export type AttachmentItem = FileSource & {
  /** `FileSource`'s `key`, required here: the row's React key, and what a selection holds. */
  key: string | number;
  /** Upload time, as an ISO string; the row prints it when given. */
  createdAt?: string;
};

export type AttachmentListProps = {
  items: AttachmentItem[];
  /** Controls at the end of a row, after its download link: a delete button, say. */
  actions?: (item: AttachmentItem) => ReactNode;
  /** Default "Attachments". */
  title?: ReactNode;
  /**
   * The list's id, for links that jump to it. A card opens when the page's address comes to
   * name it: on its first frame, on `hashchange`, and on a click on a link to it on this page.
   */
  id?: string;
  /**
   * Where the list stands. `"frame"`, the default, is a groove in a surface's flow with a block a
   * file in it. `"card"` is a module on the page's ground: a `Card` whose header, all of it but
   * `listActions`, opens and closes it, and which names its files on that one line while
   * closed. A card never folds; open, it lists every file.
   */
  variant?: "frame" | "card";
  /** A card's open state, when the app holds it. */
  open?: boolean;
  /** Whether a card starts open. Default false. */
  defaultOpen?: boolean;
  /**
   * Called as a card opens or closes. Closing it clears its selection, however it closes, so a
   * closed card holds none.
   */
  onOpenChange?: (open: boolean) => void;
  /**
   * Whether a long list folds to its newest five. Default true; false keeps every row on screen,
   * for a list whose order is the point (a patch series' numbered files). A card never folds.
   */
  fold?: boolean;
  /**
   * Draw images that have a `url` as thumbnails under the rows rather than as rows. Default
   * false. The viewer still pages through the whole list in its own order.
   */
  thumbnails?: boolean;
  /**
   * Let the reader select files: each row's icon gives way to a checkbox, Shift-click selects a
   * range and a drag down the boxes selects every row it crosses. The header becomes a
   * `SelectionBar`, its paperclip the select-all box. Default false.
   */
  selectable?: boolean;
  /** The selected files' keys, when the app holds them. */
  selected?: AttachmentItem["key"][];
  defaultSelected?: AttachmentItem["key"][];
  onSelectedChange?: (selected: AttachmentItem["key"][]) => void;
  /**
   * The actions on the selected files, in the header while any are: `ToolbarButton`s, a delete
   * that asks first. The list does nothing to the files itself. Return the toolbar's parts
   * themselves (a fragment of them, say), in no element of their own, so a narrow header can
   * move them into its ⋯.
   */
  selectionActions?: (items: AttachmentItem[]) => ReactNode;
  /**
   * The actions on every file, at the end of the header while none is selected: `ToolbarButton`s,
   * a Download all. Selecting a file swaps them for `selectionActions`. Return the toolbar's
   * parts themselves (a fragment of them, say), in no element of their own, so a narrow header
   * of a `selectable` list or of a card can move them into its ⋯. A card shows them closed too,
   * and keeps the start of its file names before them: a command's words in a `ToolbarLabel`
   * hide first, under any pointer, its name staying, then the command goes into the ⋯.
   */
  listActions?: (items: AttachmentItem[]) => ReactNode;
  className?: string;
};

// A list can hold hundreds of rows, so what each draws is worked out once.
const ROW = partClass("attachment-list-row");
const SELECT = partClass("attachment-list-select");
const LINK = partClass("attachment-list-link");
const ICON = partClass("attachment-list-icon");
const NAME = partClass("attachment-list-name");
const SIZE = partClass("attachment-list-size");
const TIME = partClass("attachment-list-time");
const DOWNLOAD = partClass("attachment-list-download");
const THUMBNAIL = partClass("attachment-list-thumbnail");
const THUMBNAIL_LINK = partClass("attachment-list-thumbnail-link");
const PICTURE = partClass("attachment-list-picture");
const IMAGE = partClass("attachment-list-image");
const THUMBNAIL_NAME = partClass("attachment-list-thumbnail-name");
const THUMBNAIL_DETAILS = partClass("attachment-list-thumbnail-details");
const THUMBNAIL_SELECT = partClass("attachment-list-thumbnail-select");
const THUMBNAIL_DOWNLOAD = partClass("attachment-list-thumbnail-download");

/** The files' names in a line; one in a script read from the right apart from the commas round it. */
function Names({ items }: { items: readonly { name: string }[] }) {
  if (!items.some(({ name }) => isolates(name)))
    return items.map(({ name }) => name).join(", ");
  return items.map(({ name }, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: two files may share a name
    <Fragment key={i}>
      {i > 0 && ", "}
      {isolates(name) ? <bdi>{name}</bdi> : name}
    </Fragment>
  ));
}

/** Rows a folded list keeps on screen — its newest end. */
const CAP = 5;
/**
 * Below this many hidden rows, folding is a worse deal than the scroll it
 * saves: the toggle is a row of its own and as tall as one (37px), so hiding
 * one row saves nothing at all and hiding two saves a single row's height,
 * both at the price of a click and of the section changing shape the moment
 * a sixth file arrives.
 */
const MIN_HIDDEN = 3;

function AttachmentRow({
  items,
  index,
  actions,
  selection,
}: {
  items: AttachmentItem[];
  index: number;
  actions: AttachmentListProps["actions"];
  selection: Selection<AttachmentItem["key"]> | null;
}) {
  const item = items[index] as AttachmentItem;
  const viewer = useAttachmentViewer();
  const canPreview = useCanPreview(item);
  const href = useViewHref(item);
  const download = downloadUrlOf(item);
  const [hovered, setHovered] = useState(false);
  const boxId = useId();
  const Icon = fileIcon(item);
  const icon = (
    <Icon data-slot={slotOf("attachment-list-icon")} className={ICON} />
  );
  const selected = selection?.isSelected(item.key) ?? false;
  const label = (
    <>
      {!selection && icon}
      <span
        dir="auto"
        data-slot={slotOf("attachment-list-name")}
        className={NAME}
      >
        {item.name}
      </span>
      {item.size !== undefined && (
        <span data-slot={slotOf("attachment-list-size")} className={SIZE}>
          {formatSize(item.size)}
        </span>
      )}
      {item.createdAt !== undefined && (
        <Timestamp value={item.createdAt} className={TIME} />
      )}
    </>
  );
  return (
    <li
      data-slot={slotOf("attachment-list-row")}
      data-sweep-key={selection ? String(item.key) : undefined}
      data-selected={selected || undefined}
      className={ROW}
      onPointerEnter={(e) => {
        if (selection && e.pointerType !== "touch") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
    >
      {selection && (
        // The label is the hit area: the whole gutter, the row's height,
        // rather than a 16px box beside a link. The icon lives in it, so a
        // tap on the icon selects on touch too.
        <label
          data-slot={slotOf("attachment-list-select")}
          htmlFor={boxId}
          data-sweep-start=""
          className={SELECT}
        >
          <SelectSlot
            id={boxId}
            icon={icon}
            revealed={hovered}
            aria-label={`select ${item.name}`}
            checked={selected}
            // The click rather than onCheckedChange: only it carries Shift,
            // and Space clicks too.
            onClick={(e) => selection.toggle(item.key, { extend: e.shiftKey })}
          />
        </label>
      )}
      {href === "" && viewer !== null && canPreview ? (
        // An anchor with nowhere to point has no role and no place in the
        // Tab order, so a file opened only in the viewer would be the
        // mouse's alone.
        <button
          type="button"
          data-slot={slotOf("attachment-list-link")}
          className={LINK}
          onClick={() => viewer.open(items, index)}
        >
          {label}
        </button>
      ) : (
        <a
          data-slot={slotOf("attachment-list-link")}
          href={href === "" ? undefined : href}
          className={LINK}
          onClick={(e) => {
            if (viewer !== null && canPreview && isPlainClick(e)) {
              e.preventDefault();
              viewer.open(items, index);
            }
          }}
        >
          {label}
        </a>
      )}
      {download !== undefined && (
        <Button asChild variant="ghost" size="icon-sm" className={DOWNLOAD}>
          <a
            href={download}
            download={item.name}
            aria-label={`download ${item.name}`}
          >
            <DownloadIcon />
          </a>
        </Button>
      )}
      {actions?.(item)}
    </li>
  );
}

function AttachmentThumbnail({
  items,
  index,
  selection,
}: {
  items: AttachmentItem[];
  index: number;
  selection: Selection<AttachmentItem["key"]> | null;
}) {
  const item = items[index] as AttachmentItem;
  const viewer = useAttachmentViewer();
  const canPreview = useCanPreview(item);
  const href = useViewHref(item);
  const download = downloadUrlOf(item);
  return (
    <div data-slot={slotOf("attachment-list-thumbnail")} className={THUMBNAIL}>
      <a
        data-slot={slotOf("attachment-list-thumbnail-link")}
        href={href === "" ? undefined : href}
        className={THUMBNAIL_LINK}
        onClick={(e) => {
          if (viewer !== null && canPreview && isPlainClick(e)) {
            e.preventDefault();
            viewer.open(items, index);
          }
        }}
      >
        {/* The checker shows where a transparent image has no pixels, as
            the viewer's canvas does; the image keeps its own proportions. */}
        <span
          data-slot={slotOf("attachment-list-picture")}
          className={PICTURE}
          style={CHECKER}
        >
          <img
            data-slot={slotOf("attachment-list-image")}
            src={item.url}
            alt=""
            loading="lazy"
            draggable={false}
            className={IMAGE}
          />
        </span>
        <span
          dir="auto"
          data-slot={slotOf("attachment-list-thumbnail-name")}
          className={THUMBNAIL_NAME}
        >
          {item.name}
        </span>
      </a>
      <span
        data-slot={slotOf("attachment-list-thumbnail-details")}
        className={THUMBNAIL_DETAILS}
      >
        {selection && (
          <Checkbox
            className={THUMBNAIL_SELECT}
            aria-label={`select ${item.name}`}
            checked={selection.isSelected(item.key)}
            onClick={(e) => selection.toggle(item.key, { extend: e.shiftKey })}
          />
        )}
        {item.size !== undefined && <span>{formatSize(item.size)}</span>}
        {download !== undefined && (
          <a
            data-slot={slotOf("attachment-list-thumbnail-download")}
            href={download}
            download={item.name}
            aria-label={`download ${item.name}`}
            className={THUMBNAIL_DOWNLOAD}
          >
            <DownloadIcon />
          </a>
        )}
      </span>
    </div>
  );
}

/** Whether `hash`, a URL's `#…`, names the element whose id is `id`. */
function namesId(hash: string, id: string): boolean {
  const name = hash.slice(1);
  if (name === id) return true;
  try {
    return decodeURIComponent(name) === id;
  } catch {
    return false;
  }
}

/**
 * Calls `onNamed` each time the page's address comes to name `id`: on the
 * first frame, on `hashchange`, and on a plain click on a link to it on this
 * page. That click scrolls to the element again but changes no hash, so
 * `hashchange` alone would leave a card the reader had closed shut under the
 * link that just took them to it.
 */
function useOpenOnHash(id: string | undefined, onNamed: () => void) {
  const latest = useRef(onNamed);
  useLayoutEffect(() => {
    latest.current = onNamed;
  });
  useLayoutEffect(() => {
    if (id === undefined) return;
    if (namesId(location.hash, id)) latest.current();
    const onHashChange = () => {
      if (namesId(location.hash, id)) latest.current();
    };
    // Whatever handled the click before still took the reader there: a
    // router's link calls preventDefault and moves the address itself.
    const onClick = (event: MouseEvent) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        link instanceof HTMLAnchorElement &&
        (link.target === "" || link.target === "_self") &&
        link.origin === location.origin &&
        link.pathname === location.pathname &&
        link.search === location.search &&
        namesId(link.hash, id)
      ) {
        latest.current();
      }
    };
    window.addEventListener("hashchange", onHashChange);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      document.removeEventListener("click", onClick);
    };
  }, [id]);
}

/**
 * How much of the closed card's file names the header keeps before its commands give way: their
 * words, then the commands themselves into the ⋯ menu. The start of the first name.
 */
const SUMMARY_KEEP_CHARS = 10;

// Its commands give up their words under a finger too (`labelCollapse="always"`) before the file
// names give up theirs: a list's actions, a Download all, are what an icon names well enough.
const CARD_BAR = partClass("attachment-list-card-bar");
const CARD_HEADER = partClass("attachment-list-card-header");
const CLIP = partClass("attachment-list-clip");
const HEADING = partClass("attachment-list-heading");
const TITLE = partClass("attachment-list-title");
const COUNT = partClass("attachment-list-count");

/**
 * A list of files. Every row with an address is a real link (so copy-link and
 * middle-click keep working), pointing at the provider's `viewHref` — hence
 * the separate download icon, which is the only way left to save a viewable
 * file. A plain click on anything previewable is hijacked into the viewer,
 * anything else falls through to the browser; a previewable row with no
 * address is a button that opens the viewer. The viewer pages across the
 * whole list.
 */
export function AttachmentList({
  items,
  actions,
  title = "Attachments",
  id,
  variant = "frame",
  open,
  defaultOpen = false,
  onOpenChange,
  fold = true,
  thumbnails = false,
  selectable = false,
  selected,
  defaultSelected,
  onSelectedChange,
  selectionActions,
  listActions,
  className,
}: AttachmentListProps) {
  const card = variant === "card";
  // Not persisted anywhere: expanding is "show me now", not a preference.
  const [expanded, setExpanded] = useState(false);
  const [openState, setOpenState] = useState(defaultOpen);
  const isOpen = !card || (open ?? openState);
  const setOpen = (next: boolean) => {
    if (open === undefined) setOpenState(next);
    onOpenChange?.(next);
  };
  const bodyId = useId();
  const summaryId = useId();
  const keys = useMemo(() => items.map((item) => item.key), [items]);
  const selectionState = useSelection(keys, {
    selected,
    defaultSelected,
    onSelectedChange,
  });
  const selection = selectable ? selectionState : null;
  // A key is a string or a number; the sweep reads it back from the row's
  // attribute as a string.
  const keyOf = useMemo(
    () => new Map(keys.map((key) => [String(key), key])),
    [keys],
  );
  const sweep = useSweepSelect({
    isSelected: selectionState.isSelected,
    paint: selectionState.paint,
    parse: (raw) => keyOf.get(raw) ?? raw,
  });
  useOpenOnHash(card ? id : undefined, () => {
    if (!isOpen) setOpen(true);
  });
  // A closed card shows no rows, so it holds no selection the reader cannot
  // see, however it came to close.
  const anySelected = selectionState.selected.length > 0;
  const clearSelection = selectionState.clear;
  useEffect(() => {
    if (!isOpen && anySelected) clearSelection();
  }, [isOpen, anySelected, clearSelection]);
  if (items.length === 0) return null;

  // Each entry keeps its place in `items`, which is what the viewer pages
  // through, whether it is drawn as a row or as a thumbnail.
  const entries = items.map((item, index) => ({ item, index }));
  const isThumbnail = (item: AttachmentItem) =>
    thumbnails && item.url !== undefined && isImageFile(item);
  const rows = entries.filter(({ item }) => !isThumbnail(item));
  const pictures = entries.filter(({ item }) => isThumbnail(item));

  const collapsible = !card && fold && rows.length >= CAP + MIN_HIDDEN;
  const folded = collapsible && !expanded;
  // The fold takes the head off an unchanged ascending list rather than
  // reversing it: the same array is what the viewer's previous/next page
  // through, and a list that read newest-first here would contradict it.
  const shown = folded ? rows.slice(-CAP) : rows;
  const whole = listActions?.(items);
  const selecting = selection && selection.state !== "none" ? "" : undefined;

  const body = (
    <>
      {shown.length > 0 && (
        <ul
          data-slot={slotOf("attachment-list-rows")}
          className={partClass("attachment-list-rows")}
          onPointerDownCapture={
            selection ? sweep.onPointerDownCapture : undefined
          }
        >
          {shown.map(({ item, index }) => (
            // The viewer pages through the whole list, so a row hands it its
            // place in `items` — the fold's offset put the first visible row
            // somewhere in the middle.
            <AttachmentRow
              key={item.key}
              items={items}
              index={index}
              actions={actions}
              selection={selection}
            />
          ))}
        </ul>
      )}
      {pictures.length > 0 && (
        <div
          data-slot={slotOf("attachment-list-pictures")}
          className={partClass("attachment-list-pictures")}
        >
          {pictures.map(({ item, index }) => (
            <AttachmentThumbnail
              key={item.key}
              items={items}
              index={index}
              selection={selection}
            />
          ))}
        </div>
      )}
    </>
  );

  const clip = (
    <PaperclipIcon
      data-slot={slotOf("attachment-list-clip")}
      className={CLIP}
    />
  );
  const count = (
    <span data-slot={slotOf("attachment-list-count")} className={COUNT}>
      {items.length}
    </span>
  );

  if (card) {
    // Hidden from a screen reader: the toggle is named after the title and
    // the count whatever the bar shows, and described by the summary while
    // the card is closed.
    const name = (
      <ToolbarItem
        flex
        minWidth={80}
        keepChars={SUMMARY_KEEP_CHARS}
        className={HEADING}
        aria-hidden
      >
        <CardTitle className={partClass("attachment-list-card-title")}>
          {title}
        </CardTitle>
        {count}
        {!isOpen && (
          // Words only, in the list's order: the files are links once open.
          // Only the room the title and the count leave, down to the start of
          // the first name.
          <ToolbarItemText
            id={summaryId}
            // `auto` reads past what is in a `<bdi>`.
            dir={isolates(items[0]?.name ?? "") ? "rtl" : "auto"}
            className={partClass("attachment-list-names")}
          >
            <Names items={items} />
          </ToolbarItemText>
        )}
      </ToolbarItem>
    );
    return (
      <Card
        id={id}
        data-state={isOpen ? "open" : "closed"}
        data-selecting={selecting}
        className={clsx(partClass("attachment-list", { variant }), className)}
      >
        <CardHeader className={CARD_HEADER}>
          <button
            type="button"
            data-slot={slotOf("attachment-list-toggle")}
            aria-expanded={isOpen}
            aria-controls={bodyId}
            aria-describedby={isOpen ? undefined : summaryId}
            onClick={() => setOpen(!isOpen)}
            className={partClass("attachment-list-toggle")}
          >
            <ChevronRightIcon
              data-slot={slotOf("attachment-list-chevron")}
              aria-hidden
              className={partClass("attachment-list-chevron")}
            />
            <span
              data-slot={slotOf("attachment-list-toggle-label")}
              className={partClass("attachment-list-toggle-label")}
            >
              {title} {items.length}
            </span>
          </button>
          {selection && isOpen ? (
            <SelectionBar
              pane={false}
              size="sm"
              labelCollapse="always"
              className={CARD_BAR}
              count={selection.selected.length}
              total={items.length}
              onSelectAll={selection.toggleAll}
              onClear={selection.clear}
              icon={clip}
              idle={
                <>
                  {name}
                  {whole}
                </>
              }
            >
              {selectionActions?.(
                items.filter((item) => selection.isSelected(item.key)),
              )}
            </SelectionBar>
          ) : (
            <Toolbar
              pane={false}
              size="sm"
              labelCollapse="always"
              className={CARD_BAR}
            >
              {/* The selection bar's box cell, so the paperclip and the
                  title after it stand in one place as the bar turns into a
                  selection bar and back. */}
              <span
                data-slot={slotOf("selection-bar-box")}
                className={cls("orz-selection-bar-box")}
              >
                {clip}
              </span>
              {name}
              {whole}
            </Toolbar>
          )}
        </CardHeader>
        <div id={bodyId} hidden={!isOpen}>
          {body}
        </div>
      </Card>
    );
  }

  const wholeActions = whole != null && typeof whole !== "boolean" && (
    <span
      data-slot={slotOf("attachment-list-actions")}
      className={partClass("attachment-list-actions")}
    >
      {whole}
    </span>
  );

  return (
    <section
      data-slot={slotOf("attachment-list")}
      data-selecting={selecting}
      className={clsx(partClass("attachment-list", { variant }), className)}
      id={id}
    >
      {selection ? (
        <SelectionBar
          className={partClass("attachment-list-bar")}
          count={selection.selected.length}
          total={items.length}
          onSelectAll={selection.toggleAll}
          onClear={selection.clear}
          icon={clip}
          idle={
            <>
              {/* The room the actions leave, down to a title's worth. */}
              <ToolbarItem flex minWidth={80} className={HEADING}>
                <span
                  data-slot={slotOf("attachment-list-title")}
                  className={TITLE}
                >
                  {title}
                </span>
                {count}
              </ToolbarItem>
              {whole}
            </>
          }
        >
          {selectionActions?.(
            items.filter((item) => selection.isSelected(item.key)),
          )}
        </SelectionBar>
      ) : (
        <div
          data-slot={slotOf("attachment-list-lid")}
          className={partClass("attachment-list-lid")}
        >
          {clip}
          <span data-slot={slotOf("attachment-list-title")} className={TITLE}>
            {title}
          </span>
          {count}
          {wholeActions}
        </div>
      )}
      {collapsible && (
        <button
          type="button"
          data-slot={slotOf("attachment-list-fold")}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className={partClass("attachment-list-fold")}
          data-testid="attachment-fold-toggle"
        >
          {folded ? (
            <>
              <ChevronDownIcon />
              Show {rows.length - CAP} more
            </>
          ) : (
            <>
              <ChevronUpIcon />
              Show less
            </>
          )}
        </button>
      )}
      {body}
    </section>
  );
}
