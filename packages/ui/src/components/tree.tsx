import "#base/tree.css";
import "#look/tree.css";
import { clsx } from "clsx";
import { ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";
import { Slot } from "radix-ui";
import * as React from "react";

import { useSweepSelect } from "../hooks/use-sweep-select.ts";
import { arrowAlong, isRtl } from "../lib/direction.ts";
import {
  edgeScrollBy,
  roomAlong,
  scrollerEdges,
  scrollerOf,
} from "../lib/edge-scroll.ts";
import { isShortcut } from "../lib/keyboard.ts";
import { isPlainPress } from "../lib/link.ts";
import {
  documentOf,
  isElement,
  isNode,
  windowOf,
} from "../lib/other-window.ts";
import {
  ancestorsOf,
  matchAncestors,
  moveTarget,
  outermost,
  type TreeAnyRow,
  type TreeDropZone,
  type TreeFilterMode,
  type TreeHeadingRow,
  type TreeLoadingRow,
  type TreeMoveTarget,
  type TreeNode,
  type TreeRow,
  visibleRows,
} from "../lib/tree-rows.ts";
import {
  maxPins,
  mountedSegments,
  pinnedRows,
  revealTop,
  segmentsWithin,
  TREE_INITIAL_ROWS,
  TREE_VIRTUALIZE_ABOVE,
  type TreeSegment,
  type TreeView,
  windowRange,
} from "../lib/tree-window.ts";
import { cls, partClass, sel, setSlot, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import { SelectSlot } from "./checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./dropdown-menu.tsx";
import { Input } from "./input.tsx";
import { Popover, PopoverAnchor, PopoverContent } from "./popover.tsx";
import { Skeleton } from "./skeleton.tsx";

/** What a row's render function knows about the row it draws. */
export interface TreeRowState {
  level: number;
  branch: boolean;
  expanded: boolean;
  current: boolean;
  /** The filter matches the row's node. */
  match: boolean;
  /** The row is drawn as a pinned copy at the top, not in its place. */
  pinned: boolean;
  /** The row is in a `selectable` tree's selection. */
  selected: boolean;
}

type TreeAlign = "nearest" | "start" | "center";

/** Scrolling a tree on the app's word. */
export interface TreeHandle {
  /**
   * Opens the way to `id` and scrolls its row into sight below the pins, or below its section's
   * heading when it is the section's first row. Moves neither the focus nor `current`; does
   * nothing for an id the tree does not hold.
   */
  scrollToItem(id: string, align?: TreeAlign): void;
  /** Opens the rename field on `id`: its ancestors open, it scrolls into view, the field takes the focus. */
  rename(id: string): void;
}

/** What a row's menu can do to its row, each present only when the tree can do it there. */
export interface TreeMenuActions<T> {
  /**
   * What the menu acts on: the whole selection, less what a selected branch already holds,
   * when the menu's row is selected; otherwise the row alone.
   */
  items: readonly T[];
  /** Adds the row to the selection, in a `selectable` tree, while it is not selected. */
  select?: () => void;
  /** Takes the row out of the selection while it is selected. */
  deselect?: () => void;
  /** Empties the selection while it holds anything. */
  clearSelection?: () => void;
  /** Opens the rename field, when `items` is the row alone and it can be renamed. */
  rename?: () => void;
  /** Cuts `items`, when each of them can be dragged. */
  cut?: () => void;
  /** Moves what is cut to this row, when it can go there. */
  paste?: () => void;
}

export interface TreeLabels {
  /** The rename field's name. Default `Rename ${name}`. */
  renameItem: (name: string) => string;
  /** The ⋯ button's name. Default `Actions for ${name}`. */
  rowActions: (name: string) => string;
}

const LABELS: TreeLabels = {
  renameItem: (name) => `Rename ${name}`,
  rowActions: (name) => `Actions for ${name}`,
};

interface RowContext {
  row: TreeRow<unknown>;
  pinned: boolean;
  current: boolean;
  currentToken: "page" | "location";
  tabStop: boolean;
  busy: boolean;
  /** A grouping node takes `draggable`; a link drags already. */
  draggable: boolean;
  menu: boolean;
  selectable: boolean;
  selected: boolean;
  register: (id: string, el: HTMLElement | null) => void;
  activate: (event: React.MouseEvent<HTMLElement>, place: boolean) => void;
}

const TreeRowContext = React.createContext<RowContext | null>(null);

/** How long typed characters add up to one search, as the APG's tree view waits. */
const TYPEAHEAD_MS = 500;
/** How long a drag rests on a closed branch before it opens. */
const HOVER_OPEN_MS = 700;
/** The type a drag from a tree carries, so a tree knows its own drags from any other. */
const DRAG_TYPE = "application/x-orz-tree";

/** The label's text, the name a row shows when the app gives no `textValue`. */
const labelText = (el: Element | null | undefined) =>
  ((el?.querySelector(sel("orz-tree-label")) ?? el)?.textContent ?? "").trim();

const idOf = (row: TreeRow<unknown>) => (row.item as TreeNode<unknown>).id;

function nodeOf<T extends TreeNode<T>>(
  nodes: readonly T[],
  id: string,
): T | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const below = node.children && nodeOf(node.children, id);
    if (below) return below;
  }
  return undefined;
}

/** What a tree holds and shows of it. */
interface Shown<T> {
  items: readonly T[];
  rows: readonly TreeAnyRow<T>[];
  /** Each row's place among `rows`, by its id. */
  indexOf: ReadonlyMap<string, number>;
}

/**
 * The row in sight that the focus on `id` goes to as the tree turns from `was` into `now`,
 * `came` holding the new ids by the old. The row itself; or the branch it is in, where that is
 * closed or new to it; or, left out by the filter where it stands, the row that takes its place,
 * the next below or else the nearest above. Null when no row is in sight, undefined when the
 * items no longer hold the row.
 */
function rowFor<T extends TreeNode<T>>(
  id: string,
  was: Shown<T>,
  now: Shown<T>,
  came: ReadonlyMap<string, string>,
): string | null | undefined {
  const newId = (old: string) => came.get(old) ?? old;
  const inSight = (old: string) => now.indexOf.has(newId(old));
  if (inSight(id)) return newId(id);
  const before = ancestorsOf(was.items, id);
  const above = ancestorsOf(now.items, newId(id));
  if (!above) {
    // Under a branch with a new id a row may have one too, which the app
    // was not asked for.
    const branch = before?.findLast((up) => came.has(up));
    return branch === undefined ? undefined : rowFor(branch, was, now, came);
  }
  const branch = above.findLast((up) => now.indexOf.has(up));
  if (branch !== undefined) {
    const row = now.rows[now.indexOf.get(branch) ?? -1];
    const closed = row?.kind === "item" && !row.expanded;
    if (closed || !before?.some((up) => newId(up) === branch)) return branch;
  }
  const at = was.indexOf.get(id) ?? -1;
  const stays = (row: TreeAnyRow<T>) =>
    row.kind === "item" && inSight(row.item.id);
  const next =
    was.rows.slice(at + 1).find(stays) ??
    was.rows.slice(0, Math.max(at, 0)).findLast(stays) ??
    now.rows.find((row) => row.kind === "item");
  return next?.kind === "item" ? newId(next.item.id) : null;
}

/**
 * Where the scroller's viewport lies over the rows, read from the rectangles
 * each time rather than kept as an offset, so content above the tree growing
 * or shrinking puts nothing out of step.
 */
function viewOf(
  tree: HTMLElement,
  scroller: HTMLElement | undefined,
): TreeView {
  const rect = tree.getBoundingClientRect();
  // The rows start inside the tree's own border and padding.
  const rowsTop =
    rect.top +
    tree.clientTop +
    (Number.parseFloat(getComputedStyle(tree).paddingTop) || 0);
  if (!scroller) {
    return {
      top: -rowsTop,
      height: tree.ownerDocument.defaultView?.innerHeight ?? 0,
    };
  }
  return {
    top: scroller.getBoundingClientRect().top + scroller.clientTop - rowsTop,
    height: scroller.clientHeight,
  };
}

/** An icon's width, the room a selectable tree keeps before a label with none. */
const ICON_PX = 16;

/**
 * Where a row's leading icon stands, across: the item's first child, or the room a selectable
 * tree keeps before a label that leads. Viewport coordinates, with the item's gap, and how far
 * in from the row's start that is.
 */
function iconPlace(row: Element) {
  const item = row.querySelector(sel("orz-tree-item"));
  const first = item?.firstElementChild;
  if (!item || !first) return undefined;
  const style = windowOf(item).getComputedStyle(item);
  const gap = Number.parseFloat(style.columnGap) || 0;
  const rtl = style.direction === "rtl";
  const rect = first.getBoundingClientRect();
  const labelled = first.classList.contains(cls("orz-tree-label"));
  const left = !labelled
    ? rect.left
    : rtl
      ? rect.right + gap
      : rect.left - gap - ICON_PX;
  const right = labelled ? left + ICON_PX : rect.right;
  const box = row.getBoundingClientRect();
  return { left, right, gap, start: rtl ? box.right - right : left - box.left };
}

/** Whether a point is on a row's icon, or within half a gap of it, at the row's full height. */
function iconHit(row: Element, x: number, y: number) {
  const place = iconPlace(row);
  if (!place) return false;
  const rect = row.getBoundingClientRect();
  return (
    x >= place.left - place.gap / 2 &&
    x <= place.right + place.gap / 2 &&
    y >= rect.top &&
    y <= rect.bottom
  );
}

/** Whether the browser shows `el`'s focus; yes where it cannot say. */
function focusShows(el: Element) {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true;
  }
}

/** A real row's height, or 0 with none mounted or no layout. */
const measureRow = (tree: HTMLElement) =>
  tree
    .querySelector(`${sel("orz-tree-row")}:not([data-pinned])`)
    ?.getBoundingClientRect().height ?? 0;

/** The part of a tree on screen, and its rows' height; neither until it is measured. */
interface TreePlace {
  view?: TreeView;
  rowHeight?: number;
}
const NO_PLACE: TreePlace = {};

/**
 * The part of the tree on screen and its rows' height, followed through the
 * scroller's scrolling and every resize while `enabled`, and unknown
 * until measured. `update` reads them again at once, after a scroll the tree
 * made itself, so no frame paints the rows of the place it left.
 *
 * It is no state of the caller's: `TreeWindow` hears it, and draws the rows
 * alone, where a tree that kept it drew itself again at every scroll.
 */
function useTreeViewport(
  tree: React.RefObject<HTMLDivElement | null>,
  enabled: boolean,
) {
  const [viewport] = React.useState(() => {
    let place = NO_PLACE;
    const heard = new Set<(place: TreePlace) => void>();
    return {
      get place() {
        return place;
      },
      move(next: TreePlace) {
        const { view = place.view, rowHeight = place.rowHeight } = next;
        const still =
          view?.top === place.view?.top && view?.height === place.view?.height;
        if (still && rowHeight === place.rowHeight) return;
        place = { view: still ? place.view : view, rowHeight };
        for (const hear of heard) hear(place);
      },
      forget() {
        place = NO_PLACE;
        for (const hear of heard) hear(place);
      },
      follow(hear: (place: TreePlace) => void) {
        heard.add(hear);
        hear(place);
        return () => {
          heard.delete(hear);
        };
      },
      update: () => {},
      /** Reads the rows' height as they are in the document now. */
      measure: () => {},
    };
  });

  React.useLayoutEffect(() => {
    const el = tree.current;
    if (!enabled || !el) return;
    const scroller = scrollerOf(el);
    const read = () => {
      const view = viewOf(el, scroller);
      viewport.move({ view, rowHeight: measureRow(el) || undefined });
    };
    viewport.update = read;
    viewport.measure = () =>
      viewport.move({ rowHeight: measureRow(el) || undefined });
    read();
    const win = el.ownerDocument.defaultView ?? window;
    const target = scroller ?? win;
    target.addEventListener("scroll", read, { passive: true });
    win.addEventListener("resize", read);
    // The tree's height follows its rows', so a change of pointer that
    // resizes them is heard here too.
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(read);
    observer?.observe(el);
    if (scroller) observer?.observe(scroller);
    return () => {
      target.removeEventListener("scroll", read);
      win.removeEventListener("resize", read);
      observer?.disconnect();
      viewport.update = () => {};
      viewport.measure = () => {};
      viewport.forget();
    };
  }, [tree, enabled, viewport]);

  return viewport;
}

