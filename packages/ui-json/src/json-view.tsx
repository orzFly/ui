// Ported from PicoTera (BSD-3-Clause); see NOTICE.

import "#base/json-view.css";
import "#look/json-view.css";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@orz/ui/components/dropdown-menu";
import {
  ToolbarButton,
  ToolbarItem,
  ToolbarSearch,
  type ToolbarSearchHandle,
} from "@orz/ui/components/toolbar";
import { copyToClipboard } from "@orz/ui/lib/clipboard";
import { isShortcut } from "@orz/ui/lib/keyboard";
import { isElement } from "@orz/ui/lib/other-window";
import { useLayoutRead } from "@orz/ui/lib/read-layout";
import {
  useGivenDirection,
  useStandingDirection,
} from "@orz/ui/lib/standing-direction";
import { slotOf } from "@orz/ui/names";
import {
  ContentCopy,
  ContentFrame,
  ContentHeader,
} from "@orz/ui-content/attachment";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { clsx } from "clsx";
import {
  BracesIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  CodeIcon,
  CopyIcon,
  FileBracesIcon,
  KeyRoundIcon,
  ListChecksIcon,
  RouteIcon,
  ScanSearchIcon,
  WrapTextIcon,
} from "lucide-react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { useControllable } from "./controllable.ts";
import { InspectDialog, type InspectTarget } from "./inspect-dialog.tsx";
import {
  indentOf,
  JsonRowView,
  type OnRowMenu,
  PointMenu,
  RowMenu,
  SelectionMenu,
} from "./json-row.tsx";
import { DEFAULT_LABELS, type JsonViewLabels } from "./labels.ts";
import { cls, partClass, sel } from "./names.ts";
import {
  anchorOf,
  bucketHolding,
  bucketSelection,
  type Cursor,
  type DragPoint,
  dragSelection,
  extendPage,
  extendToEnd,
  extendVertical,
  focusOf,
  focusRowOf,
  hasKey,
  indexRows,
  isBucketRow,
  isInside,
  isItemRow,
  isNodeRow,
  liftMembers,
  memberCountOf,
  moveLeft,
  movePage,
  moveRight,
  moveToEnd,
  moveToRow,
  moveVertical,
  type Part,
  rangeTo,
  sameSelection,
  selectAll,
  selectionAfterCollapse,
  selectionAfterCollapseAll,
  selectionExists,
  selectionRows,
  selectionSource,
  selectionTextOf,
} from "./selection.ts";
import {
  expandLevels,
  flatten,
  isInBucket,
  isRecursive,
  type JsonBucketRow,
  type JsonNodeRow,
  type JsonRow,
  jsonTextOf,
  keysToOpen,
  PREVIEW_LIMIT,
  prettyJsonOf,
  ROW_BUDGET,
  readBucketKey,
  resolvePath,
  revealKeys,
  rewalk,
  searchPaths,
  type Toggled,
  type Walked,
  WRAP_PREVIEW_LIMIT,
} from "./tree.ts";
import type { JsonDocument, JsonSelection, JsonSummary } from "./types.ts";
import { WarningStrip } from "./warning-strip.tsx";

export type JsonViewProps = (
  | { value: unknown; document?: never }
  | { document: JsonDocument; value?: never }
) & {
  /** A collapsed non-empty object's one-line summary. Default: none, the row reads `{…}`. */
  summary?: (record: Record<string, unknown>) => JsonSummary | null;

  /**
   * Levels open on first show and on a new value, the root counting as the first: 1 lists the
   * root's members, all closed. A level that would pass the row budget stays closed whole.
   * Default 3.
   */
  defaultExpandDepth?: number;

  /** The selection, controlled; `null` for none. */
  selection?: JsonSelection | null;
  defaultSelection?: JsonSelection | null;
  onSelectionChange?: (selection: JsonSelection | null) => void;

  /** Soft wrap: strings wrap and previews cut at 1000 characters, not 160. */
  wrap?: boolean;
  defaultWrap?: boolean;
  onWrapChange?: (wrap: boolean) => void;

  /** Take the parent's height. Without it the view grows to its rows, up to `maxHeight`. */
  fill?: boolean;
  /** px, or a CSS length; default 480. Ignored with `fill`. */
  maxHeight?: number | string;
  /** The header's Inspect document button. Default true; the dialog's nested view sets false. */
  inspectRoot?: boolean;
  /**
   * The block's name in its header, such as the file the document came from. Without one the
   * header shows the document's `format` in its place, else `json`.
   */
  name?: ReactNode;

  /**
   * Hands the header's commands to a bar of the caller's (a card's header, the viewer's title
   * bar) instead of drawing a header of its own: the search, the match count while there is a
   * query, Collapse all, Expand all, Wrap lines and Inspect document, as toolbar parts
   * (`ToolbarSearch`, `ToolbarItem`, `ToolbarButton`) at the bar's size, wrapped in nothing.
   * `copy` is its Copy, kept apart so that it can stand last in a bar that adds commands of its
   * own; a bar that copies the text itself leaves it out. What it returns is drawn where the
   * header was; Ctrl+F in the tree focuses that search.
   */
  toolbar?: (parts: ReactNode, copy: ReactNode) => ReactNode;
  /**
   * The view's edge: the block's frame, as every block in a document has. Default true; false
   * inside a surface that frames it already.
   */
  frame?: boolean;

  /** Every visible and announced string; English by default. */
  labels?: Partial<JsonViewLabels>;
  className?: string;
};

/** How long typing rests before the full-depth search runs. */
const SEARCH_DEBOUNCE_MS = 180;
/** The band along the scroller's edges where a drag scrolls it, and its top speed per frame. */
const EDGE_PX = 40;
const EDGE_SPEED = 18;
const ROW_BUDGET_TEXT = ROW_BUDGET.toLocaleString("en");
/** How long typed characters add up to one search for a row, as `Tree`'s do. */
const TYPEAHEAD_MS = 500;
/**
 * WebKitGTK sends a keypress's copy event twice when the focus is on an element that holds no
 * text and nothing is selected; a second one this soon after is the same copy.
 */
const COPY_REPEAT_MS = 100;

/**
 * A JSON value as a windowed tree: one row per visible node, so a collapsed container costs one
 * row however large it is, and a container of thousands of members shows them in buckets.
 * Keys, values and ranges of members are selected as tokens and copied as JSON; a parsed
 * `document` adds its comments and Copy source.
 */
