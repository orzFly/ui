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
import { isPlainClick } from "@orz/ui/lib/link";
import { cn } from "@orz/ui/lib/utils";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  DownloadIcon,
  PaperclipIcon,
} from "lucide-react";
import {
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
   * Where the list stands. `"frame"`, the default, is a block in a surface's flow under a grey
   * lid. `"card"` is a module on the page's ground: a `Card` whose header, all of it but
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

// A selected row takes a listbox's picked look, as `ListItem` draws it.
const SELECTED_ROW =
  "data-selected:bg-accent data-selected:text-accent-foreground data-selected:state-cue data-selected:hover:bg-accent raymond:data-selected:bg-primary raymond:data-selected:hover:bg-primary raymond:data-selected:text-primary-foreground raymond:data-selected:[--ring:var(--primary-foreground)] raymond:data-selected:[--foreground:var(--primary-foreground)] raymond:data-selected:[--muted-foreground:var(--primary-foreground)] raymond:data-selected:[--border:var(--primary-foreground)]";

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
  const icon = <Icon className="size-4 shrink-0 text-muted-foreground" />;
  const selected = selection?.isSelected(item.key) ?? false;
  const rowClass = cn(
    "flex min-w-0 flex-1 items-center gap-2 py-2 text-ui",
    !selection && "pl-3",
  );
  const label = (
    <>
      {!selection && icon}
      <span className="truncate font-medium hover:underline">{item.name}</span>
      {item.size !== undefined && (
        <span className="ml-auto shrink-0 text-ui-sm text-muted-foreground">
          {formatSize(item.size)}
        </span>
      )}
      {/* Hidden below `sm`: the whole section is ~360px there, and a third
          right-hand column would eat the filename, which is the one thing on
          the row nothing else replaces. */}
      {item.createdAt !== undefined && (
        <Timestamp
          value={item.createdAt}
          className="hidden shrink-0 text-ui-sm text-muted-foreground sm:inline"
        />
      )}
    </>
  );
  return (
    <li
      data-sweep-key={selection ? String(item.key) : undefined}
      data-selected={selected ? "" : undefined}
      // On touch the touch spacing tall, as a ListItem that holds a control
      // is, so the actions of rows stacked share no tap.
      className={cn(
        "flex items-center hover:bg-muted/40 touch:min-h-touch raymond:hover:bg-transparent",
        SELECTED_ROW,
      )}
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
          htmlFor={boxId}
          data-sweep-start=""
          className="flex shrink-0 cursor-pointer items-center self-stretch pr-2 pl-3"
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
          className={cn(rowClass, "cursor-pointer text-left")}
          onClick={() => viewer.open(items, index)}
        >
          {label}
        </button>
      ) : (
        <a
          href={href === "" ? undefined : href}
          className={rowClass}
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
        <Button
          asChild
          variant="ghost"
          size="icon-sm"
          className="mr-2 ml-1 text-muted-foreground"
        >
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
  // The picture and the name read the link's hover as `[:where(.group):hover_&]:`, never
  // `group-hover:`, whose `.part:is(… *)` restyled everything in any group the pointer crossed.
  return (
    <div className="flex w-40 min-w-0 flex-col">
      <a
        href={href === "" ? undefined : href}
        className="group flex min-w-0 flex-col gap-1"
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
          className="flex h-24 items-center justify-center overflow-hidden rounded-item ring-1 ring-border [@media(hover:hover)]:[:where(.group):hover_&]:ring-foreground/40 raymond:rounded-none raymond:p-0.5 raymond:shadow-sunken raymond:ring-0"
          style={CHECKER}
        >
          <img
            src={item.url}
            alt=""
            loading="lazy"
            draggable={false}
            className="max-h-full max-w-full object-contain"
          />
        </span>
        <span className="truncate font-medium text-ui-sm [@media(hover:hover)]:[:where(.group):hover_&]:underline">
          {item.name}
        </span>
      </a>
      <span className="flex items-center gap-1 text-muted-foreground text-ui-sm">
        {selection && (
          <Checkbox
            className="mr-1"
            aria-label={`select ${item.name}`}
            checked={selection.isSelected(item.key)}
            onClick={(e) => selection.toggle(item.key, { extend: e.shiftKey })}
          />
        )}
        {item.size !== undefined && <span>{formatSize(item.size)}</span>}
        {download !== undefined && (
          <a
            href={download}
            download={item.name}
            aria-label={`download ${item.name}`}
            className="ml-auto p-0.5 hover:text-foreground"
          >
            <DownloadIcon className="size-3.5" />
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

// Under raymond the header is the group box's legend, as a card's is. The
// toggle and the bar mask the frame running through them in the card's face,
// whatever gaps the bar leaves between its parts at a pointer's sizes, and
// the frame's line is drawn again where the bar has room to spare: across the
// title's item, behind its words, and in a spacer. Drawn over the header's
// whole height, at the middle the card's frame runs through.
const LEGEND_RULE =
  "raymond:bg-[linear-gradient(to_bottom,transparent_50%,var(--3d-shadow)_50%,var(--3d-shadow)_calc(50%+1px),var(--3d-highlight)_calc(50%+1px),var(--3d-highlight)_calc(50%+2px),transparent_calc(50%+2px))]";
// The words on that line mask it, with half the gap between them on either
// side, as a card's legend does.
const LEGEND_WORDS =
  "raymond:bg-card raymond:[outline:calc(var(--spacing)*1)_solid_var(--card)]";
/**
 * How much of the closed card's file names the header keeps before its commands give way: their
 * words, then the commands themselves into the ⋯ menu. The start of the first name.
 */
const SUMMARY_KEEP_CHARS = 10;

// A card's header is a toolbar laid over its toggle: the toggle's hit area
// covers the header, and the bar lets every press through to it but on its
// commands. Its commands give up their words under a finger too
// (`labelCollapse="always"`) before the file names give up theirs: a list's
// actions, a Download all, are what an icon names well enough.
const CARD_BAR =
  "pointer-events-none relative z-1 min-w-0 flex-1 p-0 raymond:bg-card [&_:is(a,button,input,label,select,textarea,[tabindex])]:pointer-events-auto raymond:**:data-[slot=toolbar-spacer]:self-stretch raymond:**:data-[slot=toolbar-spacer]:bg-[linear-gradient(to_bottom,transparent_50%,var(--3d-shadow)_50%,var(--3d-shadow)_calc(50%+1px),var(--3d-highlight)_calc(50%+1px),var(--3d-highlight)_calc(50%+2px),transparent_calc(50%+2px))]";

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
          className="divide-y raymond:divide-y-0"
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
          className={cn(
            "flex flex-wrap gap-3 p-3",
            shown.length > 0 && "border-t raymond:border-t-0",
          )}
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

  if (card) {
    const clip = <PaperclipIcon className="size-3.5 text-muted-foreground" />;
    // Hidden from a screen reader: the toggle is named after the title and
    // the count whatever the bar shows, and described by the summary while
    // the card is closed.
    const name = (
      <ToolbarItem
        flex
        minWidth={80}
        keepChars={SUMMARY_KEEP_CHARS}
        className={cn(
          "gap-2 self-stretch px-1 raymond:bg-clip-content",
          LEGEND_RULE,
        )}
        aria-hidden
      >
        <CardTitle className={cn("shrink-0", LEGEND_WORDS)}>{title}</CardTitle>
        <span
          className={cn(
            "shrink-0 text-muted-foreground tabular-nums",
            LEGEND_WORDS,
          )}
        >
          {items.length}
        </span>
        {!isOpen && (
          // Words only, in the list's order: the files are links once open.
          // Only the room the title and the count leave, down to the start of
          // the first name; under raymond only as wide as its words, the
          // frame's line after them.
          <ToolbarItemText
            id={summaryId}
            className={cn(
              "ml-1 flex-1 basis-0 text-muted-foreground raymond:ml-0 raymond:pl-1 raymond:flex-initial raymond:basis-auto",
              LEGEND_WORDS,
            )}
          >
            {items.map((item) => item.name).join(", ")}
          </ToolbarItemText>
        )}
      </ToolbarItem>
    );
    return (
      <Card
        id={id}
        data-state={isOpen ? "open" : "closed"}
        data-selecting={selecting}
        // As tall as the header's toolbar, which a style that draws the
        // card's frame through the header's middle reads too. Closed under
        // raymond, the group box shuts to a strip under its legend, its foot
        // clear of the bar that masks the frame.
        className={cn(
          "gap-0 py-0 [--card-header-h:--spacing(8)] raymond:data-[state=closed]:pb-1.5",
          className,
        )}
      >
        <CardHeader
          className={cn(
            // The toggle, the header's one button of its own, takes the
            // header's hover, and its focus ring goes round the header above
            // the bar, which would otherwise cover it where a style masks the
            // card's frame with it.
            "relative flex-nowrap gap-0 py-0 pr-1.5 after:pointer-events-none after:absolute after:inset-0 after:z-2 after:content-[''] has-[>button:hover]:bg-muted/40 has-[>button:focus-visible]:after:focus-ring-inset raymond:has-[>button:hover]:bg-transparent",
            !isOpen && "border-b-0",
          )}
        >
          <button
            type="button"
            data-slot="attachment-list-toggle"
            aria-expanded={isOpen}
            aria-controls={bodyId}
            aria-describedby={isOpen ? undefined : summaryId}
            onClick={() => setOpen(!isOpen)}
            className="flex shrink-0 cursor-pointer items-center self-stretch text-muted-foreground outline-none before:absolute before:inset-0 before:content-[''] hover:text-foreground raymond:bg-card"
          >
            <ChevronRightIcon
              aria-hidden
              className={cn(
                "size-4 transition-transform duration-150 motion-reduce:transition-none raymond:hidden",
                isOpen && "rotate-90",
              )}
            />
            {/* Under raymond the tree view's 9px box, as NavList's toggle
                draws it: a minus open, a plus closed. */}
            <span
              aria-hidden
              className={cn(
                "relative hidden size-[9px] shrink-0 border border-(--3d-shadow) bg-(--window) before:absolute before:inset-x-px before:top-[3px] before:h-px before:bg-foreground after:absolute after:inset-y-px after:left-[3px] after:w-px after:bg-foreground raymond:block",
                isOpen && "after:hidden",
              )}
            />
            <span className="sr-only">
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
              <span className="flex size-8 shrink-0 items-center justify-center touch:w-touch">
                {clip}
              </span>
              {name}
              {whole}
            </Toolbar>
          )}
        </CardHeader>
        {/* Under raymond the rows are a list view inside the group box: a
            sunken well in the window colour, as the frame's are. */}
        <div
          id={bodyId}
          hidden={!isOpen}
          className="raymond:mx-(--card-spacing) raymond:mb-(--card-spacing) raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken"
        >
          {body}
        </div>
      </Card>
    );
  }

  const wholeActions = whole != null && typeof whole !== "boolean" && (
    <span
      data-slot="attachment-list-actions"
      className="ml-auto flex shrink-0 items-center gap-0.5"
    >
      {whole}
    </span>
  );

  return (
    // Under raymond the list is a list view: a sunken well in the window
    // colour, its title on a band of the face across the top, and its rows
    // on the well unruled, as Explorer's details view draws files.
    <section
      data-selecting={selecting}
      className={cn(
        "rounded-frame ring-1 ring-border raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken raymond:ring-0",
        className,
      )}
      id={id}
    >
      {selection ? (
        <SelectionBar
          edge="bottom"
          // The box's cell centres on the rows' icons.
          className="bg-muted/40 px-1"
          count={selection.selected.length}
          total={items.length}
          onSelectAll={selection.toggleAll}
          onClear={selection.clear}
          icon={<PaperclipIcon className="size-3.5 text-muted-foreground" />}
          idle={
            <>
              {/* The room the actions leave, down to a title's worth. */}
              <ToolbarItem flex minWidth={80} className="gap-2 px-1">
                <span className="truncate font-medium">{title}</span>
                <span className="text-muted-foreground">{items.length}</span>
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
        <div className="flex items-center gap-2 border-b bg-muted/40 px-3 py-1.5 text-ui raymond:border-b-0 raymond:bg-(--3d-face)">
          <PaperclipIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">{title}</span>
          <span className="text-muted-foreground">{items.length}</span>
          {wholeActions}
        </div>
      )}
      {collapsible && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center gap-1 border-b px-3 py-2 text-ui-sm text-muted-foreground touch:min-h-touch hover:bg-muted/40 hover:text-foreground raymond:border-b-0 raymond:hover:bg-transparent"
          data-testid="attachment-fold-toggle"
        >
          {folded ? (
            <>
              <ChevronDownIcon className="size-3.5" />
              Show {rows.length - CAP} more
            </>
          ) : (
            <>
              <ChevronUpIcon className="size-3.5" />
              Show less
            </>
          )}
        </button>
      )}
      {body}
    </section>
  );
}