/** What a drop where a drag is would do. */
interface TreeDrop {
  target: TreeMoveTarget;
  /** The row whose upper edge takes the line for a drop first into an open branch. */
  first?: string;
}

/** The `data-drop-*` marks a drop draws, by row: an item's id, a section's, or `loading:` and its branch's. */
type DropMarks = ReadonlyMap<string, readonly string[]>;
const NO_MARKS: DropMarks = new Map();

/**
 * The drop a drag is over, and the marks it draws. No state of the tree's: each row hears its
 * own, so a drag, and the scroll near an edge that carries the rows under it, draws again only
 * the rows whose marks change.
 */
function useTreeDrop() {
  const [drops] = React.useState(() => {
    let marks = NO_MARKS;
    const heard = new Set<() => void>();
    return {
      drop: undefined as TreeDrop | undefined,
      draw(next: DropMarks) {
        if (next === marks) return;
        marks = next;
        for (const hear of heard) hear();
      },
      // A text, so a row whose marks are the same is left alone.
      marksOf: (row: string) => marks.get(row)?.join(" ") ?? "",
      follow(hear: () => void) {
        heard.add(hear);
        return () => {
          heard.delete(hear);
        };
      },
    };
  });
  return drops;
}

/** The marks on `row` as attributes. A pinned copy shows only a drop into its branch. */
function useDropMarks(
  drops: ReturnType<typeof useTreeDrop>,
  row: string,
  pinned = false,
) {
  const marks = React.useSyncExternalStore(
    drops.follow,
    () => drops.marksOf(row),
    () => "",
  );
  return Object.fromEntries(
    marks
      .split(" ")
      .filter((mark) => mark !== "" && (!pinned || mark === "target"))
      .map((mark) => [`data-drop-${mark}`, ""]),
  );
}

/** Draws `children` for the place `viewport` is at, again each time it moves. */
function TreeWindow({
  viewport,
  children,
}: {
  viewport: ReturnType<typeof useTreeViewport>;
  children: (place: TreePlace) => React.ReactNode;
}) {
  const [place, setPlace] = React.useState(viewport.place);
  React.useLayoutEffect(() => viewport.follow(setPlace), [viewport]);
  // The first rows mount unmeasured; they are measured before they paint. And
  // at every window after: with the layout asked for as the rows go in, Chromium
  // lights the one a scroll brings under a still pointer, where it left one in
  // two unlit until the pointer moved.
  React.useLayoutEffect(() => viewport.measure());
  return children(place);
}

/**
 * Places nested as deep as their data goes, each branch opened and closed by the reader: an
 * app's folders, a host's machines, a file's parts. `items` are the roots, each a `TreeNode`;
 * `children` renders a `TreeItem` for each node on screen, the tree drawing the indent, the
 * toggle and the lines around it. Name it with `aria-label` or `aria-labelledby`, and put it in a
 * `nav`.
 *
 * `current` is the id of the place on screen: its ancestors open when it changes, and it takes
 * the keyboard first. `expanded` with `onExpandedChange` holds the open branches, or
 * `defaultExpanded` seeds them. A branch with `hasChildren` and no `children` calls
 * `onExpandedChange` when opened and shows a row reading `loadingLabel` until its children
 * come. `filter` shows the nodes it matches and their ancestors, opened, and nothing else; with
 * `filterMode` `"expand"` every node stays, the matches' ancestors opened as well as the reader's
 * own branches, and with `"collapse"` only theirs. In those two the reader opens and closes
 * branches for the search alone, and clearing the filter brings back the branches from before.
 * Each new `filter` function is a new search, so memoize it.
 *
 * A root with `section` set heads a section: the tree draws its text over the section's
 * children, which stand as roots, in a group a screen reader hears by that name. The keyboard,
 * type-ahead and a selection run across sections as one list and pass over the headings; a
 * section with no row to show draws no heading, and under `stickyBranches` the heading pins
 * over its branches.
 *
 * The tree scrolls in its nearest scrolling ancestor, or the page. `virtualize` mounts only the
 * rows near the screen, by default once a few hundred rows show; the browser's find in page
 * sees no others. Typing a row's first letters jumps to it, read from `textValue` when given and
 * otherwise from the mounted rows' `TreeLabel`. `stickyBranches` pins the open branches above
 * the rows on screen to the top as copies for the pointer; the keyboard and a screen reader stay
 * on the real rows, and a copy shows the focus of the row it covers. `current` scrolls into sight in the scrolling ancestor, never the page,
 * unless `revealCurrent` is false. `handle` takes a `TreeHandle` to scroll to a row, the page
 * included.
 *
 * The tree changes no data of its own. `onRename` lets the reader rename a row in place (F2,
 * the menu's `rename`, `handle.rename`), the field starting from `renameValue` with
 * `renameSelection` selected and showing what `validateName` says against a name. `onMove` lets
 * the reader drag rows, or cut and paste them, to a `TreeMoveTarget` that `canDrop` accepts for
 * each; it hears the whole group at once. `menu` draws a ⋯ button at each row's end that opens
 * the items it returns, and Shift+F10 and the menu key open it on the focused row; a right click
 * stays the browser's. `onRename` may return the row's new id and `onMove` the moved rows', which
 * the focus and the selection follow, once `items` hold them: at once, or when the app's server
 * has answered. Until then the row keeps both under its old id, and for good if the app refuses.
 * A row whose new name the filter leaves out gives the focus to the row that takes its place, or
 * to the tree itself, while it stays mounted, when no row is left.
 *
 * `selectable` lets the reader select several rows, held in `selected` with `onSelectedChange`
 * or seeded by `defaultSelected`, in the order they show. A checkbox stands in for a row's icon
 * under the pointer and on a selected row; Space, Shift with the arrows and Ctrl/⌘+A select from
 * the keyboard, and the menu's `select` on touch, after which a tap toggles a row. A press on a
 * row's icon dragged down or up the rows selects every row it crosses, or deselects them from a
 * selected row, scrolling at the scroller's edges on the way. A click on a row's name still goes
 * to its place, and a drag from it still moves the row. Dragging a selected row, cutting it or
 * opening its menu acts on the whole selection; a row that leaves the screen leaves the
 * selection.
 * `onShownChange` hands over the rows on screen, which a select-all takes.
 */