export function JsonView(props: JsonViewProps) {
  const {
    wrap: wrapProp,
    defaultWrap = false,
    onWrapChange,
    document: documentProp,
    value,
  } = props;
  const [wrap, setWrap] = useControllable(
    wrapProp,
    defaultWrap,
    onWrapChange,
    Object.is,
  );
  const document = useMemo<JsonDocument>(
    () => documentProp ?? { value },
    [documentProp, value],
  );
  // A new value or document, by reference, starts the view over: expansion, search, warnings
  // and an uncontrolled selection. Wrap is the reader's and stays.
  const input = documentProp ?? value;
  const [generation, setGeneration] = useState({ input, key: 0 });
  if (!Object.is(generation.input, input)) {
    setGeneration({ input, key: generation.key + 1 });
  }
  return (
    <JsonViewBody
      key={generation.key}
      {...props}
      document={document}
      wrap={wrap}
      setWrap={setWrap}
    />
  );
}

type BodyProps = Omit<JsonViewProps, "value" | "document" | "wrap"> & {
  document: JsonDocument;
  wrap: boolean;
  setWrap: (wrap: boolean) => void;
};

function partOf(target: Element, row: HTMLElement): Part {
  const part = target.closest<HTMLElement>("[data-part]");
  if (!part || !row.contains(part)) return "value";
  return part.dataset.part as Part;
}

/**
 * A row's height, read off a row of its own that never shows, and again as it changes. Apart from
 * the view, which is dear to draw again as `useLayoutRead` has its component do.
 */