function Tree<T extends TreeNode<T>>({
  items,
  children,
  current,
  currentToken = "page",
  expanded: expandedProp,
  defaultExpanded,
  onExpandedChange,
  filter,
  filterMode = "hide",
  loadingLabel = "Loading…",
  virtualize = "auto",
  stickyBranches = false,
  textValue,
  revealCurrent = true,
  handle,
  onRename,
  canRename,
  renameValue,
  renameSelection,
  validateName,
  onMove,
  canDrag,
  canDrop,
  menu,
  selectable = false,
  selected: selectedProp,
  defaultSelected,
  onSelectedChange,
  onShownChange,
  labels: labelsProp,
  className,
  onKeyDown,
  onFocus,
  onBlur,
  onContextMenu,
  onPointerMove,
  onPointerLeave,
  onPointerDownCapture,
  onClickCapture,
  onDragStart,
  onDragEnter,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  ref,
  ...props
}: Omit<React.ComponentProps<"div">, "children" | "role"> & {
  items: readonly T[];
  children: (item: T, row: TreeRowState) => React.ReactNode;
  current?: string;
  currentToken?: "page" | "location";
  expanded?: readonly string[];
  defaultExpanded?: readonly string[];
  onExpandedChange?: (expanded: string[]) => void;
  filter?: (item: T) => boolean;
  filterMode?: TreeFilterMode;
  loadingLabel?: string;
  virtualize?: "auto" | boolean;
  stickyBranches?: boolean;
  textValue?: (item: T) => string;
  revealCurrent?: boolean;
  handle?: React.Ref<TreeHandle>;
  /** Called with the trimmed name, never an empty or unchanged one; may return the new id. */
  // biome-ignore lint/suspicious/noConfusingVoidType: a callback that changes no id returns nothing
  onRename?: (item: T, name: string) => string | void;
  canRename?: (item: T) => boolean;
  renameValue?: (item: T) => string;
  /** The `[start, end]` selected when the field opens; all of it by default. */
  renameSelection?: (item: T, value: string) => readonly [number, number];
  validateName?: (item: T, name: string) => string | undefined;
  /** Called with the items in the order they show; may return their new ids, in that order. */
  // biome-ignore lint/suspicious/noConfusingVoidType: as onRename
  onMove?: (
    items: readonly T[],
    target: TreeMoveTarget,
  ) => readonly string[] | void;
  canDrag?: (item: T) => boolean;
  /** Asked for each item of the group a move takes, which `group` holds whole. */
  canDrop?: (item: T, target: TreeMoveTarget, group: readonly T[]) => boolean;
  menu?: (item: T, actions: TreeMenuActions<T>) => React.ReactNode;
  selectable?: boolean;
  selected?: readonly string[];
  defaultSelected?: readonly string[];
  onSelectedChange?: (selected: string[]) => void;
  /** Called with the ids of the rows on screen, in order, each time they change. */
  onShownChange?: (shown: string[]) => void;
  labels?: Partial<TreeLabels>;
}) {
  // Opened to the current place in the first render, so a page rendered on
  // the server already shows it.
  const [inner, setInner] = React.useState<ReadonlySet<string>>(
    () =>
      new Set([
        ...(defaultExpanded ?? []),
        ...((current !== undefined && ancestorsOf(items, current)) || []),
      ]),
  );
  const controlled = expandedProp !== undefined;
  const expanded = React.useMemo(
    () => (expandedProp ? new Set(expandedProp) : inner),
    [expandedProp, inner],
  );
  // The branches open for the search alone. Worked out in the render a new
  // search starts, not an effect after it, so no frame shows the old ones.
  const [search, setSearch] = React.useState<{
    filter: (item: T) => boolean;
    mode: TreeFilterMode;
    open: ReadonlySet<string>;
  }>();
  const locked = filter !== undefined && filterMode === "hide";
  let searchOpen: ReadonlySet<string> | undefined;
  if (filter && !locked) {
    if (search?.filter === filter && search.mode === filterMode) {
      searchOpen = search.open;
    } else {
      const ancestors = matchAncestors(items, filter);
      searchOpen = new Set(
        filterMode === "expand" ? [...expanded, ...ancestors] : ancestors,
      );
      setSearch({ filter, mode: filterMode, open: searchOpen });
    }
  } else if (search) {
    setSearch(undefined);
  }
  const shown = searchOpen ?? expanded;
  const rows = React.useMemo(
    () => visibleRows(items, shown, filter, filterMode),
    [items, shown, filter, filterMode],
  );
  const itemRows = React.useMemo(
    () => rows.filter((r): r is TreeRow<T> => r.kind === "item"),
    [rows],
  );
  const indexOf = React.useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r, i) => {
      if (r.kind === "item") map.set(r.item.id, i);
    });
    return map;
  }, [rows]);
  // The sections' headings by id, and the runs of rows each section holds,
  // drawn inside its group; the roots in no section run first, in none.
  const { headingAt, parts } = React.useMemo(() => {
    const headingAt = new Map<string, number>();
    const parts: { section: string | undefined; start: number; end: number }[] =
      [];
    rows.forEach((r, i) => {
      if (r.kind === "heading") headingAt.set(r.section, i);
      const last = parts.at(-1);
      if (last && last.section === r.section) last.end = i + 1;
      else parts.push({ section: r.section, start: i, end: i + 1 });
    });
    return { headingAt, parts };
  }, [rows]);
  const sectioned = items.some((item) => item.section !== undefined);

  const [innerSelected, setInnerSelected] = React.useState<ReadonlySet<string>>(
    () => new Set(defaultSelected),
  );
  const selection = React.useMemo(
    () => (selectedProp ? new Set(selectedProp) : innerSelected),
    [selectedProp, innerSelected],
  );
  // Only a row on screen is selected; the rest are handed back below.
  const shownSelection = React.useMemo(
    () =>
      new Set(selectable ? [...selection].filter((id) => indexOf.has(id)) : []),
    [selectable, selection, indexOf],
  );
  // Shift's range runs from the anchor, over the selection as it was when
  // the anchor was set.
  const anchor = React.useRef<{ id: string; base: ReadonlySet<string> }>(
    undefined,
  );
  const [iconHover, setIconHover] = React.useState<string>();
  const pointerType = React.useRef("");

  const root = React.useRef<HTMLDivElement>(null);
  const setRoot = React.useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );
  const virtual =
    virtualize === true ||
    (virtualize === "auto" && rows.length > TREE_VIRTUALIZE_ABOVE);
  const viewport = useTreeViewport(root, virtual || stickyBranches);

  const [focusId, setFocusId] = React.useState<string>();
  const elements = React.useRef(new Map<string, HTMLElement>()).current;
  // Focus waits for the commit that renders the row it moves to, one asked
  // for with it: moving to the row that already has it changes no state, and
  // left for a later commit it would take the focus from whatever holds it.
  const pendingFocus = React.useRef<{
    id: string;
    /** Scrolled to only if the commit brings new items, as a row on its way elsewhere is. */
    quiet: boolean;
  }>(undefined);
  const [, commitFocus] = React.useReducer((count: number) => count + 1, 0);
  // A scroll waits for the commit that opens the way to its row.
  const pendingReveal = React.useRef<{
    id: string;
    align: TreeAlign;
    page: boolean;
  }>(undefined);
  const typed = React.useRef({ text: "", at: 0 });

  const labels = { ...LABELS, ...labelsProp };
  const [renaming, setRenaming] = React.useState<string>();
  // A rename asked for before its row shows, until a commit opens the way.
  const pendingRename = React.useRef<string>(undefined);
  const [cut, setCut] = React.useState<readonly string[]>();
  const [menuFor, setMenuFor] = React.useState<string>();
  // A menu's rename waits for the menu to close, which would take the focus
  // back from the field.
  const renameAfterMenu = React.useRef<string>(undefined);
  // A Shift+F10 or menu key the browser follows with a contextmenu event.
  const keyMenu = React.useRef(false);
  const [hasFocus, setHasFocus] = React.useState(false);
  // The row whose focus the browser shows (:focus-visible), which its
  // pinned copy shows too while it covers the row.
  const [shownFocus, setShownFocus] = React.useState<string>();
  // The new ids moves and renames gave their rows, by the old ones, until
  // items hold them. They may be long in coming, so the focus and the
  // selection are changed as they are by then, not put back as they were.
  const renamed = React.useRef<{
    ids: Map<string, { to: string; reused: boolean }>;
    /** The old ids by the new ones the last items brought, which the next may take back. */
    back: Map<string, string>;
    /** The selection as it was, where the items came before the ids were given. */
    selection?: ReadonlySet<string>;
  }>(undefined);
  const dragToken = React.useId();
  const drag = React.useRef<{
    /** The row the drag started on. */
    from: string;
    sources: readonly string[];
    x: number;
    y: number;
    /** Where the tree stood as the drop was last worked out. */
    top?: number;
    hover?: { key: string; timer: ReturnType<typeof setTimeout> };
    frame?: number;
    image?: HTMLElement;
  }>(undefined);
  const [dragSource, setDragSource] = React.useState<readonly string[]>();
  const drops = useTreeDrop();
  const pinsBottom = React.useRef(0);

  const visible = (id: string | undefined) =>
    id !== undefined && itemRows.some((r) => r.item.id === id);
  const tabStop = visible(focusId)
    ? focusId
    : visible(current)
      ? current
      : (itemRows.find((r) => r.match) ?? itemRows[0])?.item.id;

  // A row leaving the screen takes its rename, cut and menu with it; seen in
  // the render, as a new search is, so no frame draws them on nothing.
  if (renaming !== undefined && !indexOf.has(renaming)) setRenaming(undefined);
  if (cut?.some((id) => !indexOf.has(id))) setCut(undefined);
  if (menuFor !== undefined && !indexOf.has(menuFor)) setMenuFor(undefined);

  // Whether the row the keyboard is on has the focus: itself, its rename
  // field, or its menu, drawn outside the tree; or the tree, for a row of
  // which none is left. New rows may leave the row out and the focus nowhere,
  // so it is read ahead of their commit.
  const showing: Shown<T> = { items, rows, indexOf };
  const was = React.useRef(showing);
  const holdsFocus = () => {
    const tree = root.current;
    const active = documentOf(tree).activeElement;
    if (!tree || !active || focusId === undefined) return false;
    if (active === tree) return was.current.rows.length === 0;
    if (!tree.contains(active))
      return hasFocus && active !== active.ownerDocument.body;
    const row = elements.get(focusId)?.closest(sel("orz-tree-row"));
    return row?.contains(active) === true;
  };
  const heldFocus = was.current.rows !== rows && holdsFocus();

  const itemOf = (id: string) => {
    const row = rows[indexOf.get(id) ?? -1];
    return row?.kind === "item" ? row.item : undefined;
  };
  const itemsOf = (ids: readonly string[] | undefined) => {
    const found = (ids ?? []).flatMap((id) => itemOf(id) ?? []);
    return ids && found.length === ids.length && found.length > 0
      ? found
      : undefined;
  };
  const renamable = (item: T) =>
    onRename !== undefined && canRename?.(item) !== false;
  const movable = (item: T) =>
    onMove !== undefined && canDrag?.(item) !== false;
  const accepts = (item: T, target: TreeMoveTarget, group: readonly T[]) =>
    canDrop?.(item, target, group) ?? true;

  const inShowOrder = (ids: Iterable<string>) =>
    [...ids]
      .filter((id) => indexOf.has(id))
      .sort((a, b) => (indexOf.get(a) ?? 0) - (indexOf.get(b) ?? 0));

  const setSelection = (next: Iterable<string>) => {
    const ids = inShowOrder(next);
    if (selectedProp === undefined) setInnerSelected(new Set(ids));
    onSelectedChange?.(ids);
  };

  // The selection a sweep last handed out, ahead of the render that shows
  // it: it paints on every pointer move, and two can land before the next
  // render. Each render puts it back to what is shown, which an app holding
  // the selection may have turned down.
  const painted = React.useRef<ReadonlySet<string>>(shownSelection);
  React.useLayoutEffect(() => {
    painted.current = shownSelection;
  });

  // What a select-all over the tree (a SelectionBar's) takes, and how many.
  const shownKey = React.useRef<string>(undefined);
  React.useEffect(() => {
    if (!onShownChange) return;
    const ids = itemRows.map((r) => r.item.id);
    const key = ids.join("\0");
    if (key === shownKey.current) return;
    shownKey.current = key;
    onShownChange(ids);
  });

  // An id that left the screen leaves the selection, once per selection the
  // tree is given, so an app that does not take it back is not asked again.
  // One the items are yet to bring, which an app may already hold, stays.
  const pruned = React.useRef<ReadonlySet<string>>(undefined);
  const skipPrune = React.useRef(false);
  React.useEffect(() => {
    if (skipPrune.current) {
      skipPrune.current = false;
      return;
    }
    if (!selectable || pruned.current === selection) return;
    const awaited = [...(renamed.current?.ids.values() ?? [])];
    if (
      [...selection].every(
        (id) => indexOf.has(id) || awaited.some(({ to }) => to === id),
      )
    )
      return;
    pruned.current = selection;
    if (selectedProp === undefined) setInnerSelected(shownSelection);
    onSelectedChange?.(inShowOrder(shownSelection));
  });

  // What dragging, cutting or the menu on a row acts on: the selection when
  // the row is in it, less what a selected branch holds, or the row alone.
  const targetsOf = (id: string): T[] => {
    const item = itemOf(id);
    if (!item) return [];
    if (!shownSelection.has(id)) return [item];
    return outermost(
      inShowOrder(shownSelection).flatMap((s) => itemOf(s) ?? []),
    );
  };

  const toggleSelected = (id: string) => {
    const next = new Set(shownSelection);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    anchor.current = { id, base: next };
    setSelection(next);
  };

  // The anchor's selection with every row from the anchor to `to` set to
  // `on`. With no anchor on screen, `from` is one.
  const selectRange = (to: string, on: boolean, from: string) => {
    let start = anchor.current;
    if (!start || !indexOf.has(start.id)) {
      start = { id: from, base: shownSelection };
      anchor.current = start;
    }
    const a = indexOf.get(start.id) ?? 0;
    const b = indexOf.get(to) ?? 0;
    const next = new Set(start.base);
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
      const row = rows[i];
      if (row?.kind !== "item") continue;
      if (on) next.add(row.item.id);
      else next.delete(row.item.id);
    }
    setSelection(next);
  };

  const commit = (next: Set<string>) => {
    if (!controlled) setInner(next);
    onExpandedChange?.([...next]);
  };

  // While searching, the search's own branches change; a branch opened with
  // its children still to load opens for the reader too, so the app hears
  // to load them.
  const change = (next: Set<string>) => {
    if (!search || !searchOpen) {
      commit(next);
      return;
    }
    const before = searchOpen;
    setSearch({ ...search, open: next });
    const unloaded = itemRows
      .filter(
        (r) =>
          next.has(r.item.id) &&
          !before.has(r.item.id) &&
          !expanded.has(r.item.id) &&
          r.item.hasChildren === true &&
          r.item.children === undefined,
      )
      .map((r) => r.item.id);
    if (unloaded.length > 0) commit(new Set([...expanded, ...unloaded]));
  };

  const focusInTree = () =>
    [...elements.values()].some((el) => el === el.ownerDocument.activeElement);

  const moveFocus = (id: string, quiet = false) => {
    setFocusId(id);
    pendingFocus.current = { id, quiet };
    commitFocus();
  };

  // `at` is what rowFor gives for the row now under `id`. With no row in
  // sight the tree itself takes the focus, so it is still in reach of the
  // app's keys and goes on to a row when one comes.
  const land = (at: string | null, id: string, quiet: boolean) => {
    if (at !== null) {
      moveFocus(at, quiet);
      return;
    }
    setFocusId(id);
    root.current?.focus({ preventScroll: true });
  };

  const setOpen = (id: string, open: boolean) => {
    if (shown.has(id) === open) return;
    const next = new Set(shown);
    if (open) next.add(id);
    else {
      next.delete(id);
      // The focused row is going out of sight with the branch: the focus
      // stays in reach on the branch itself.
      const at = focusId ?? tabStop;
      if (at !== undefined && ancestorsOf(items, at)?.includes(id)) {
        if (focusInTree()) moveFocus(id);
        else setFocusId(id);
      }
    }
    change(next);
  };

  const scrollBy = (
    el: HTMLElement,
    scroller: HTMLElement | undefined,
    by: number,
  ) => {
    if (by === 0) return;
    if (scroller) scroller.scrollTop += by;
    else el.ownerDocument.defaultView?.scrollBy({ top: by });
    viewport.update();
  };

  // Scrolls the one scroller, never through scrollIntoView, which moves every
  // scrolling ancestor too; the page only when `page` says so.
  const reveal = (id: string, align: TreeAlign, page: boolean) => {
    const el = root.current;
    const index = indexOf.get(id);
    if (!el || index === undefined) return;
    const height = viewport.place.rowHeight ?? measureRow(el);
    if (!(height > 0)) return;
    const scroller = scrollerOf(el);
    if (!scroller && !page) return;
    const view = viewOf(el, scroller);
    // A section's heading pins over its branches; with no pins, the heading
    // over a section's first root still comes into sight with it.
    const row = rows[index];
    const ancestors =
      (row?.level ?? 1) - 1 + (row?.section === undefined ? 0 : 1);
    const above = stickyBranches
      ? ancestors
      : rows[index - 1]?.kind === "heading"
        ? 1
        : 0;
    const inset = Math.min(above, maxPins(height, view.height)) * height;
    const top = revealTop(index, height, view, inset, align);
    if (top !== undefined) scrollBy(el, scroller, top - view.top);
  };

  React.useLayoutEffect(() => {
    const next = pendingFocus.current;
    if (!next) return;
    pendingFocus.current = undefined;
    const el = elements.get(next.id);
    if (!el) return;
    el.focus({ preventScroll: true });
    if (!next.quiet || was.current.items !== items)
      reveal(next.id, "nearest", true);
  });

  React.useLayoutEffect(() => {
    if (revealCurrent && current !== undefined) {
      pendingReveal.current = { id: current, align: "nearest", page: false };
    }
  }, [current, revealCurrent]);

  React.useLayoutEffect(() => {
    const pending = pendingReveal.current;
    if (!pending || !indexOf.has(pending.id)) return;
    pendingReveal.current = undefined;
    reveal(pending.id, pending.align, pending.page);
  });

  // Opens the way to the row first, as scrollToItem does; the field mounts
  // once the row shows.
  const startRename = (id: string) => {
    const item = nodeOf(items, id);
    if (!item || (item.section !== undefined && items.includes(item))) return;
    if (!renamable(item)) return;
    setMenuFor(undefined);
    if (indexOf.has(id)) {
      reveal(id, "nearest", true);
      setRenaming(id);
      return;
    }
    const missing = (ancestorsOf(items, id) ?? []).filter((a) => !shown.has(a));
    if (locked || missing.length === 0) return;
    pendingRename.current = id;
    pendingReveal.current = { id, align: "nearest", page: true };
    change(new Set([...shown, ...missing]));
  };

  React.useLayoutEffect(() => {
    const id = pendingRename.current;
    if (id === undefined || !indexOf.has(id)) return;
    pendingRename.current = undefined;
    setRenaming(id);
  });

  // Ahead of the pruning effect, which would otherwise drop the old ids
  // in the same commit.
  React.useLayoutEffect(() => {
    const before = was.current;
    was.current = showing;
    const next = renamed.current;
    const given = next?.selection;
    const news = before.items !== items || given !== undefined;
    if (before.rows === rows && !news) return;
    if (next) next.selection = undefined;
    const holds = (id: string) => nodeOf(items, id) !== undefined;
    const came = new Map<string, string>();
    if (next && news) {
      // An app that shows a change before its server has answered takes it
      // back when the server refuses.
      for (const [to, id] of next.back)
        if (!holds(to) && holds(id)) came.set(to, id);
      next.back = new Map();
      const taken = new Set([...next.ids.values()].map(({ to }) => to));
      for (const [id, { to, reused }] of next.ids) {
        // The row is still under its old id in items from before the change,
        // as a refresh may bring, and for good where the app refuses it; one
        // under the new id is then another row. But the old id may be another
        // row's by now: of one that awaited it, or of any where ids are places.
        if (holds(id) && !(holds(to) && (reused || taken.has(id)))) continue;
        came.set(id, to);
        next.back.set(to, id);
      }
      for (const id of came.keys()) next.ids.delete(id);
    }

    // The focus goes along only from the row, or from nowhere once the row
    // is gone: a reader who is elsewhere by now stays there. A change that
    // was not the reader's scrolls nothing.
    if (focusId !== undefined) {
      const { activeElement: active, body } = documentOf(root.current);
      const row = elements.get(focusId);
      const nowhere =
        !active || active === body || active === row || active === root.current;
      if (heldFocus && nowhere) {
        let at = rowFor(focusId, before, showing, came);
        // Held by the tree for a row now gone, the focus goes to any that came.
        if (at === undefined && active === root.current) at = tabStop ?? null;
        if (at !== undefined && (at !== focusId || active !== row))
          land(at, came.get(focusId) ?? focusId, !came.has(focusId));
      } else if (came.has(focusId)) setFocusId(came.get(focusId));
    }

    if (came.size === 0) return;
    const from = given ?? selection;
    const now = (ids: ReadonlySet<string>) =>
      new Set([...ids].map((id) => came.get(id) ?? id));
    if (anchor.current) {
      const { id, base } = anchor.current;
      anchor.current = { id: came.get(id) ?? id, base: now(base) };
    }
    if (!selectable || ![...from].some((id) => came.has(id))) return;
    skipPrune.current = true;
    setSelection(now(from));
  });

  // Returns whether the app has shown the new items already, under flushSync.
  const awaitIds = (from: readonly string[], to: readonly string[]) => {
    const ids = renamed.current?.ids ?? new Map();
    from.forEach((id, i) => {
      const now = to[i];
      if (now === undefined || now === id) ids.delete(id);
      else ids.set(id, { to: now, reused: nodeOf(items, now) !== undefined });
    });
    const came = latest.current.items !== items;
    renamed.current = {
      ids,
      back: renamed.current?.back ?? new Map(),
      selection: came ? shownSelection : undefined,
    };
    return came;
  };

  // Puts the focus, or the tab stop alone, on row `from` once the app has
  // been asked to give the rows `ids` the ids `to`: at once, under the id the
  // row still has where the new items are yet to come.
  const settle = (
    from: string,
    ids: readonly string[],
    to: readonly string[],
    focus: boolean,
    quiet: boolean,
  ) => {
    if (!awaitIds(ids, to)) {
      if (focus) moveFocus(from, quiet);
      else setFocusId(from);
      return;
    }
    const came = new Map(ids.map((id, i) => [id, to[i] ?? id]));
    const id = came.get(from) ?? from;
    const at = rowFor(from, showing, latest.current, came);
    if (focus) land(at === undefined ? id : at, id, false);
    else setFocusId(at ?? id);
  };

  const finishRename = (
    id: string,
    name: string | undefined,
    focus: boolean,
  ) => {
    setRenaming(undefined);
    const item = itemOf(id);
    const next =
      item && name !== undefined ? onRename?.(item, name) : undefined;
    settle(id, [id], [typeof next === "string" ? next : id], focus, false);
  };

  // `from` is the row the focus follows: where the drag started, or the
  // focused row a paste was made on.
  const move = (group: readonly T[], target: TreeMoveTarget, from: string) => {
    const focused = focusInTree();
    const next = onMove?.(group, target);
    const ids = group.map((item) => item.id);
    const to = Array.isArray(next) ? (next as readonly string[]) : ids;
    settle(from, ids, to, focused, true);
  };

  const paste = (overId: string, from: string) => {
    const sources = itemsOf(cut);
    const index = indexOf.get(overId);
    if (!sources || index === undefined) return false;
    const target = moveTarget(rows, items, sources, index, undefined, accepts);
    if (!target) return false;
    setCut(undefined);
    move(sources, target, from);
    return true;
  };

  // Cuts what the row acts on, when every part of it can move.
  const cutFrom = (id: string) => {
    const group = targetsOf(id);
    if (group.length === 0 || !group.every(movable)) return false;
    setCut(group.map((item) => item.id));
    return true;
  };

  const actionsFor = (item: T): TreeMenuActions<T> => {
    const sources = itemsOf(cut);
    const index = indexOf.get(item.id);
    const group = targetsOf(item.id);
    const isSelected = shownSelection.has(item.id);
    return {
      items: group,
      select:
        selectable && !isSelected
          ? () => {
              anchor.current = undefined;
              setSelection([...shownSelection, item.id]);
            }
          : undefined,
      deselect: isSelected
        ? () => {
            anchor.current = undefined;
            setSelection([...shownSelection].filter((s) => s !== item.id));
          }
        : undefined,
      clearSelection:
        shownSelection.size > 0
          ? () => {
              anchor.current = undefined;
              setSelection([]);
            }
          : undefined,
      rename:
        group.length === 1 && group[0] === item && renamable(item)
          ? () => {
              renameAfterMenu.current = item.id;
            }
          : undefined,
      cut: group.every(movable) ? () => cutFrom(item.id) : undefined,
      paste:
        sources &&
        index !== undefined &&
        moveTarget(rows, items, sources, index, undefined, accepts)
          ? () => paste(item.id, item.id)
          : undefined,
    };
  };

  const latest = React.useRef({
    ...showing,
    expanded,
    commit,
    reveal,
    startRename,
    setOpen,
  });
  latest.current = {
    ...showing,
    expanded,
    commit,
    reveal,
    startRename,
    setOpen,
  };

  React.useImperativeHandle(
    handle,
    () => ({
      rename(id) {
        latest.current.startRename(id);
      },
      scrollToItem(id, align = "nearest") {
        const { items, expanded, commit, indexOf, reveal } = latest.current;
        const ancestors = ancestorsOf(items, id);
        // A section is no row to scroll to.
        const section = items.some(
          (item) => item.id === id && item.section !== undefined,
        );
        if (!ancestors || section) return;
        const missing = ancestors.filter((a) => !expanded.has(a));
        if (missing.length === 0 && indexOf.has(id)) {
          reveal(id, align, true);
          return;
        }
        pendingReveal.current = { id, align, page: true };
        if (missing.length > 0) commit(new Set([...expanded, ...missing]));
      },
    }),
    [],
  );

  // Opens the way to the current place each time it changes, and only then:
  // a branch the reader closes afterwards stays closed.
  React.useEffect(() => {
    if (current === undefined) return;
    const { items, expanded, commit } = latest.current;
    const missing = (ancestorsOf(items, current) ?? []).filter(
      (id) => !expanded.has(id),
    );
    if (missing.length > 0) commit(new Set([...expanded, ...missing]));
  }, [current]);

  const register = React.useCallback(
    (id: string, el: HTMLElement | null) => {
      if (el) elements.set(id, el);
      else elements.delete(id);
    },
    [elements],
  );

  // A pin closing its branch leaves the branch's own row where the pin was,
  // under the pointer, rather than wherever the scroll position puts it.
  const closeFromPin = (row: TreeRow<T>, slotTop: number) => {
    const el = root.current;
    const index = indexOf.get(row.item.id);
    const height = viewport.place.rowHeight;
    if (el && index !== undefined && height) {
      const scroller = scrollerOf(el);
      const view = viewOf(el, scroller);
      scrollBy(el, scroller, index * height - view.top - slotTop);
    }
    setOpen(row.item.id, false);
  };

  const activate = (
    row: TreeRow<T>,
    event: React.MouseEvent<HTMLElement>,
    place: boolean,
    pin: number | undefined,
  ) => {
    setFocusId(row.item.id);
    if (locked || !row.branch) return;
    if (!place) {
      if (pin !== undefined && row.expanded) closeFromPin(row, pin);
      else setOpen(row.item.id, !row.expanded);
      return;
    }
    // isPlainPress, not isPlainClick: a link that opens in place, or a
    // router's link, has already called preventDefault by now.
    if (isPlainPress(event)) setOpen(row.item.id, true);
  };

  const toggle = (row: TreeRow<T>, pin: number | undefined) => {
    if (locked) return;
    if (pin !== undefined && row.expanded) closeFromPin(row, pin);
    else setOpen(row.item.id, !row.expanded);
    if (focusInTree()) moveFocus(row.item.id);
    else setFocusId(row.item.id);
  };

  const rowText = (row: TreeRow<T>) => {
    if (textValue) return textValue(row.item).trim().toLowerCase();
    const el = elements.get(row.item.id);
    const label = el?.querySelector(sel("orz-tree-label")) ?? el;
    return (label?.textContent ?? "").trim().toLowerCase();
  };

  // However a row got the focus, it is the one kept mounted and the tab stop.
  const handleFocus = (event: React.FocusEvent<HTMLDivElement>) => {
    onFocus?.(event);
    setHasFocus(true);
    for (const [id, el] of elements) {
      if (el === event.target) {
        if (id !== focusId) setFocusId(id);
        setShownFocus(focusShows(el) ? id : undefined);
        return;
      }
    }
    setShownFocus(undefined);
  };

  const handleBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    onBlur?.(event);
    const to = event.relatedTarget;
    if (!(isNode(to) && root.current?.contains(to))) {
      setHasFocus(false);
      setShownFocus(undefined);
    }
  };

  const idAt = (target: EventTarget | null) => {
    const el = isElement(target) ? target.closest(sel("orz-tree-item")) : null;
    for (const [id, item] of elements) if (item === el) return id;
    return undefined;
  };

  // A right click is the link's, the browser's menu; only the keyboard's
  // contextmenu opens the row's. A Mac's control-click is a right click.
  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    onContextMenu?.(event);
    const fromKey = keyMenu.current;
    keyMenu.current = false;
    if (event.defaultPrevented || !menu) return;
    if (fromKey) {
      event.preventDefault();
      return;
    }
    if (event.button === 2 || event.ctrlKey) return;
    const id = idAt(event.target);
    if (id === undefined) return;
    event.preventDefault();
    setMenuFor(id);
  };

  const rowAt = (target: EventTarget | null) => {
    const el = isElement(target) ? target.closest(sel("orz-tree-row")) : null;
    if (!el || !root.current?.contains(el)) return undefined;
    const id = rowIds.get(el);
    return id === undefined || !indexOf.has(id) ? undefined : { el, id };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    if (!selectable || event.pointerType === "touch") return;
    const at = rowAt(event.target);
    const next =
      at && iconHit(at.el, event.clientX, event.clientY) ? at.id : undefined;
    if (next !== iconHover) setIconHover(next);
  };

  const handlePointerLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerLeave?.(event);
    if (iconHover !== undefined) setIconHover(undefined);
  };

  // A sweep starts on the box, which is drawn over the icon and takes no
  // press: the press lands on the row's link, at the icon's place.
  const sweep = useSweepSelect({
    isSelected: (id) => shownSelection.has(id),
    paint: (ids, on) => {
      const next = new Set(painted.current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      const last = ids.at(-1);
      if (last !== undefined) anchor.current = { id: last, base: next };
      painted.current = next;
      setSelection(next);
    },
    startsAt: (target, x, y) => {
      const at = rowAt(target);
      return at !== undefined && iconHit(at.el, x, y);
    },
  });

  const handlePointerDownCapture = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    onPointerDownCapture?.(event);
    pointerType.current = event.pointerType;
    if (selectable) sweep.onPointerDownCapture(event);
  };

  // Ahead of the link's own click, a router link's and the app's: a click
  // on the icon selects, and once a selection is under way a tap toggles.
  // Every other click, and any a modifier or another button makes, is the
  // link's.
  const handleClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    onClickCapture?.(event);
    if (!selectable || event.defaultPrevented || event.button !== 0) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Enter on a link clicks it too, with no pointer behind it.
    if (event.detail === 0) return;
    const at = rowAt(event.target);
    if (!at) return;
    const target = event.target as Element;
    if (
      target.closest(
        `${sel("orz-tree-toggle")}, ${sel("orz-tree-row-menu")}, ${sel("orz-tree-rename")}`,
      )
    )
      return;
    if (pointerType.current === "touch") {
      if (event.shiftKey || shownSelection.size === 0) return;
      toggleSelected(at.id);
    } else {
      if (!iconHit(at.el, event.clientX, event.clientY)) return;
      if (event.shiftKey) {
        const from = focusId ?? tabStop ?? at.id;
        selectRange(at.id, !shownSelection.has(at.id), from);
      } else toggleSelected(at.id);
    }
    event.preventDefault();
    event.stopPropagation();
    if (focusInTree()) moveFocus(at.id);
    else setFocusId(at.id);
  };

  // The keys that rename, open the menu, cut and paste; true when one did.
  const editKey = (event: React.KeyboardEvent, row: TreeRow<T>) => {
    const id = row.item.id;
    const mod = event.ctrlKey || event.metaKey;
    const only = (ctrl: boolean, shift: boolean) =>
      mod === ctrl && event.shiftKey === shift && !event.altKey;
    const letter = event.key.toLowerCase();
    if (event.key === "F2" && only(false, false)) {
      if (!renamable(row.item)) return false;
      startRename(id);
    } else if (
      menu &&
      (event.key === "ContextMenu" ||
        (event.key === "F10" && only(false, true)))
    ) {
      keyMenu.current = true;
      setMenuFor(id);
    } else if (letter === "x" && only(true, false)) {
      if (!cutFrom(id)) return false;
    } else if (letter === "v" && only(true, false)) {
      if (cut === undefined) return false;
      paste(id, id);
    } else if (event.key === "Escape" && cut !== undefined) {
      setCut(undefined);
    } else {
      return false;
    }
    return true;
  };

  // The keys that select, in a selectable tree; true when one did.
  const selectKey = (event: React.KeyboardEvent, index: number) => {
    const row = itemRows[index];
    if (!row) return false;
    const id = row.item.id;
    const mod = event.ctrlKey || event.metaKey;
    if (event.altKey) return false;
    if (event.key === " " && !event.shiftKey) {
      // A space typed into a search for a row's name is part of it.
      const buffer = typed.current;
      const typing =
        buffer.text !== "" && event.timeStamp - buffer.at <= TYPEAHEAD_MS;
      if (typing && !mod) return false;
      toggleSelected(id);
      return true;
    }
    if (mod && !event.shiftKey && event.key.toLowerCase() === "a") {
      const all = itemRows.map((r) => r.item.id);
      anchor.current = { id, base: new Set(all) };
      setSelection(all);
      return true;
    }
    if (event.key === "Escape" && !mod && !event.shiftKey) {
      if (shownSelection.size === 0) return false;
      anchor.current = undefined;
      setSelection([]);
      return true;
    }
    if (!event.shiftKey || mod) return false;
    const to =
      event.key === "ArrowDown"
        ? itemRows[index + 1]
        : event.key === "ArrowUp"
          ? itemRows[index - 1]
          : event.key === "Home"
            ? itemRows[0]
            : event.key === "End"
              ? itemRows.at(-1)
              : undefined;
    if (!to) return ["ArrowDown", "ArrowUp"].includes(event.key);
    moveFocus(to.item.id);
    selectRange(to.item.id, true, id);
    return true;
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    keyMenu.current = false;
    const index = itemRows.findIndex(
      (r) => elements.get(r.item.id) === event.target,
    );
    const row = itemRows[index];
    // A key shows the focus a press gave the row, as the browser does.
    if (row) setShownFocus(row.item.id);
    onKeyDown?.(event);
    if (event.defaultPrevented || !row) return;
    if (editKey(event, row) || (selectable && selectKey(event, index))) {
      event.preventDefault();
      return;
    }
    if (isShortcut(event)) return;
    const id = row.item.id;
    const go = (to: TreeRow<T> | undefined) => {
      if (to) moveFocus(to.item.id);
    };
    const opens = row.branch && !locked;

    switch (arrowAlong(event.key, event.currentTarget) ?? event.key) {
      case "ArrowDown":
        go(itemRows[index + 1]);
        break;
      case "ArrowUp":
        go(itemRows[index - 1]);
        break;
      case "Home":
        go(itemRows[0]);
        break;
      case "End":
        go(itemRows.at(-1));
        break;
      case "on":
        if (!row.branch) break;
        if (!row.expanded) {
          if (opens) setOpen(id, true);
        } else if (itemRows[index + 1]?.parentId === id) {
          go(itemRows[index + 1]);
        }
        break;
      case "back":
        if (row.expanded && opens) setOpen(id, false);
        else go(itemRows.find((r) => r.item.id === row.parentId));
        break;
      case "*": {
        if (locked) break;
        const next = new Set(shown);
        for (const r of itemRows) {
          if (r.parentId === row.parentId && r.branch) next.add(r.item.id);
        }
        if (next.size !== shown.size) change(next);
        break;
      }
      case "Enter":
        // A link or a button clicks itself; a grouping node has no click.
        if (
          isElement(event.target) &&
          (event.target.tagName === "A" || event.target.tagName === "BUTTON")
        )
          return;
        if (opens) setOpen(id, !row.expanded);
        break;
      default: {
        if (event.key.length !== 1) return;
        const now = event.timeStamp;
        const buffer = typed.current;
        if (now - buffer.at > TYPEAHEAD_MS) buffer.text = "";
        if (buffer.text === "" && event.key === " ") return;
        buffer.text += event.key.toLowerCase();
        buffer.at = now;
        // One character looks past the focused row, so pressing it again
        // steps through the rows it starts; a longer one may still be it.
        const start = buffer.text.length === 1 ? index + 1 : index;
        for (let i = 0; i < itemRows.length; i++) {
          const r = itemRows[(start + i) % itemRows.length];
          if (r && rowText(r).startsWith(buffer.text)) {
            go(r);
            break;
          }
        }
      }
    }
    event.preventDefault();
  };

  const rowIds = React.useRef(new WeakMap<Element, string>()).current;

  // Where a drag over `target` would drop: by the pointer's height on a row,
  // and only into the branch a pinned copy stands for, since its real row is
  // under the pins.
  const dropAt = (
    target: EventTarget | null,
    clientY: number,
  ): TreeDrop | undefined => {
    const session = drag.current;
    const source = itemsOf(session?.sources);
    const el = isElement(target)
      ? target.closest(`${sel("orz-tree-row")}, ${sel("orz-tree-heading")}`)
      : null;
    if (!source || !el || !root.current?.contains(el)) return undefined;
    if (el.hasAttribute("data-pinned")) {
      const id = rowIds.get(el);
      const index =
        id === undefined ? undefined : (indexOf.get(id) ?? headingAt.get(id));
      if (index === undefined) return undefined;
      const found = moveTarget(
        rows,
        items,
        source,
        index,
        "middle",
        (item, t, group) =>
          t.position === "into" && t.parentId === id && accepts(item, t, group),
      );
      return found && { target: found };
    }
    const index = Number(el.getAttribute("data-index"));
    const row = rows[index];
    if (!row) return undefined;
    let zone: TreeDropZone = "middle";
    if (row.kind === "item") {
      const rect = el.getBoundingClientRect();
      const y = (clientY - rect.top) / rect.height;
      zone = row.branch
        ? y < 0.25
          ? "top"
          : y > 0.75
            ? "bottom"
            : "middle"
        : y < 0.5
          ? "top"
          : "bottom";
    }
    const found = moveTarget(rows, items, source, index, zone, accepts);
    if (!found) return undefined;
    const next = rows[index + 1];
    const first =
      zone === "bottom" &&
      found.position === "into" &&
      found.parentId === found.over &&
      found.index === 0 &&
      next?.kind === "item" &&
      next.parentId === found.over
        ? next.item.id
        : undefined;
    return { target: found, first };
  };

  // What a drop would do, drawn on the rows: the branch it goes into and
  // what that branch holds, or the line where it goes between two rows.
  const marksOf = ({ target, first }: TreeDrop): DropMarks => {
    const marks = new Map<string, string[]>();
    const mark = (row: string, as: string) =>
      marks.set(row, [...(marks.get(row) ?? []), as]);
    if (target.position === "into" && target.parentId !== undefined) {
      const into = target.parentId;
      mark(into, "target");
      const at = indexOf.get(into) ?? headingAt.get(into);
      const level = at === undefined ? 0 : (rows[at]?.level ?? 0);
      for (let i = (at ?? rows.length) + 1; i < rows.length; i++) {
        const r = rows[i];
        if (!r || r.level <= level) break;
        mark(
          r.kind === "loading" ? `loading:${r.parentId}` : r.item.id,
          "inside",
        );
      }
    }
    // A line on the tree's top or bottom edge has no row beyond it.
    const line = (row: string, as: string, end: number) => {
      mark(row, as);
      if (indexOf.get(row) === end) mark(row, "edge");
    };
    const before =
      first ?? (target.position === "before" ? target.over : undefined);
    if (before !== undefined) line(before, "before", 0);
    if (target.position === "after")
      line(target.over, "after", rows.length - 1);
    return marks;
  };

  const showDrop = (next: TreeDrop | undefined) => {
    const now = drops.drop;
    if (
      now?.first === next?.first &&
      now?.target.parentId === next?.target.parentId &&
      now?.target.index === next?.target.index &&
      now?.target.over === next?.target.over &&
      now?.target.position === next?.target.position
    )
      return;
    drops.drop = next;
    drops.draw(next ? marksOf(next) : NO_MARKS);
  };

  // The rows a drop marks change with the tree: a branch it rests on opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `marksOf` reads the rows of this render
  React.useLayoutEffect(() => {
    if (drops.drop) drops.draw(marksOf(drops.drop));
  }, [drops, rows]);

  const stopHover = () => {
    const session = drag.current;
    if (session?.hover) clearTimeout(session.hover.timer);
    if (session) session.hover = undefined;
  };

  const stopScroll = () => {
    const session = drag.current;
    if (session?.frame !== undefined) cancelAnimationFrame(session.frame);
    if (session) session.frame = undefined;
  };

  /** Works out what a drop on `target`, under the pointer, would do, and shows it. */
  const judge = (target: EventTarget | null) => {
    const session = drag.current;
    if (!session) return undefined;
    session.top = root.current?.getBoundingClientRect().top;
    const found = dropAt(target, session.y);
    showDrop(found);
    if (!found) {
      stopHover();
      return undefined;
    }
    // Resting on a closed branch the drop goes into opens it.
    const parent =
      found.target.position === "into" && found.target.parentId !== undefined
        ? rows[indexOf.get(found.target.parentId) ?? -1]
        : undefined;
    const opens =
      !locked &&
      parent?.kind === "item" &&
      parent.branch &&
      !parent.expanded &&
      found.target.parentId;
    if (!opens) stopHover();
    else if (session.hover?.key !== opens) {
      stopHover();
      session.hover = {
        key: opens,
        timer: setTimeout(
          () => latest.current.setOpen(opens, true),
          HOVER_OPEN_MS,
        ),
      };
    }
    return found;
  };
  const judging = React.useRef(judge);
  judging.current = judge;

  const rowUnder = ({ x, y }: { x: number; y: number }) =>
    root.current?.ownerDocument.elementFromPoint?.(x, y) ?? null;

  // How far a pointer at `y` scrolls the tree in a frame: near the scroller's
  // edge, the top one below the pins, faster the nearer it is.
  const edgeBy = (y: number) => {
    const el = root.current;
    if (!el) return 0;
    const { top, bottom } = scrollerEdges(el, scrollerOf(el));
    return edgeScrollBy(y, top + pinsBottom.current, bottom);
  };

  // Scrolls while the pointer rests near an edge.
  const edgeScroll = () => {
    const session = drag.current;
    if (!session || session.frame !== undefined) return;
    const step = () => {
      const el = root.current;
      const now = drag.current;
      if (!el || !now) return;
      now.frame = undefined;
      const by = edgeBy(now.y);
      if (by === 0) return;
      scrollBy(el, scrollerOf(el), by);
      // The rows have moved under a pointer at rest, which the browser tells of only every few
      // hundred milliseconds, or not at all. At the scroll's end they stand still, as the drop does.
      if (el.getBoundingClientRect().top !== now.top)
        judging.current(rowUnder(now));
      now.frame = requestAnimationFrame(step);
    };
    session.frame = requestAnimationFrame(step);
  };

  const clearDrop = () => {
    stopHover();
    stopScroll();
    showDrop(undefined);
  };

  const handleDragStart = (event: React.DragEvent<HTMLDivElement>) => {
    onDragStart?.(event);
    if (event.defaultPrevented || !onMove) return;
    const id = idAt(event.target);
    const item = id === undefined ? undefined : itemOf(id);
    const el = id === undefined ? undefined : elements.get(id);
    const group = id === undefined ? [] : targetsOf(id);
    if (!item || !el || group.length === 0 || !group.every(movable)) return;
    const data = event.dataTransfer;
    // Dragged out of the tree, a row is the link it is.
    const href = el.tagName === "A" ? (el as HTMLAnchorElement).href : "";
    if (href) data.setData("text/uri-list", href);
    data.setData("text/plain", href || (textValue?.(item) ?? labelText(el)));
    data.setData(DRAG_TYPE, dragToken);
    data.effectAllowed = "all";
    // The row as the drag image, drawn off screen.
    const rect = el.getBoundingClientRect();
    const doc = el.ownerDocument;
    const image = doc.createElement("div");
    image.setAttribute("aria-hidden", "true");
    setSlot(image, "tree-drag-image");
    image.className = partClass("tree-drag-image");
    // At the end of the page, it stands in no direction of the tree's.
    if (isRtl(el) !== isRtl(doc.body)) image.dir = isRtl(el) ? "rtl" : "ltr";
    image.style.width = `${rect.width}px`;
    if (group.length === 1) {
      image.style.height = `${rect.height}px`;
      image.append(el.cloneNode(true));
    } else {
      // Several rows: counted on the one dragged.
      image.setAttribute("data-several", "");
      const line = doc.createElement("div");
      setSlot(line, "tree-drag-line");
      line.className = partClass("tree-drag-line");
      line.style.height = `${rect.height}px`;
      line.append(el.cloneNode(true));
      const count = doc.createElement("span");
      setSlot(count, "tree-drag-count");
      count.className = partClass("tree-drag-count");
      count.textContent = String(group.length);
      line.append(count);
      image.append(line);
    }
    doc.body.append(image);
    data.setDragImage?.(
      image,
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
    const sources = group.map((g) => g.id);
    drag.current = {
      from: id as string,
      sources,
      x: event.clientX,
      y: event.clientY,
      image,
    };
    setDragSource(sources);
  };

  // Says whether a drop here is taken, and shows where it would go.
  const takeDrag = (event: React.DragEvent<HTMLDivElement>) => {
    const session = drag.current;
    // Another tree's drag, a file from the desktop, text from a page: not
    // this tree's to take.
    if (
      event.defaultPrevented ||
      !session ||
      !event.dataTransfer.types.includes(DRAG_TYPE)
    )
      return;
    session.x = event.clientX;
    session.y = event.clientY;
    edgeScroll();
    // A scroll near an edge carries other rows under a pointer at rest, and the browser goes by
    // the answer it last had, for as long as the rest lasts in Firefox: so while there is more to
    // scroll it is taken on any row, and a release where nothing is marked moves nothing.
    const el = event.currentTarget;
    const taken =
      judge(event.target) !== undefined ||
      roomAlong(el, scrollerOf(el), edgeBy(session.y));
    if (taken) event.preventDefault();
    event.dataTransfer.dropEffect = taken ? "move" : "none";
  };

  // Chromium asks only here as a drag comes onto another row, as each step of the scroll has it do.
  const handleDragEnter = (event: React.DragEvent<HTMLDivElement>) => {
    onDragEnter?.(event);
    takeDrag(event);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    onDragOver?.(event);
    takeDrag(event);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    onDragLeave?.(event);
    const to = event.relatedTarget;
    if (drag.current && !(isNode(to) && root.current?.contains(to)))
      clearDrop();
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    onDrop?.(event);
    const session = drag.current;
    if (
      event.defaultPrevented ||
      !session ||
      !event.dataTransfer.types.includes(DRAG_TYPE)
    )
      return;
    event.preventDefault();
    // Chromium hands the drop to the row it last told of the drag, which the scroll may have
    // carried on since.
    session.x = event.clientX;
    session.y = event.clientY;
    const found = judge(rowUnder(session) ?? event.target);
    const sources = itemsOf(session.sources);
    clearDrop();
    if (found && sources) move(sources, found.target, session.from);
  };

  const handleDragEnd = (event: React.DragEvent<HTMLDivElement>) => {
    onDragEnd?.(event);
    if (!drag.current) return;
    clearDrop();
    drag.current.image?.remove();
    drag.current = undefined;
    setDragSource(undefined);
  };

  // `pin` is the copy's top within the pins, for a row drawn pinned.
  const renderItem = (row: TreeRow<T>, pin?: number) => {
    const pinned = pin !== undefined;
    const { item } = row;
    const id = item.id;
    const isCurrent = id === current;
    const isRenaming = !pinned && id === renaming;
    const isSelected = shownSelection.has(id);
    const name = textValue?.(item);
    return (
      <ItemRow
        key={id}
        row={row}
        drops={drops}
        index={pinned ? undefined : indexOf.get(id)}
        toggle={() => toggle(row, pin)}
        rowRef={(el) => {
          if (el) rowIds.set(el, id);
        }}
        marks={{
          "data-focused": !pinned && hasFocus && id === focusId,
          // A copy covering its focused row shows the ring the row cannot.
          "data-focus-visible": pinned && id === shownFocus,
          "data-renaming": isRenaming,
          "data-icon-hover": id === iconHover,
          "data-cut": !pinned && cut?.includes(id) === true,
          "data-dragging": !pinned && dragSource?.includes(id) === true,
        }}
        context={{
          row,
          pinned,
          current: isCurrent,
          currentToken,
          tabStop: !pinned && !isRenaming && id === tabStop,
          busy: row.expanded && !locked && item.children === undefined,
          draggable: !pinned && movable(item),
          menu: !pinned && menu !== undefined,
          selectable,
          selected: isSelected,
          register,
          activate: (event, place) => activate(row, event, place, pin),
        }}
        after={
          <>
            {selectable && (
              <SelectBox checked={isSelected} revealed={id === iconHover} />
            )}
            {isRenaming && (
              <RenameField
                initial={
                  renameValue?.(item) ?? name ?? labelText(elements.get(id))
                }
                selection={(value) =>
                  renameSelection?.(item, value) ?? [0, value.length]
                }
                validate={(value) => validateName?.(item, value)}
                labels={labels}
                onFinish={(value, focus) => finishRename(id, value, focus)}
              />
            )}
            {menu && (
              <RowMenu
                pinned={pinned}
                name={name}
                labels={labels}
                open={!pinned && menuFor === id}
                onOpenChange={(open) => setMenuFor(open ? id : undefined)}
                items={() => menu(item, actionsFor(item))}
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  const renameId = renameAfterMenu.current;
                  renameAfterMenu.current = undefined;
                  if (renameId !== undefined)
                    latest.current.startRename(renameId);
                  else elements.get(id)?.focus({ preventScroll: true });
                }}
              />
            )}
          </>
        }
      >
        {children(item, {
          level: row.level,
          branch: row.branch,
          expanded: row.expanded,
          current: isCurrent,
          match: row.match,
          pinned,
          selected: isSelected,
        })}
      </ItemRow>
    );
  };

  const renderHeading = (row: TreeHeadingRow<T>, index?: number) => (
    <HeadingRow
      key={`heading:${row.section}`}
      title={row.item.section ?? ""}
      index={index}
      section={row.section}
      drops={drops}
      rowRef={(el) => {
        if (el) rowIds.set(el, row.section);
      }}
    />
  );

  const renderRow = (row: TreeAnyRow<T>, index: number) =>
    row.kind === "loading" ? (
      <LoadingRow
        key={`loading:${row.parentId}`}
        row={row}
        index={index}
        label={loadingLabel}
        drops={drops}
      />
    ) : row.kind === "heading" ? (
      renderHeading(row, index)
    ) : (
      renderItem(row)
    );

  // A scroll draws the window again and nothing else of the tree, so the rows
  // still in it are the very elements they were, which React leaves alone.
  const drawn = new Map<number, React.ReactNode>();
  const drawnRow = (row: TreeAnyRow<T>, index: number) => {
    if (!drawn.has(index)) drawn.set(index, renderRow(row, index));
    return drawn.get(index);
  };

  const renderWindow = ({ view, rowHeight }: TreePlace) => {
    // The rows near the screen, and wherever they are, the rows the keyboard
    // and the current place need mounted. Until the rows are measured (on the
    // server, in the first frame) the first few stand in for the window.
    let segments: TreeSegment[] | undefined;
    if (virtual) {
      const range =
        view && rowHeight
          ? windowRange(rows.length, rowHeight, view)
          : { start: 0, end: Math.min(rows.length, TREE_INITIAL_ROWS) };
      // The rows a rename, a drag and a menu stand on stay mounted too, so
      // none loses its field, its source or its focus to a scroll.
      const keep = [
        tabStop,
        current,
        focusId,
        pendingFocus.current?.id,
        renaming,
        ...(dragSource ?? []),
        menuFor,
      ].flatMap((id) => (id === undefined ? [] : (indexOf.get(id) ?? [])));
      segments = mountedSegments(rows.length, range, keep);
    }
    const pins =
      stickyBranches && view && rowHeight
        ? pinnedRows(
            rows,
            rowHeight,
            view,
            maxPins(rowHeight, view.height),
            sectioned,
          )
        : [];
    const lastPin = pins.at(-1);
    pinsBottom.current = lastPin && rowHeight ? lastPin.top + rowHeight : 0;

    // A run of rows as mounted: in one flat list, so a gap appearing before a
    // run of rows does not remount them.
    const renderRun = (start: number, end: number) =>
      segments
        ? segmentsWithin(segments, start, end).flatMap((segment, i) =>
            segment.kind === "gap" ? (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: a gap is only a height
                key={`gap:${i}`}
                aria-hidden
                data-slot={slotOf("tree-gap")}
                className={partClass("tree-gap")}
                style={{
                  height: `calc(var(--orz-tree-row) * ${segment.rows})`,
                }}
              />
            ) : (
              rows
                .slice(segment.start, segment.end)
                .map((row, j) => drawnRow(row, segment.start + j))
            ),
          )
        : rows.slice(start, end).map((row, j) => drawnRow(row, start + j));

    return (
      <>
        {pins.length > 0 && (
          <div
            aria-hidden
            data-slot={slotOf("tree-pins")}
            className={partClass("tree-pins")}
          >
            {pins.map((pin, k) => {
              const row = rows[pin.index] as TreeRow<T> | TreeHeadingRow<T>;
              return (
                <div
                  key={row.item.id}
                  data-slot={slotOf("tree-pin")}
                  style={{ top: pin.top, zIndex: pins.length - k }}
                  className={partClass("tree-pin")}
                >
                  {row.kind === "heading"
                    ? renderHeading(row)
                    : renderItem(row, pin.top)}
                </div>
              );
            })}
          </div>
        )}
        {parts.map(({ section, start, end }) =>
          section === undefined ? (
            <React.Fragment key="roots">{renderRun(start, end)}</React.Fragment>
          ) : (
            // Named by its heading's text, which a virtual tree may not have
            // mounted, rather than pointing at the heading.
            // biome-ignore lint/a11y/useSemanticElements: a fieldset is not allowed in a tree
            <div
              key={`section:${section}`}
              role="group"
              aria-label={items.find((item) => item.id === section)?.section}
              data-slot={slotOf("tree-section")}
              className={partClass("tree-section")}
            >
              {renderRun(start, end)}
            </div>
          ),
        )}
      </>
    );
  };

  return (
    <div
      role="tree"
      data-slot={slotOf("tree")}
      data-virtual={virtual ? "" : undefined}
      data-selecting={shownSelection.size > 0 ? "" : undefined}
      aria-multiselectable={selectable || undefined}
      tabIndex={rows.length === 0 ? -1 : undefined}
      className={clsx(partClass("tree"), className)}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onContextMenu={handleContextMenu}
      onDragStart={handleDragStart}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onDragEnd={handleDragEnd}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDownCapture={handlePointerDownCapture}
      onClickCapture={handleClickCapture}
      {...props}
      ref={setRoot}
    >
      <TreeWindow viewport={viewport}>{renderWindow}</TreeWindow>
    </div>
  );
}

/** An ancestor's guide down the row, one per level. */
function Guides({ continues }: { continues: readonly boolean[] }) {
  return continues.map((_, k) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: one per level, never reordered
      key={k}
      aria-hidden
      data-slot={slotOf("tree-guide")}
      style={{
        insetInlineStart: `calc(var(--orz-tree-inset) + ${k} * var(--orz-tree-step) + var(--orz-tree-line))`,
      }}
      className={partClass("tree-guide")}
    />
  ));
}

type RowMarks = Record<`data-${string}`, boolean>;

function ItemRow({
  row,
  drops,
  index,
  toggle,
  rowRef,
  marks,
  context,
  after,
  children,
}: {
  row: TreeRow<{ id: string; children?: readonly unknown[] }>;
  drops: ReturnType<typeof useTreeDrop>;
  /** Its place among the visible rows; none for a pinned copy. */
  index: number | undefined;
  toggle: () => void;
  rowRef: (el: HTMLDivElement | null) => void;
  marks: RowMarks;
  context: RowContext;
  /** The rename field and the ⋯ button, beside the item rather than in it. */
  after: React.ReactNode;
  children: React.ReactNode;
}) {
  const kids = row.item.children;
  const opens = row.branch && (kids === undefined || kids.length > 0);
  const dropMarks = useDropMarks(drops, row.item.id, context.pinned);
  return (
    <div
      ref={rowRef}
      role="none"
      {...dropMarks}
      {...Object.fromEntries(
        Object.entries(marks).map(([k, on]) => [k, on ? "" : undefined]),
      )}
      data-slot={slotOf("tree-row")}
      data-index={index}
      data-pinned={context.pinned ? "" : undefined}
      // A sweep crosses the row itself, under the copy pinned over it.
      data-sweep-key={
        context.selectable && !context.pinned ? row.item.id : undefined
      }
      data-current={context.current ? "" : undefined}
      // "true", as the theme's data-selected variant reads it.
      data-selected={context.selected ? "true" : undefined}
      data-match={row.match ? "" : undefined}
      data-level={row.level}
      data-first={row.level === 1 && row.posinset === 1 ? "" : undefined}
      data-last={row.last ? "" : undefined}
      data-branch={row.branch ? "" : undefined}
      data-expanded={row.expanded ? "" : undefined}
      style={{ "--orz-tree-level": row.level } as React.CSSProperties}
      className={partClass("tree-row")}
    >
      <Guides continues={row.continues} />
      {/* Pointer only, and kept off the focus: the treeitem's aria-expanded
          says what the toggle shows, and ← and → work it. */}
      <span
        aria-hidden
        data-slot={slotOf("tree-toggle")}
        className={partClass("tree-toggle")}
        onMouseDown={opens ? (event) => event.preventDefault() : undefined}
        onClick={
          opens
            ? (event) => {
                event.stopPropagation();
                toggle();
              }
            : undefined
        }
      >
        {opens && (
          <ChevronRightIcon
            data-slot={slotOf("tree-chevron")}
            className={partClass("tree-chevron")}
          />
        )}
      </span>
      <TreeRowContext.Provider value={context}>
        {children}
      </TreeRowContext.Provider>
      {after}
    </div>
  );
}