function RowProbe({ onHeight }: { onHeight: (height: number) => void }) {
  const probe = useRef<HTMLDivElement>(null);
  const measure = () => probe.current?.getBoundingClientRect().height ?? 0;
  useLayoutRead(() => {
    const height = measure();
    return height > 0 ? () => onHeight(height) : undefined;
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: onHeight is a state's setter
  useLayoutEffect(() => {
    if (probe.current === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const height = measure();
      if (height > 0) onHeight(height);
    });
    observer.observe(probe.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={probe}
      aria-hidden
      data-slot={slotOf("json-view-probe")}
      className={partClass("json-view-probe")}
    />
  );
}

/**
 * A function with one identity for the view's life that runs the last committed render's `fn`:
 * handed to every row, a new one each render would draw every row again.
 */
function useEvent<A extends unknown[]>(
  fn: (...args: A) => void,
): (...args: A) => void {
  const latest = useRef(fn);
  useLayoutEffect(() => {
    latest.current = fn;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}

/** What type-ahead matches a row by: a member's key or index, a bucket's first member's. */
function rowText(row: JsonRow): string | null {
  if (row.kind === "comment") return null;
  if (row.kind === "bucket") return row.keys ? row.keys[0] : String(row.from);
  return row.key;
}

/** A row's name in its menu's title and its ⋯'s label: a bucket's is its container and range. */
const rowName = (row: JsonRow | undefined, key: string) =>
  row?.kind === "bucket" ? `${row.container} ${row.label}` : key;

function JsonViewBody({
  document,
  summary,
  defaultExpandDepth = 3,
  selection: selectionProp,
  defaultSelection,
  onSelectionChange,
  wrap,
  setWrap,
  fill = false,
  maxHeight = 480,
  inspectRoot = true,
  name,
  toolbar,
  frame = true,
  labels: labelsProp,
  className,
}: BodyProps) {
  const labels = useMemo(
    () => ({ ...DEFAULT_LABELS, ...labelsProp }),
    [labelsProp],
  );
  const { value, facts } = document;
  const baseId = useId();

  // --- state ------------------------------------------------------------------

  // A mutable set behind a version counter: the walk reads it once per row, and copying it on
  // every toggle would cost a pass over every open path. Its first contents, the levels open on
  // first show, are worked out once: the body starts over on a new value.
  const [initialExpanded] = useState(() => {
    const none = new Set<string>();
    const { open } = expandLevels(value, {
      from: "$",
      depth: defaultExpandDepth,
      expanded: none,
      facts,
      baseRows: flatten(value, { expanded: none, facts }).rows.length,
    });
    return new Set(open);
  });
  const expanded = useRef(initialExpanded);
  const [expandedVersion, setExpandedVersion] = useState(0);
  // What changed in the set since the rows were last walked: nothing (undefined), one row
  // opening or closing, which walks again only that row's subtree, or more (null).
  const changed = useRef<Toggled | null | undefined>(undefined);
  const bumpExpanded = (toggled?: Toggled) => {
    changed.current =
      changed.current === undefined && toggled !== undefined ? toggled : null;
    setExpandedVersion((n) => n + 1);
  };
  const [expandLimited, setExpandLimited] = useState(false);
  const [warnDismissed, setWarnDismissed] = useState(false);

  const [selection, setSelectionRaw, selectionRef] = useControllable(
    selectionProp,
    defaultSelection ?? null,
    onSelectionChange,
    sameSelection,
  );
  // The row the keyboard and the ⋯ button follow: a node's path or a bucket's key, set with
  // the selection the view makes. `null` follows the selection's moving end; with no
  // selection it is where the keyboard rests, kept when the selection is cleared.
  const [cursor, setCursorState] = useState<Cursor>(() => ({
    selection: selectionProp ?? defaultSelection ?? null,
    focus: null,
  }));
  const focusRef = useRef<string | null>(null);
  const currentCursor = (): Cursor => ({
    selection: selectionRef.current,
    focus: focusRef.current,
  });
  const setCursor = (next: Cursor) => {
    const focus =
      next.focus !== null
        ? next.focus
        : next.selection
          ? null
          : focusRef.current;
    setCursorState({ selection: next.selection, focus });
    // Later calls in the same event see this one before the re-render.
    focusRef.current =
      focus ?? (next.selection ? focusOf(next.selection) : null);
    setSelectionRaw(next.selection);
  };
  const setSelection = (next: JsonSelection | null) =>
    setCursor({ selection: next, focus: null });

  // A selection that names nothing in the value is dropped.
  useEffect(() => {
    if (selection && !selectionExists(value, selection)) setSelectionRaw(null);
  }, [selection, value, setSelectionRaw]);

  // --- search -----------------------------------------------------------------

  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(
      () => setQuery(queryInput.trim()),
      SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [queryInput]);
  const search = useMemo(
    () => (query ? searchPaths(value, query, { facts }) : null),
    [value, query, facts],
  );
  const needle = query.toLowerCase();
  const clearSearch = () => {
    setQueryInput("");
    setQuery("");
  };

  // --- rows -------------------------------------------------------------------

  // The last walk, for a toggle to walk only the row it changed from.
  const walked = useRef<Walked | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: expandedVersion stands for the mutable set
  const result = useMemo(() => {
    const toggled = changed.current ?? null;
    changed.current = undefined;
    walked.current = rewalk(
      walked.current,
      toggled,
      value,
      {
        expanded: expanded.current,
        visible: search ? search.visible : null,
        shown: search ? search.shown : null,
        previewLimit: wrap ? WRAP_PREVIEW_LIMIT : PREVIEW_LIMIT,
        facts,
        summary,
        items: labels.items,
      },
      [value, search, wrap, facts, summary, labels.items],
    );
    return walked.current.result;
  }, [value, expandedVersion, search, wrap, facts, summary, labels.items]);
  const rows = result.rows;
  const index = useMemo(() => indexRows(rows), [rows]);
  const geometry = useMemo(
    () => selectionRows(rows, selection, index),
    [rows, selection, index],
  );
  // A selection the view did not make, a controlled one changed from outside, puts the keyboard
  // on the row its moving end shows on, or the collapsed bucket it is hidden in.
  const followed = (s: JsonSelection | null) =>
    s
      ? (focusRowOf(rows, index, s) ??
        bucketHolding(value, rows, index, focusOf(s)) ??
        focusOf(s))
      : null;
  const focusKey = sameSelection(cursor.selection, selection)
    ? (cursor.focus ?? followed(selection))
    : selection
      ? followed(selection)
      : (cursor.focus ?? followed(cursor.selection));
  focusRef.current = focusKey;
  const focusIndex = focusKey === null ? undefined : index.at.get(focusKey);
  const focusRow = focusIndex === undefined ? undefined : rows[focusIndex];

  // --- virtualization ---------------------------------------------------------

  const scroller = useRef<HTMLDivElement>(null);
  const [rowHeight, setRowHeight] = useState(22);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    getItemKey: (i) => rows[i]?.path ?? i,
    estimateSize: () => rowHeight,
    overscan: 8,
    // A length the view cannot resolve before layout starts it at a card's cut.
    initialRect: {
      width: 0,
      height: fill ? 0 : typeof maxHeight === "number" ? maxHeight : 416,
    },
    // The keyboard's row stays mounted when it scrolls out of view, so the tree's
    // aria-activedescendant always names a row a screen reader can find.
    rangeExtractor: (range) => {
      const indexes = defaultRangeExtractor(range);
      if (
        focusIndex === undefined ||
        focusIndex >= range.count ||
        indexes.includes(focusIndex)
      ) {
        return indexes;
      }
      return [...indexes, focusIndex].sort((a, b) => a - b);
    },
  });
  // Measurements taken in one mode, or at one row height, are wrong in the other.
  // biome-ignore lint/correctness/useExhaustiveDependencies: wrap and rowHeight are what invalidate them
  useLayoutEffect(() => {
    virtualizer.measure();
    if (!wrap) return;
    // A row the ResizeObserver already watches reports again only when its own size changes,
    // so a wrapped row already taller than a new touch row height would stay at the estimate,
    // over the rows below it. So the rows on screen are measured again, against the estimates
    // getVirtualItems() lays out first: against the layout from before measure(), a row that
    // kept its size would read as unchanged and keep the estimate all the same.
    virtualizer.getVirtualItems();
    for (const row of scroller.current?.querySelectorAll<HTMLElement>(
      "[data-row]",
    ) ?? []) {
      virtualizer.measureElement(row);
    }
  }, [wrap, rowHeight, virtualizer]);

  const scrollToPath = useCallback(
    (path: string | null) => {
      if (path === null) return;
      const at =
        index.at.get(path) ?? index.firstIn.get(path) ?? index.lastIn.get(path);
      if (at !== undefined) virtualizer.scrollToIndex(at, { align: "auto" });
    },
    [index, virtualizer],
  );

  // The row Go to anchor selected, scrolled to once its ancestors' rows are in.
  const reveal = useRef<string | null>(null);
  useEffect(() => {
    const path = reveal.current;
    if (path === null || !index.at.has(path)) return;
    reveal.current = null;
    scrollToPath(path);
  }, [index, scrollToPath]);

  // --- expansion --------------------------------------------------------------

  const goToAnchor = (path: string) => {
    for (const key of revealKeys(value, path)) expanded.current.add(key);
    if (search && !search.visible.has(path)) clearSearch();
    reveal.current = path;
    setCursor({ selection: { type: "value", path }, focus: path });
    bumpExpanded();
  };

  /** Opens a container's row with its first bucket, or a bucket's with its first inner one. */
  const open = (row: JsonNodeRow | JsonBucketRow) => {
    for (const key of keysToOpen(row)) expanded.current.add(key);
  };

  /** Closes a row and everything open inside it, and lifts a selection inside it out. */
  const collapse = (key: string) => {
    const set = expanded.current;
    const bucket = readBucketKey(key);
    const found = bucket ? resolvePath(value, bucket.container) : null;
    const holder =
      found?.found && found.value !== null && typeof found.value === "object"
        ? found.value
        : null;
    for (const p of set) {
      if (
        p === key ||
        (bucket
          ? holder !== null && isInBucket(holder, p, bucket)
          : isInside(p, key))
      ) {
        set.delete(p);
      }
    }
    setCursor(selectionAfterCollapse(value, currentCursor(), key));
  };

  const toggle = (row: JsonNodeRow | JsonBucketRow) => {
    if (row.kind !== "bucket" && !row.expandable) return;
    const set = expanded.current;
    const keys: string[] = [];
    let opened = false;
    if (!set.has(row.path)) {
      for (const key of keysToOpen(row)) if (!set.has(key)) keys.push(key);
      open(row);
      opened = true;
      // A bucket's selection ends on its last member, which now has a row of its own: the
      // keyboard stays on the bucket it opened.
      if (row.kind === "bucket" && focusRef.current === row.path) {
        setCursor({ selection: selectionRef.current, focus: row.path });
      }
    } else if (row.kind === "bucket") {
      collapse(row.path);
    } else {
      // A container keeps its members' own state for when it opens again, but not its
      // buckets': it opens on its first one.
      // Most open keys are members': the prefix spares them the bucket key's pattern.
      const buckets = `${row.path}#b`;
      for (const p of set) {
        if (
          p === row.path ||
          (p.startsWith(buckets) && readBucketKey(p)?.container === row.path)
        ) {
          set.delete(p);
          keys.push(p);
        }
      }
      setCursor(selectionAfterCollapse(value, currentCursor(), row.path));
    }
    // A bucket that closes forgets what was open in it, so only a container's rows are kept.
    bumpExpanded({
      path: row.path,
      opened,
      keys: row.kind === "bucket" ? null : keys,
    });
  };

  /** Rows on show without the search, which the levels Expand opens are counted on. */
  const rowsShown = () =>
    flatten(value, { expanded: expanded.current, facts }).rows.length;

  const expandFrom = (from: string) => {
    const { open: keys, limited } = expandLevels(value, {
      from,
      depth: Infinity,
      expanded: expanded.current,
      facts,
      baseRows: rowsShown(),
    });
    for (const key of keys) expanded.current.add(key);
    return limited;
  };

  const setSubtree = (key: string, openIt: boolean) => {
    if (openIt) {
      if (expandFrom(key)) {
        setExpandLimited(true);
        setWarnDismissed(false);
      }
    } else {
      collapse(key);
    }
    bumpExpanded();
  };

  const expandAll = () => {
    const limited = expandFrom("$");
    setExpandLimited(limited);
    if (limited) setWarnDismissed(false);
    bumpExpanded();
  };

  const collapseAll = () => {
    expanded.current = new Set();
    setCursor(selectionAfterCollapseAll(value, currentCursor()));
    bumpExpanded();
  };

  // --- copy -------------------------------------------------------------------

  const singlePath = (s: JsonSelection | null): string | null => {
    if (!s) return null;
    if (s.type !== "members") return s.path;
    return s.anchor === s.focus ? s.anchor : null;
  };

  /** What a copy of a selection says it copied. */
  const copiedLabel = (current: JsonSelection, compact: boolean) => {
    if (compact && current.type !== "key") return labels.copiedJson;
    if (current.type === "key") return labels.copiedKey;
    const count = memberCountOf(value, current);
    return count > 1 ? labels.copiedMembers(count) : labels.copiedValue;
  };

  const copySelection = async (compact: boolean) => {
    const current = selectionRef.current;
    if (!current) return;
    const text = selectionTextOf(value, current, { compact, facts });
    if (text === null) {
      toast.error(labels.cannotSerialise);
      return;
    }
    await copyToClipboard(text, copiedLabel(current, compact));
  };

  // Ctrl+C asks the browser for a copy event and writes the selection into it, which works on
  // any address, where navigator.clipboard is there only on a secure one. The browser's own
  // Copy command sends the same event.
  const keyCopy = useRef<{ compact: boolean } | null>(null);
  const lastCopy = useRef<{ at: number; compact: boolean } | null>(null);
  useEffect(() => {
    const doc = scroller.current?.ownerDocument;
    if (!doc) return;
    const onCopy = (event: ClipboardEvent) => {
      const tree = scroller.current;
      const active = doc.activeElement;
      if (!tree || !active || !tree.contains(active)) return;
      const current = selectionRef.current;
      if (!current || !event.clipboardData) return;
      const now = performance.now();
      const fromKey = keyCopy.current;
      keyCopy.current = null;
      const previous = lastCopy.current;
      const repeat =
        fromKey === null &&
        previous !== null &&
        now - previous.at <= COPY_REPEAT_MS;
      const compact = fromKey?.compact ?? (repeat ? previous.compact : false);
      lastCopy.current = { at: now, compact };
      const text = selectionTextOf(value, current, { compact, facts });
      if (text === null) {
        if (!repeat) toast.error(labels.cannotSerialise);
        return;
      }
      event.clipboardData.setData("text/plain", text);
      event.preventDefault();
      if (!repeat) toast.success(copiedLabel(current, compact));
    };
    doc.addEventListener("copy", onCopy);
    return () => doc.removeEventListener("copy", onCopy);
  });

  const copyByKey = (compact: boolean) => {
    const doc = scroller.current?.ownerDocument;
    keyCopy.current = { compact };
    // Whether the copy happened is whether the event came, not what execCommand returns:
    // WebKit says false with no text selected, and copies all the same.
    if (typeof doc?.execCommand === "function") doc.execCommand("copy");
    if (keyCopy.current === null) return;
    keyCopy.current = null;
    void copySelection(compact);
  };

  const copyAsJson = async () => {
    const current = selectionRef.current;
    const path = singlePath(current);
    if (!current || path === null) return;
    const found = resolvePath(value, path);
    if (!found.found) return;
    const text =
      current.type === "key"
        ? JSON.stringify(String(found.key))
        : jsonTextOf(found.value, {
            facts,
            own: facts?.(found.parent, found.key),
          });
    if (text === null) {
      toast.error(labels.cannotSerialise);
      return;
    }
    await copyToClipboard(text, labels.copiedJson);
  };

  // The text as written when there is one, as every block's Copy gives it.
  const documentText = () => {
    if (document.source !== undefined) return document.source;
    const pretty = prettyJsonOf(value, 2);
    if (pretty === null) toast.error(labels.cannotSerialise);
    return pretty;
  };

  // --- inspect ----------------------------------------------------------------

  const [inspect, setInspect] = useState<InspectTarget | null>(null);
  const factsAtPath = (path: string) => {
    const found = resolvePath(value, path);
    return found.found ? facts?.(found.parent, found.key) : undefined;
  };

  // A recursive alias holds itself: there is nothing to open it onto.
  const openInspect = (path: string | null) => {
    if (path === null || isRecursive(factsAtPath(path))) return;
    const found = resolvePath(value, path);
    if (found.found) setInspect({ value: found.value, path });
  };

  // --- menu -------------------------------------------------------------------

  // The row the menu is for: a node's path or a bucket's key.
  const [menuPath, setMenuPath] = useState<string | null>(null);
  // Where a right-click opened the menu; null while it is the row's ⋯ menu.
  const [menuPoint, setMenuPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  const closeMenu = () => {
    setMenuPath(null);
    setMenuPoint(null);
  };
  const onMenuCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    scroller.current?.focus({ preventScroll: true });
  };
  // On touch, Select members… makes each later tap extend a range from this anchor.
  const [touchAnchor, setTouchAnchor] = useState<string | null>(null);

  const covered = (rowIndex: number) =>
    geometry !== null &&
    rowIndex >= geometry.first &&
    rowIndex <= geometry.last;

  const rowOfKey = (key: string | null) => {
    const at = key === null ? undefined : index.at.get(key);
    return at === undefined ? undefined : rows[at];
  };

  const menuItems = (): ReactNode => {
    const current = selectionRef.current;
    if (!current) return null;
    const bucket = rowOfKey(menuPath);
    const onBucket = isBucketRow(bucket);
    const single = onBucket ? null : singlePath(current);
    const count = memberCountOf(value, current);
    const row = rowOfKey(single);
    const node = isNodeRow(row) ? row : undefined;
    const anchorPath = node?.anchorPath ?? null;
    const recursive = single !== null && isRecursive(factsAtPath(single));
    const source =
      document.source !== undefined
        ? selectionSource(document, current)
        : undefined;
    const header = onBucket
      ? rowName(bucket, bucket.path)
      : (single ?? focusOf(current));
    const subtree = onBucket ? bucket : node?.expandable ? node : undefined;
    return (
      <>
        <DropdownMenuLabel
          dir="auto"
          className={cls("orz-json-view-menu-label")}
        >
          {header}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void copySelection(false)}>
          <CopyIcon />
          {count > 1 ? labels.copyMembers(count) : labels.copy}
          <DropdownMenuShortcut>Ctrl+C</DropdownMenuShortcut>
        </DropdownMenuItem>
        {single !== null && (
          <DropdownMenuItem onSelect={() => void copyAsJson()}>
            <BracesIcon />
            {labels.copyAsJson}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => void copySelection(true)}>
          <BracesIcon />
          {labels.copyCompact}
          <DropdownMenuShortcut>Ctrl+Shift+C</DropdownMenuShortcut>
        </DropdownMenuItem>
        {source !== undefined && (
          <DropdownMenuItem
            onSelect={() => void copyToClipboard(source, labels.copiedSource)}
          >
            <CodeIcon />
            {labels.copySource}
          </DropdownMenuItem>
        )}
        {single !== null && (
          <DropdownMenuItem
            onSelect={() => void copyToClipboard(single, labels.copiedPath)}
          >
            <RouteIcon />
            {labels.copyPath}
          </DropdownMenuItem>
        )}
        {node && hasKey(node) && (
          <DropdownMenuItem
            onSelect={() =>
              void copyToClipboard(node.key as string, labels.copiedKey)
            }
          >
            <KeyRoundIcon />
            {labels.copyKey}
          </DropdownMenuItem>
        )}
        {(anchorPath !== null || (single !== null && !recursive)) && (
          <DropdownMenuSeparator />
        )}
        {anchorPath !== null && (
          <DropdownMenuItem onSelect={() => goToAnchor(anchorPath)}>
            <RouteIcon />
            {labels.goToAnchor}
          </DropdownMenuItem>
        )}
        {single !== null && !recursive && (
          <DropdownMenuItem onSelect={() => openInspect(single)}>
            <ScanSearchIcon />
            {labels.inspect}
            <DropdownMenuShortcut>Enter</DropdownMenuShortcut>
          </DropdownMenuItem>
        )}
        {subtree && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setSubtree(subtree.path, true)}>
              <ChevronsUpDownIcon />
              {labels.expandSubtree}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setSubtree(subtree.path, false)}>
              <ChevronsDownUpIcon />
              {labels.collapseSubtree}
            </DropdownMenuItem>
          </>
        )}
        {coarse && !onBucket && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                const from = focusOf(current);
                setTouchAnchor(from);
                setSelection({ type: "members", anchor: from, focus: from });
              }}
            >
              <ListChecksIcon />
              {labels.selectMembers}
            </DropdownMenuItem>
          </>
        )}
      </>
    );
  };

  // Whether the menu offers Select members…: only under a coarse pointer, where a drag scrolls.
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const forced = root.closest<HTMLElement>("[data-pointer]")?.dataset.pointer;
    if (forced) {
      setCoarse(forced === "coarse");
      return;
    }
    const query = window.matchMedia?.("(pointer: coarse)");
    if (!query) return;
    setCoarse(query.matches);
    const update = () => setCoarse(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const openMenuAt = (key: string) => {
    setMenuPoint(null);
    setMenuPath(key);
    scrollToPath(key);
  };

  // A row's ⋯ selects its row unless the selection covers it already.
  const onRowMenu: OnRowMenu = useEvent((key: string, openIt: boolean) => {
    if (!openIt) {
      closeMenu();
      return;
    }
    const at = index.at.get(key);
    const row = at === undefined ? undefined : rows[at];
    if (at === undefined || !isItemRow(row)) return;
    if (!covered(at)) {
      setCursor(
        row.kind === "bucket"
          ? { selection: bucketSelection(row), focus: key }
          : { selection: { type: "value", path: key }, focus: key },
      );
    }
    setMenuPoint(null);
    setMenuPath(key);
  });
  const onSelectionMenu: OnRowMenu = useEvent(
    (key: string, openIt: boolean) => {
      if (!openIt) {
        closeMenu();
        return;
      }
      setMenuPoint(null);
      setMenuPath(key);
    },
  );

  // --- pointer ----------------------------------------------------------------

  const press = (at: number, part: Part, shift: boolean) => {
    const row = rows[at];
    if (!row) return;
    const current = selectionRef.current;
    if (row.kind === "comment") {
      const member = row.member;
      setSelection(
        shift && current
          ? liftMembers(anchorOf(current), member)
          : { type: "members", anchor: member, focus: member },
      );
      return;
    }
    if (touchAnchor !== null) {
      setCursor(rangeTo(rows, touchAnchor, at));
      return;
    }
    if (shift && current) {
      setCursor(rangeTo(rows, anchorOf(current), at));
      return;
    }
    if (row.kind === "bucket") {
      setCursor({ selection: bucketSelection(row), focus: row.path });
    } else if (part === "key" && hasKey(row)) {
      setSelection({ type: "key", path: row.path });
    } else if (part === "gutter") {
      setSelection({ type: "members", anchor: row.path, focus: row.path });
    } else {
      setSelection({ type: "value", path: row.path });
    }
  };

  const drag = useRef<{
    pressed: DragPoint;
    /** A Shift press's range anchor, which the drag extends from. */
    anchor: string | null;
    last: DragPoint;
    pointerId: number;
    x: number;
    y: number;
    moved: boolean;
    frame?: number;
  } | null>(null);
  const lastPointer = useRef<string>("mouse");
  const suppressClick = useRef(false);

  const rowAt = (target: EventTarget | null) => {
    if (!isElement(target)) return null;
    if (target.closest(sel("orz-json-row-menu"))) return null;
    const el = target.closest<HTMLElement>("[data-row]");
    if (!el) return null;
    const at = Number(el.dataset.index);
    const row = rows[at];
    return row ? { el, row, at } : null;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    lastPointer.current = event.pointerType;
    suppressClick.current = false;
    if (event.button !== 0 || event.pointerType === "touch") return;
    const hit = rowAt(event.target);
    if (!hit) return;
    // The rows are select-none, so a press makes a token selection, never a text selection;
    // the press itself focuses the tree, the nearest focusable element, as a mouse focuses one.
    const part = partOf(event.target as Element, hit.el);
    const extending =
      (event.shiftKey || touchAnchor !== null) && selectionRef.current !== null;
    press(hit.at, part, event.shiftKey);
    const pressed = { index: hit.at, part };
    drag.current = {
      pressed,
      anchor:
        extending && selectionRef.current
          ? anchorOf(selectionRef.current)
          : null,
      last: pressed,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
  };

  const edgeScroll = () => {
    const session = drag.current;
    const el = scroller.current;
    if (!session || !el || session.frame !== undefined) return;
    const step = () => {
      const now = drag.current;
      if (!now) return;
      now.frame = undefined;
      const box = el.getBoundingClientRect();
      const speed = (distance: number) =>
        Math.ceil(((EDGE_PX - Math.max(0, distance)) / EDGE_PX) * EDGE_SPEED);
      const by =
        now.y < box.top + EDGE_PX
          ? -speed(now.y - box.top)
          : now.y > box.bottom - EDGE_PX
            ? speed(box.bottom - now.y)
            : 0;
      if (by === 0) return;
      el.scrollTop += by;
      extendTo(now.x, now.y);
      now.frame = requestAnimationFrame(step);
    };
    session.frame = requestAnimationFrame(step);
  };

  // The row and part under the pointer, held inside the rows' box: right of a row's content
  // is its value, as a press there takes it.
  const extendTo = (x: number, y: number) => {
    const session = drag.current;
    const el = scroller.current;
    if (!session || !el) return;
    const box = el.getBoundingClientRect();
    const right = box.left + Math.max(1, el.clientWidth || box.width) - 1;
    const clampedX = Math.min(right, Math.max(box.left + 1, x));
    const clampedY = Math.min(box.bottom - 1, Math.max(box.top + 1, y));
    const under = el.ownerDocument.elementFromPoint?.(clampedX, clampedY);
    const hit = rowAt(under ?? null);
    if (!hit) return;
    const over = { index: hit.at, part: partOf(under as Element, hit.el) };
    if (over.index === session.last.index && over.part === session.last.part) {
      return;
    }
    session.last = over;
    if (!session.moved) {
      // Captured only once the drag leaves where it was pressed: a capture from the press
      // would retarget its click to the tree, and a press on a value would no longer open it.
      scroller.current?.setPointerCapture?.(session.pointerId);
    }
    session.moved = true;
    setCursor(dragSelection(rows, session.pressed, over, session.anchor));
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const session = drag.current;
    if (!session || session.pointerId !== event.pointerId) return;
    session.x = event.clientX;
    session.y = event.clientY;
    extendTo(event.clientX, event.clientY);
    edgeScroll();
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const session = drag.current;
    if (!session || session.pointerId !== event.pointerId) return;
    if (session.frame !== undefined) cancelAnimationFrame(session.frame);
    if (session.moved) suppressClick.current = true;
    drag.current = null;
  };

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    const hit = rowAt(event.target);
    if (!hit) return;
    const part = partOf(event.target as Element, hit.el);
    // A tap selects on release, so a swipe that scrolls selects nothing.
    if (lastPointer.current === "touch") {
      scroller.current?.focus({ preventScroll: true });
      press(hit.at, part, false);
    }
    const row = hit.row;
    if (row.kind === "comment") return;
    if (row.kind !== "bucket" && !row.expandable) return;
    // The second click of a double click: the first already toggled the row.
    if (event.detail > 1) return;
    const onChevron = (event.target as Element).closest("[data-chevron]");
    if (onChevron && (event.ctrlKey || event.metaKey)) {
      setSubtree(row.path, !row.expanded);
      return;
    }
    // One click opens: a press on the value, or on the chevron, toggles the row.
    if (onChevron || (part === "value" && touchAnchor === null)) {
      toggle(row);
    }
  };

  const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    const hit = rowAt(event.target);
    if (!hit) return;
    event.preventDefault();
    if (!covered(hit.at)) {
      press(hit.at, partOf(event.target as Element, hit.el), false);
    }
    const key = hit.row.kind === "comment" ? hit.row.member : hit.row.path;
    if (!index.at.has(key)) return;
    // A right-click opens the menu where it landed, as the system's own does; ⋯ and the
    // keyboard open it at the row's ⋯.
    setMenuPoint({ x: event.clientX, y: event.clientY });
    setMenuPath(key);
  };

  // --- keyboard ---------------------------------------------------------------

  // The search may have folded into its icon, in its own header or a caller's bar.
  const searchHandle = useRef<ToolbarSearchHandle>(null);
  const typed = useRef({ text: "", at: Number.NEGATIVE_INFINITY });

  const moveTo = (next: Cursor) => {
    setCursor(next);
    scrollToPath(
      next.focus ?? (next.selection ? focusOf(next.selection) : null),
    );
  };

  /** Rows a page moves: the view's height in whole rows, less one kept in sight. */
  const pageRows = () =>
    Math.max(
      1,
      Math.floor((scroller.current?.clientHeight ?? 0) / rowHeight) - 1,
    );

  /** `*`: opens every closed container or bucket beside the keyboard's row, that level only. */
  const openSiblings = (at: number) => {
    const depth = (rows[at] as JsonRow).depth;
    let changed = false;
    const consider = (i: number) => {
      const row = rows[i];
      if (!isItemRow(row) || row.depth !== depth) return;
      if (row.kind !== "bucket" && !row.expandable) return;
      if (expanded.current.has(row.path)) return;
      open(row);
      changed = true;
    };
    for (let i = at; i >= 0 && (rows[i] as JsonRow).depth >= depth; i--) {
      consider(i);
    }
    for (
      let i = at + 1;
      i < rows.length && (rows[i] as JsonRow).depth >= depth;
      i++
    ) {
      consider(i);
    }
    if (changed) bumpExpanded();
  };

  /**
   * Type-ahead, as `Tree` does it: characters typed within half a second add up, and the next
   * row whose key starts with them takes the keyboard. One character, or one pressed again and
   * again, looks past the keyboard's row, so it steps through the rows it starts.
   */
  const typeAhead = (event: KeyboardEvent<HTMLDivElement>) => {
    const buffer = typed.current;
    const now = event.timeStamp;
    if (now - buffer.at > TYPEAHEAD_MS) buffer.text = "";
    if (buffer.text === "" && event.key === " ") return false;
    buffer.text += event.key.toLowerCase();
    buffer.at = now;
    const chars = [...buffer.text];
    const text = chars.every((c) => c === chars[0])
      ? (chars[0] as string)
      : buffer.text;
    const from = focusIndex ?? -1;
    const start = text.length === 1 ? from + 1 : Math.max(0, from);
    for (let i = 0; i < rows.length; i++) {
      const at = (start + i) % rows.length;
      const name = rowText(rows[at] as JsonRow);
      if (name?.toLowerCase().startsWith(text)) {
        moveTo(moveToRow(rows, currentCursor(), at));
        break;
      }
    }
    return true;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Keys pressed in the tree, or on a row a tap focused; not those of the ⋯ button.
    const target = event.target as Element;
    if (target !== event.currentTarget && !target.matches("[data-row]")) return;
    const mod = event.ctrlKey || event.metaKey;
    const current = selectionRef.current;
    const now = currentCursor();
    const key = event.key;
    const handled = () => event.preventDefault();

    if (mod && (key === "c" || key === "C")) {
      if (!current) return;
      handled();
      copyByKey(event.shiftKey);
      return;
    }
    if (mod && (key === "a" || key === "A")) {
      handled();
      setSelection(selectAll());
      return;
    }
    if (mod && (key === "f" || key === "F")) {
      handled();
      searchHandle.current?.focus();
      return;
    }
    if ((key === "F10" && event.shiftKey) || key === "ContextMenu") {
      if (focusKey === null || !isItemRow(focusRow)) return;
      handled();
      if (!current) {
        setCursor(
          isBucketRow(focusRow)
            ? { selection: bucketSelection(focusRow), focus: focusKey }
            : { selection: { type: "value", path: focusKey }, focus: focusKey },
        );
      }
      openMenuAt(focusKey);
      return;
    }
    if (isShortcut(event) && key !== "Escape") return;
    switch (key) {
      case "ArrowDown":
      case "ArrowUp": {
        handled();
        const delta = key === "ArrowDown" ? 1 : -1;
        moveTo(
          event.shiftKey
            ? extendVertical(rows, now, delta)
            : moveVertical(rows, now, delta),
        );
        return;
      }
      case "PageDown":
      case "PageUp": {
        handled();
        const delta = key === "PageDown" ? 1 : -1;
        moveTo(
          event.shiftKey
            ? extendPage(rows, now, delta, pageRows())
            : movePage(rows, now, delta, pageRows()),
        );
        return;
      }
      case "ArrowRight": {
        if (!current) return;
        handled();
        if (isBucketRow(focusRow) && !focusRow.expanded) {
          toggle(focusRow);
          return;
        }
        if (
          current.type !== "key" &&
          isNodeRow(focusRow) &&
          focusRow.expandable &&
          !focusRow.expanded
        ) {
          toggle(focusRow);
          return;
        }
        moveTo(moveRight(rows, now));
        return;
      }
      case "ArrowLeft": {
        if (!current) return;
        handled();
        if (isBucketRow(focusRow) && focusRow.expanded) {
          toggle(focusRow);
          return;
        }
        if (
          current.type !== "key" &&
          isNodeRow(focusRow) &&
          focusRow.expandable &&
          focusRow.expanded &&
          singlePath(current) === focusRow.path
        ) {
          toggle(focusRow);
          return;
        }
        moveTo(moveLeft(rows, now));
        return;
      }
      case "Home":
      case "End": {
        handled();
        const end = key === "Home" ? "first" : "last";
        moveTo(
          event.shiftKey
            ? extendToEnd(rows, now, end)
            : moveToEnd(rows, now, end),
        );
        return;
      }
      case "Enter":
        // A bucket is no node: there is nothing to inspect.
        if (focusKey === null || isBucketRow(focusRow)) return;
        handled();
        openInspect(focusKey);
        return;
      case "Escape":
        if (!current && touchAnchor === null) return;
        handled();
        setTouchAnchor(null);
        setSelection(null);
        return;
      case "*":
        if (focusIndex === undefined) return;
        handled();
        openSiblings(focusIndex);
        return;
    }
    if (key.length !== 1) return;
    if (typeAhead(event)) handled();
  };

  // --- drawing ----------------------------------------------------------------

  const limited = result.limited;
  const searchLimited = search?.limited ?? false;
  const warning = searchLimited
    ? labels.searchBudget
    : limited
      ? labels.rowBudget(ROW_BUDGET_TEXT)
      : expandLimited
        ? labels.expandBudget
        : null;

  const virtualItems = virtualizer.getVirtualItems();

  // The selection's right edge: the furthest its rows' content reaches, among the rows drawn.
  // A wider row scrolled into view widens it. Under wrap each row's content already runs to the
  // ⋯'s room, and there what is measured grows with the width set from it: at a fractional
  // scale each rounding up widened it again, without end.
  const rowsBox = useRef<HTMLDivElement>(null);
  const [selectionRight, setSelectionRight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const box = rowsBox.current;
    let right: number | null = null;
    if (box && !wrap && geometry !== null && geometry.kind !== "key") {
      const left = box.getBoundingClientRect().left;
      for (const el of box.querySelectorAll<HTMLElement>("[data-row]")) {
        const at = Number(el.dataset.index);
        if (at < geometry.first || at > geometry.last) continue;
        for (const end of el.querySelectorAll("[data-end]")) {
          right = Math.max(
            right ?? 0,
            end.getBoundingClientRect().right - left,
          );
        }
      }
    }
    const next = right === null ? null : Math.ceil(right);
    if (next !== selectionRight) setSelectionRight(next);
  });
  const left = geometry === null ? undefined : indentOf(geometry.depth);
  const right =
    selectionRight === null
      ? undefined
      : `calc(${selectionRight}px + 0.25rem * 1.5)`;
  const ownValue =
    geometry?.kind === "value" && geometry.ownRow ? geometry.first : -1;
  const keyRow = geometry?.kind === "key" ? geometry.first : -1;
  // The rows the selection's frame spans, which its ⋯ stands in; a key keeps its row's ⋯.
  const selectionBox = (() => {
    if (geometry === null || geometry.kind === "key") return null;
    const first = virtualizer.measurementsCache[geometry.first];
    const last = virtualizer.measurementsCache[geometry.last];
    if (!first || !last) return null;
    const key = (selection && singlePath(selection)) ?? focusKey;
    if (key === null) return null;
    return { top: first.start, height: last.end - first.start, key };
  })();

  // The ⋯ the menu opens at, ⋯'s and the keyboard's alike, and only one: the row's own while
  // the row is drawn with it, as a bucket beside its selected members is, otherwise the
  // selection's, which stands in for the ⋯ of the rows it covers.
  const menuKey = menuPoint === null ? menuPath : null;
  const menuRow = menuKey === null ? undefined : index.at.get(menuKey);
  const menuAtRow =
    menuRow !== undefined &&
    !(geometry !== null && geometry.kind !== "key" && covered(menuRow)) &&
    virtualItems.some((item) => item.index === menuRow);
  const menuAtSelection =
    menuKey !== null && !menuAtRow && selectionBox !== null;
  const menuOpen = menuAtRow || menuAtSelection;
  const given = useGivenDirection(undefined);
  const standing = useStandingDirection(menuOpen, () => scroller.current);
  const menuDirection = given ?? standing;
  const menuFor = menuAtSelection ? selectionBox.key : menuKey;

  const matches = labels.matches(search?.matched.size ?? 0);
  // What the bar does, each the same function from render to render.
  const barActions = {
    collapseAll,
    expandAll,
    toggleWrap: () => setWrap(!wrap),
    inspectDocument: () => openInspect("$"),
    documentText,
  };
  const latestBar = useRef(barActions);
  latestBar.current = barActions;
  const [bar] = useState<typeof barActions>(() => ({
    collapseAll: () => latestBar.current.collapseAll(),
    expandAll: () => latestBar.current.expandAll(),
    toggleWrap: () => latestBar.current.toggleWrap(),
    inspectDocument: () => latestBar.current.inspectDocument(),
    documentText: () => latestBar.current.documentText(),
  }));
  // The bar above the rows, apart from them: a scroll draws the view again at every frame, and a
  // Toolbar drawn again measures itself, which took a third of the frame.
  const header = useMemo(() => {
    // Inspect is a lens, not ⤢: that means the viewer, and beside the viewer's
    // own Maximize the two would read as one button.
    const parts = (
      <>
        <ToolbarSearch
          ref={searchHandle}
          value={queryInput}
          onValueChange={setQueryInput}
          label={labels.search}
          placeholder={labels.searchPlaceholder}
        />
        {query && (
          <ToolbarItem
            overflow={<DropdownMenuLabel>{matches}</DropdownMenuLabel>}
          >
            <span
              role="status"
              data-slot={slotOf("json-view-matches")}
              className={partClass("json-view-matches")}
            >
              {matches}
            </span>
          </ToolbarItem>
        )}
        <ToolbarButton
          aria-label={labels.collapseAll}
          onClick={bar.collapseAll}
        >
          <ChevronsDownUpIcon />
        </ToolbarButton>
        <ToolbarButton aria-label={labels.expandAll} onClick={bar.expandAll}>
          <ChevronsUpDownIcon />
        </ToolbarButton>
        <ToolbarButton
          aria-label={labels.wrap}
          aria-pressed={wrap}
          onClick={bar.toggleWrap}
        >
          <WrapTextIcon />
        </ToolbarButton>
        {inspectRoot && (
          <ToolbarButton
            aria-label={labels.inspectDocument}
            onClick={bar.inspectDocument}
          >
            <ScanSearchIcon />
          </ToolbarButton>
        )}
      </>
    );
    const copy = (
      <ContentCopy
        text={bar.documentText}
        label={labels.copyDocument}
        copiedLabel={labels.copied}
      />
    );

    return toolbar !== undefined ? (
      toolbar(parts, copy)
    ) : (
      <ContentHeader
        icon={<FileBracesIcon />}
        name={name}
        lang={name === undefined ? (document.format ?? "json") : undefined}
      >
        {parts}
        {copy}
      </ContentHeader>
    );
  }, [
    bar,
    toolbar,
    name,
    document.format,
    labels,
    queryInput,
    query,
    matches,
    wrap,
    inspectRoot,
  ]);

  const content = (
    <>
      {header}

      {warning && !warnDismissed && (
        <WarningStrip
          dismiss={labels.dismiss}
          onDismiss={() => setWarnDismissed(true)}
        >
          {warning}
        </WarningStrip>
      )}

      <RowProbe onHeight={setRowHeight} />
      <div
        ref={scroller}
        role="tree"
        // Source text, read from the left on any page: from the right its brackets and colons
        // would stand on the wrong side of what they belong to.
        dir="ltr"
        tabIndex={0}
        aria-label={labels.toolbar}
        aria-multiselectable
        aria-activedescendant={
          focusIndex !== undefined ? `${baseId}-${focusIndex}` : undefined
        }
        data-slot={slotOf("json-view-tree")}
        data-wrap={wrap || undefined}
        className={partClass("json-view-tree")}
        style={fill ? undefined : { maxHeight }}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={onClick}
        onContextMenu={onContextMenu}
      >
        <RowMenu
          id={`${baseId}-menu`}
          open={menuOpen}
          dir={menuDirection}
          label={
            menuFor === null
              ? ""
              : labels.rowActions(rowName(rowOfKey(menuFor), menuFor))
          }
          items={menuItems}
          onClose={closeMenu}
          onCloseAutoFocus={onMenuCloseAutoFocus}
        >
          <div
            ref={rowsBox}
            data-slot={slotOf("json-view-rows")}
            className={partClass("json-view-rows")}
            style={{ height: virtualizer.getTotalSize() }}
          >
            {virtualItems.map((item) => {
              const row = rows[item.index];
              if (!row) return null;
              const at = item.index;
              const inSelection =
                geometry !== null &&
                geometry.kind !== "key" &&
                at >= geometry.first &&
                at <= geometry.last;
              const inBlock = inSelection && at !== ownValue;
              const joinsNext = inSelection && at < geometry.last;
              const focused = at === focusIndex;
              return (
                <JsonRowView
                  key={item.key}
                  row={row}
                  id={`${baseId}-${at}`}
                  index={at}
                  start={item.start}
                  wrap={wrap}
                  needle={needle}
                  labels={labels}
                  inBlock={inBlock}
                  valueSelected={at === ownValue}
                  joinsNext={joinsNext}
                  selectionLeft={inBlock ? left : undefined}
                  selectionRight={inSelection ? right : undefined}
                  keySelected={at === keyRow}
                  focused={focused}
                  showMenu={focused || at === keyRow}
                  menuOpen={menuAtRow && at === menuRow}
                  onMenu={onRowMenu}
                  measureRef={wrap ? virtualizer.measureElement : undefined}
                />
              );
            })}
            {selectionBox && (
              <SelectionMenu
                top={selectionBox.top}
                height={selectionBox.height}
                right={right}
                wrap={wrap}
                label={labels.rowActions(
                  rowName(rowOfKey(selectionBox.key), selectionBox.key),
                )}
                menuKey={selectionBox.key}
                open={menuAtSelection}
                onMenu={onSelectionMenu}
              />
            )}
          </div>
        </RowMenu>
      </div>

      {menuPath !== null && menuPoint !== null && (
        <PointMenu
          point={menuPoint}
          label={labels.rowActions(rowName(rowOfKey(menuPath), menuPath))}
          items={menuItems}
          onClose={closeMenu}
          onCloseAutoFocus={onMenuCloseAutoFocus}
        />
      )}

      <InspectDialog
        target={inspect}
        labels={labels}
        onClose={() => {
          setInspect(null);
          scrollToPath(focusKey);
        }}
        renderTree={(inner) => (
          <JsonView
            value={inner}
            fill
            inspectRoot={false}
            summary={summary}
            defaultExpandDepth={defaultExpandDepth}
            labels={labelsProp}
            wrap={wrap}
            onWrapChange={setWrap}
          />
        )}
      />
    </>
  );

  const root = {
    "data-slot": slotOf("json-view"),
    "data-fill": fill || undefined,
    className: clsx(partClass("json-view"), className),
  };
  // It keeps its own height rather than joining a document's cut: it is a
  // tool the reader browses, not text read through.
  return frame ? (
    <ContentFrame {...root}>{content}</ContentFrame>
  ) : (
    <div {...root} data-frame="none">
      {content}
    </div>
  );
}