function LoadingRow({
  row,
  index,
  label,
  drops,
}: {
  row: TreeLoadingRow;
  index: number;
  label: string;
  drops: ReturnType<typeof useTreeDrop>;
}) {
  const dropMarks = useDropMarks(drops, `loading:${row.parentId}`);
  return (
    <div
      role="none"
      data-slot={slotOf("tree-row")}
      data-index={index}
      data-loading=""
      data-level={row.level}
      data-last=""
      {...dropMarks}
      style={{ "--orz-tree-level": row.level } as React.CSSProperties}
      className={partClass("tree-row")}
    >
      <Guides continues={row.continues} />
      <span
        aria-hidden
        data-slot={slotOf("tree-toggle")}
        className={partClass("tree-toggle")}
      />
      <span
        role="treeitem"
        tabIndex={-1}
        aria-disabled="true"
        aria-level={row.level}
        data-slot={slotOf("tree-loading")}
        className={partClass("tree-loading")}
      >
        <Skeleton className={cls("orz-tree-loading-bar")} />
        <span
          data-slot={slotOf("tree-loading-label")}
          className={partClass("tree-loading-label")}
        >
          {label}
        </span>
      </span>
    </div>
  );
}

/**
 * A section's heading: one row tall, so a virtual tree's rows keep their places, its text over
 * the column its roots' icons start in. Hidden from a screen reader, which hears the section's
 * name on its group. A drag over it drops into the section, which it shows as a branch shows a
 * drop into it.
 */
function HeadingRow({
  title,
  index,
  section,
  drops,
  rowRef,
}: {
  title: string;
  /** Its place among the visible rows; none for a pinned copy. */
  index: number | undefined;
  section: string;
  drops: ReturnType<typeof useTreeDrop>;
  rowRef: (el: HTMLDivElement | null) => void;
}) {
  const dropMarks = useDropMarks(drops, section);
  return (
    <div
      ref={rowRef}
      aria-hidden
      data-slot={slotOf("tree-heading")}
      data-index={index}
      data-pinned={index === undefined ? "" : undefined}
      {...dropMarks}
      className={partClass("tree-heading")}
    >
      <span
        data-slot={slotOf("tree-heading-text")}
        className={partClass("tree-heading-text")}
      >
        {title}
      </span>
    </div>
  );
}

/**
 * The rename field, over the row's label from its start to whatever follows the name (a count,
 * a status), or the item's end. A sibling of the item, not inside it: an `a` holds no field, and
 * an `asChild` link is the app's to keep whole.
 */
function RenameField({
  initial,
  selection,
  validate,
  labels,
  onFinish,
}: {
  initial: string;
  selection: (value: string) => readonly [number, number];
  validate: (name: string) => string | undefined;
  labels: TreeLabels;
  /** The name to commit, or undefined to put the old one back; `focus` returns it to the row. */
  onFinish: (name: string | undefined, focus: boolean) => void;
}) {
  const [value, setValue] = React.useState(initial);
  const [place, setPlace] = React.useState<{
    insetInlineStart: number;
    insetInlineEnd: number;
  }>();
  const box = React.useRef<HTMLSpanElement>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const done = React.useRef(false);
  const messageId = React.useId();

  const name = value.trim();
  // An empty or unchanged name is no error: it puts the old one back.
  const unchanged = name === "" || name === initial;
  const message = unchanged ? undefined : validate(name);

  const finish = (how: "enter" | "blur" | "escape") => {
    if (done.current || (how === "enter" && message !== undefined)) return;
    done.current = true;
    const keep = how !== "escape" && !unchanged && message === undefined;
    onFinish(keep ? name : undefined, how !== "blur");
  };
  const latest = React.useRef(finish);
  latest.current = finish;

  React.useLayoutEffect(() => {
    const row = box.current?.parentElement;
    const item = row?.querySelector(sel("orz-tree-item"));
    if (!row || !item) return;
    const measure = () => {
      const label = item.querySelector(sel("orz-tree-label"));
      const start = label?.querySelector("[data-rename-from]") ?? label;
      const rowRect = row.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      const rtl = isRtl(item);
      // How far an edge of `box` is into the row, along the line.
      const startOf = (box: DOMRect) =>
        rtl ? rowRect.right - box.right : box.left - rowRect.left;
      const endOf = (box: DOMRect) =>
        rtl ? rowRect.right - box.left : box.right - rowRect.left;
      const lead = item.firstElementChild?.getBoundingClientRect();
      const from = start
        ? startOf(start.getBoundingClientRect())
        : lead
          ? endOf(lead)
          : startOf(itemRect);
      let to =
        endOf(itemRect) -
        (Number.parseFloat(getComputedStyle(item).paddingInlineEnd) || 0);
      // The first thing drawn after the name; a screen reader's text
      // (sr-only, absolute) takes no room.
      for (let el = label?.nextElementSibling; el; el = el.nextElementSibling) {
        if (getComputedStyle(el).position === "absolute") continue;
        to = startOf(el.getBoundingClientRect()) - RENAME_GAP;
        break;
      }
      setPlace({
        // Over a whole label its text starts where the name's did; from a
        // part of one it keeps clear of the part before.
        insetInlineStart: from - (start === label ? RENAME_INSET : 0),
        insetInlineEnd: rowRect.width - to,
      });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(item);
    return () => observer.disconnect();
  }, []);

  // Mounted to be typed in, with the part of the name a reader most often
  // changes selected.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it opens
  React.useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const [start, end] = selection(initial);
    el.setSelectionRange(start, end);
  }, []);

  // Escape is the field's alone: heard before a dialog or sheet around the
  // tree, which listens on the document, can close.
  React.useEffect(() => {
    const el = input.current;
    const win = el?.ownerDocument.defaultView;
    if (!el || !win) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.target !== el) return;
      event.stopPropagation();
      event.preventDefault();
      latest.current("escape");
    };
    win.addEventListener("keydown", onKey, true);
    return () => win.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <span
      ref={box}
      data-slot={slotOf("tree-rename-box")}
      className={partClass("tree-rename-box")}
      style={place}
    >
      <Popover open={message !== undefined}>
        <PopoverAnchor asChild>
          <Input
            ref={input}
            data-slot={slotOf("tree-rename")}
            aria-label={labels.renameItem(initial)}
            aria-invalid={message !== undefined || undefined}
            aria-describedby={message === undefined ? undefined : messageId}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing)
                return;
              event.preventDefault();
              finish("enter");
            }}
            // Leaving for another window is not leaving the field: it is
            // still open on the way back.
            onBlur={(event) => {
              if (event.currentTarget.ownerDocument.hasFocus()) finish("blur");
            }}
            dir="auto"
            className={cls("orz-tree-rename")}
          />
        </PopoverAnchor>
        <PopoverContent
          side="bottom"
          align="start"
          role="status"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          className={cls("orz-tree-rename-popover")}
        >
          <p id={messageId} data-slot={slotOf("tree-rename-message")}>
            {message}
          </p>
        </PopoverContent>
      </Popover>
    </span>
  );
}

/**
 * A selectable row's checkbox, drawn over its icon: on a selected row, on the row whose icon the
 * pointer is on, and on every row on touch once a selection is under way. Only drawn: a press
 * falls through to the item under it, which stays the link it is, and the treeitem's
 * `aria-selected` tells a screen reader. Measured, so it is not in a page rendered on the server.
 * The icon stays the item's, which hides it where the box is drawn.
 */
function SelectBox({
  checked,
  revealed,
}: {
  checked: boolean;
  revealed: boolean;
}) {
  const box = React.useRef<HTMLSpanElement>(null);
  const [place, setPlace] = React.useState<{
    insetInlineStart: number;
    width: number;
  }>();

  React.useLayoutEffect(() => {
    const row = box.current?.parentElement;
    const item = row?.querySelector(sel("orz-tree-item"));
    if (!row || !item) return;
    const measure = () => {
      const icon = iconPlace(row);
      if (!icon) return;
      const width = icon.right - icon.left;
      setPlace((prev) =>
        prev?.insetInlineStart === icon.start && prev.width === width
          ? prev
          : { insetInlineStart: icon.start, width },
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(item);
    return () => observer.disconnect();
  }, []);

  return (
    <span
      ref={box}
      aria-hidden
      data-slot={slotOf("tree-select")}
      data-placed={place ? "" : undefined}
      className={partClass("tree-select")}
      style={place}
    >
      {place && (
        <SelectSlot checked={checked} revealed={revealed} tabIndex={-1} />
      )}
    </span>
  );
}

/** The field's edge against the name's, so its text starts where the name's did. */
const RENAME_INSET = 5;
/** The room kept between the field and what follows the name. */
const RENAME_GAP = 4;

/**
 * The ⋯ button at a row's end and the one menu it opens. Its column stays when it is not drawn,
 * so what the row shows at its end keeps still, and a pinned copy keeps it empty.
 */
function RowMenu({
  pinned,
  name,
  labels,
  open,
  onOpenChange,
  items,
  onCloseAutoFocus,
}: {
  pinned: boolean;
  /** The row's `textValue`; read from its label when the app gives none. */
  name: string | undefined;
  labels: TreeLabels;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: () => React.ReactNode;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const button = React.useRef<HTMLButtonElement>(null);
  const [read, setRead] = React.useState("");
  React.useLayoutEffect(() => {
    if (name !== undefined) return;
    const text = labelText(
      button.current
        ?.closest(sel("orz-tree-row"))
        ?.querySelector(sel("orz-tree-item")),
    );
    if (text !== read) setRead(text);
  });
  // The items are asked for only while the menu is open, and kept through
  // its closing.
  const content = React.useRef<React.ReactNode>(null);
  if (open) content.current = items();

  if (pinned) {
    return (
      <span
        aria-hidden
        data-slot={slotOf("tree-row-menu-cell")}
        className={partClass("tree-row-menu-cell")}
      >
        <span
          data-slot={slotOf("tree-row-menu-room")}
          className={partClass("tree-row-menu-room")}
        />
      </span>
    );
  }
  return (
    <span
      data-slot={slotOf("tree-row-menu-cell")}
      className={partClass("tree-row-menu-cell")}
    >
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={button}
            variant="ghost"
            size="icon-xs"
            tabIndex={-1}
            aria-label={labels.rowActions(name ?? read)}
            data-slot={slotOf("tree-row-menu")}
            // As the toggle: a press leaves the focus on the row.
            onMouseDown={(event) => event.preventDefault()}
            className={cls("orz-tree-row-menu")}
          >
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={onCloseAutoFocus}>
          {content.current}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}

/**
 * A row's place, rendered by a `Tree`'s `children`: an `a` given `href`, a router's link or a
 * `button` (a place held in app state) through `asChild`, or with neither a grouping node, which
 * opens and closes. Lead with an icon, then a `TreeLabel`, and end with a `TreeCount` as needed.
 * In a `selectable` tree the checkbox takes the icon's place; a row with no icon keeps that
 * room before its label. The tree sets its role, focus and `aria-*`, and leaves them off a pinned
 * copy, which only a pointer reaches.
 */
function TreeItem({
  asChild = false,
  className,
  onClick,
  ref,
  ...props
}: React.ComponentProps<"a"> & { asChild?: boolean }) {
  const context = React.useContext(TreeRowContext);
  if (!context) throw new Error("TreeItem renders inside a Tree's row");
  const { row, register, pinned } = context;
  const id = idOf(row);
  const place = asChild || props.href !== undefined;
  // Typed as the anchor its props are: a grouping node's div takes none an
  // anchor lacks.
  const Comp = (asChild ? Slot.Root : place ? "a" : "div") as "a";
  const setRef = React.useCallback(
    (el: HTMLElement | null) => {
      // The real row's element is the one the keyboard moves to.
      if (!pinned) register(id, el);
      const anchor = el as HTMLAnchorElement | null;
      if (typeof ref === "function") ref(anchor);
      else if (ref) ref.current = anchor;
    },
    [register, pinned, id, ref],
  );
  return (
    <Comp
      {...props}
      ref={setRef}
      {...(pinned
        ? {
            tabIndex: -1,
            // A press would focus the copy, which the keyboard cannot use.
            onMouseDown: (event: React.MouseEvent<HTMLAnchorElement>) => {
              props.onMouseDown?.(event);
              event.preventDefault();
            },
          }
        : {
            role: "treeitem",
            tabIndex: context.tabStop ? 0 : -1,
            "aria-level": row.level,
            "aria-posinset": row.posinset,
            "aria-setsize": row.setsize,
            "aria-expanded": row.branch ? row.expanded : undefined,
            "aria-current": context.current ? context.currentToken : undefined,
            "aria-selected": context.selectable ? context.selected : undefined,
            "aria-busy": context.busy || undefined,
            "aria-haspopup": context.menu ? "menu" : undefined,
            draggable: context.draggable && !place ? true : undefined,
          })}
      data-slot={slotOf("tree-item")}
      // On the item rather than read off the tree, as a drag's image copies the item alone.
      data-selectable={context.selectable ? "" : undefined}
      onClick={(event) => {
        onClick?.(event);
        context.activate(event, place);
      }}
      className={clsx(partClass("tree-item"), className)}
    />
  );
}

/**
 * The row's text, truncated to fit. A rename field covers it, starting at a descendant marked
 * `data-rename-from` when there is one.
 */
function TreeLabel({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      dir="auto"
      data-slot={slotOf("tree-label")}
      className={clsx(partClass("tree-label"), className)}
      {...props}
    />
  );
}

/** A count, size or offset at the row's end. */
function TreeCount({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot={slotOf("tree-count")}
      className={clsx(partClass("tree-count"), className)}
      {...props}
    />
  );
}

export { Tree, TreeCount, TreeItem, TreeLabel };
