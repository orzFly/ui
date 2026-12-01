// Ported from vanilla-jsoneditor (ISC); see NOTICE. Its tree mode's selection
// (createMultiSelection, the arrow-key moves and selectionToPartialJson) is
// rewritten here over JsonView's flattened rows and string paths.

import { ROOT_KEY } from "./parse.ts";
import {
  ancestorsOf,
  bucketsOf,
  chainAt,
  childPath,
  isInBucket,
  isInside,
  type JsonBucketRow,
  type JsonNodeRow,
  type JsonRow,
  jsonTextOf,
  keysOf,
  memberPositionOf,
  parentPathOf,
  pathSegments,
  positionOf,
  readBucketKey,
  resolvePath,
} from "./tree.ts";
import { onlyTrivia } from "./trivia.ts";
import type { JsonDocument, JsonSelection, NodeFacts } from "./types.ts";

export { isInside };

/** The end a range started from; a key or value selection's own path. */
export function anchorOf(selection: JsonSelection): string {
  return selection.type === "members" ? selection.anchor : selection.path;
}

/** The end a range is moving; a key or value selection's own path. */
export function focusOf(selection: JsonSelection): string {
  return selection.type === "members" ? selection.focus : selection.path;
}

export function sameSelection(
  a: JsonSelection | null,
  b: JsonSelection | null,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === "members" && b.type === "members") {
    return a.anchor === b.anchor && a.focus === b.focus;
  }
  return anchorOf(a) === anchorOf(b);
}

/**
 * A selection and the row the keyboard stands on, its focus: a node's path or a bucket's key. A
 * bucket's row selects its members, so the selection alone cannot say whether the keyboard is on
 * the bucket or on its last member.
 */
export interface Cursor {
  selection: JsonSelection | null;
  focus: string | null;
}

const members = (anchor: string, focus = anchor): JsonSelection => ({
  type: "members",
  anchor,
  focus,
});

const chainOf = (path: string) => [...ancestorsOf(path), path];

/**
 * A range from `anchor` to `focus`, both raised to the children of their deepest common
 * ancestor, so it always holds siblings. An end that is the other's ancestor (or the same node)
 * makes the range that node alone.
 */
export function liftMembers(anchor: string, focus: string): JsonSelection {
  const a = chainOf(anchor);
  const f = chainOf(focus);
  let shared = 0;
  while (shared < a.length && shared < f.length && a[shared] === f[shared]) {
    shared++;
  }
  if (a.length > shared && f.length > shared) {
    return members(a[shared] as string, f[shared] as string);
  }
  return members(a[shared - 1] ?? "$");
}

/** A row that has a key of its own: an object's member, not an array item or the root. */
export const hasKey = (row: JsonNodeRow) =>
  row.key !== null && row.index === null;

export const isNodeRow = (row: JsonRow | undefined): row is JsonNodeRow =>
  row !== undefined && row.kind !== "comment" && row.kind !== "bucket";

export const isBucketRow = (row: JsonRow | undefined): row is JsonBucketRow =>
  row?.kind === "bucket";

/** A row the keyboard can stand on: a node's or a bucket's, never a comment's. */
export const isItemRow = (
  row: JsonRow | undefined,
): row is JsonNodeRow | JsonBucketRow =>
  row !== undefined && row.kind !== "comment";

export interface RowIndex {
  /** Each node or bucket row's index, by its path or key. */
  at: Map<string, number>;
  /** A collapsed bucket row's index, by its first member's path. */
  firstIn: Map<string, number>;
  /** A collapsed bucket row's index, by its last member's path. */
  lastIn: Map<string, number>;
}

export function indexRows(rows: readonly JsonRow[]): RowIndex {
  const at = new Map<string, number>();
  const firstIn = new Map<string, number>();
  const lastIn = new Map<string, number>();
  rows.forEach((row, i) => {
    if (row.kind === "comment") return;
    at.set(row.path, i);
    if (row.kind === "bucket" && !row.expanded) {
      firstIn.set(row.first, i);
      lastIn.set(row.last, i);
    }
  });
  return { at, firstIn, lastIn };
}

/** The row a path shows on: its own, or the collapsed bucket it opens or closes. */
function rowOfPath(index: RowIndex, path: string): number | undefined {
  return (
    index.at.get(path) ?? index.firstIn.get(path) ?? index.lastIn.get(path)
  );
}

/**
 * The collapsed bucket row a path is hidden in, however deep in it: the innermost container on
 * its way whose bucket holding it has a row.
 */
export function bucketHolding(
  value: unknown,
  rows: readonly JsonRow[],
  index: RowIndex,
  path: string,
): string | null {
  const chain = ancestorsOf(path);
  for (let i = chain.length - 1; i >= 0; i--) {
    const container = chain[i] as string;
    const found = resolvePath(value, container);
    if (!found.found || found.value === null || typeof found.value !== "object")
      continue;
    const holder = found.value;
    const size = Array.isArray(holder) ? holder.length : keysOf(holder).length;
    if (bucketsOf(0, size - 1).length === 0) continue;
    const position = memberPositionOf(holder, container, path);
    if (position < 0) continue;
    for (const key of chainAt(container, size, position)) {
      const at = index.at.get(key);
      const row = at === undefined ? undefined : rows[at];
      if (isBucketRow(row) && !row.expanded) return key;
    }
  }
  return null;
}

/** The key of the row a selection's moving end shows on. */
export function focusRowOf(
  rows: readonly JsonRow[],
  index: RowIndex,
  selection: JsonSelection,
): string | null {
  const at = rowOfPath(index, focusOf(selection));
  return at === undefined ? null : (rows[at] as JsonRow).path;
}

/** The last row of the subtree at `index`: its last visible descendant or dangling comment. */
export function subtreeEnd(rows: readonly JsonRow[], index: number): number {
  const row = rows[index];
  if (!isItemRow(row) || !row.expanded) return index;
  let end = index;
  while (
    end + 1 < rows.length &&
    (rows[end + 1] as JsonRow).depth > row.depth
  ) {
    end++;
  }
  return end;
}

/** The row an item row sits under, a node's or a bucket's; `undefined` at the top level. */
export function parentRowOf(
  rows: readonly JsonRow[],
  index: number,
): number | undefined {
  const depth = (rows[index] as JsonRow).depth;
  for (let i = index - 1; i >= 0; i--) {
    const row = rows[i];
    if (isItemRow(row) && row.depth < depth) return i;
  }
  return undefined;
}

type Column = "key" | "value" | "members";

function columnOf(selection: JsonSelection | null): Column {
  return selection ? selection.type : "value";
}

/** A bucket's members, as its row selects them. */
export const bucketSelection = (row: JsonBucketRow): JsonSelection =>
  members(row.first, row.last);

/**
 * The keyboard standing on a row, in a column: a key stays a key where the row has one and
 * becomes the value where it does not; a bucket selects its members.
 */
function landOn(row: JsonNodeRow | JsonBucketRow, column: Column): Cursor {
  if (row.kind === "bucket") {
    return { selection: bucketSelection(row), focus: row.path };
  }
  const selection: JsonSelection =
    column === "members"
      ? members(row.path)
      : column === "key" && hasKey(row)
        ? { type: "key", path: row.path }
        : { type: "value", path: row.path };
  return { selection, focus: row.path };
}

function stepItem(
  rows: readonly JsonRow[],
  from: number,
  delta: 1 | -1,
): JsonNodeRow | JsonBucketRow | undefined {
  for (let i = from + delta; i >= 0 && i < rows.length; i += delta) {
    const row = rows[i];
    if (isItemRow(row)) return row;
  }
  return undefined;
}

const firstItem = (rows: readonly JsonRow[]) => stepItem(rows, -1, 1);
const lastItem = (rows: readonly JsonRow[]) => stepItem(rows, rows.length, -1);

/**
 * The first and last rows a members range's ends sit on: an end on a row of its own, or the
 * earlier end first in a collapsed bucket and the later end last in one. `null` when an end lies
 * inside a collapsed bucket or container.
 */
function rangeRows(
  index: RowIndex,
  selection: Extract<JsonSelection, { type: "members" }>,
): [number, number] | null {
  const span = (early: string, late: string): [number, number] | null => {
    const start = index.at.get(early) ?? index.firstIn.get(early);
    const end = index.at.get(late) ?? index.lastIn.get(late);
    return start !== undefined && end !== undefined && start <= end
      ? [start, end]
      : null;
  };
  return (
    span(selection.anchor, selection.focus) ??
    span(selection.focus, selection.anchor)
  );
}

/** The row the keyboard stands on, if it is shown. */
function focusIndex(index: RowIndex, cursor: Cursor): number | undefined {
  if (cursor.focus !== null) {
    const at = index.at.get(cursor.focus);
    if (at !== undefined) return at;
  }
  return cursor.selection
    ? rowOfPath(index, focusOf(cursor.selection))
    : undefined;
}

/**
 * ↑ and ↓: the previous or next node or bucket row, skipping comment rows, in the same column. A
 * key stays a key where the row has one and becomes the value where it does not; a range becomes
 * the one member it lands on. ↓ steps over an open range's subtree, as it moves past the range;
 * from a bucket's row it goes into the bucket, as from a container's value.
 */
export function moveVertical(
  rows: readonly JsonRow[],
  cursor: Cursor,
  delta: 1 | -1,
): Cursor {
  const index = indexRows(rows);
  const { selection } = cursor;
  let from: number | undefined;
  const focusAt =
    cursor.focus === null ? undefined : index.at.get(cursor.focus);
  if (isBucketRow(rows[focusAt ?? -1])) {
    from = focusAt;
  } else if (selection?.type === "members") {
    const range = rangeRows(index, selection);
    if (range) from = delta > 0 ? subtreeEnd(rows, range[1]) : range[0];
  } else if (selection) {
    from = index.at.get(selection.path);
  } else {
    from = focusAt;
  }
  // The hidden root has no row of its own: its rows start below it.
  if (from === undefined) from = delta > 0 ? -1 : rows.length;
  const next = stepItem(rows, from, delta);
  if (next) return landOn(next, columnOf(selection));
  const here = rows[from];
  return !selection && isItemRow(here) ? landOn(here, "value") : cursor;
}

/**
 * A range from `anchor` to a row: to the node on it, or, on a bucket's row, to its last member
 * when it lies after the anchor and its first when before, so the whole bucket is in it; lifted to
 * siblings. `after` says which, where the anchor shows on no row.
 */
function extendOnto(
  rows: readonly JsonRow[],
  index: RowIndex,
  anchor: string,
  target: JsonNodeRow | JsonBucketRow,
  after: boolean,
): Cursor {
  let end = target.path;
  if (target.kind === "bucket") {
    const targetAt = index.at.get(target.path) as number;
    const anchorAt = rowOfPath(index, anchor);
    if (anchorAt === targetAt) {
      end = anchor === target.first ? target.last : target.first;
    } else {
      const later = anchorAt === undefined ? after : targetAt > anchorAt;
      end = later ? target.last : target.first;
    }
  }
  const selection = liftMembers(anchor, end);
  return {
    selection,
    focus: focusRowOf(rows, index, selection) ?? target.path,
  };
}

/** Shift+↑ and Shift+↓: moves a range's focus by a row, re-lifted to siblings of the anchor. */
export function extendVertical(
  rows: readonly JsonRow[],
  cursor: Cursor,
  delta: 1 | -1,
): Cursor {
  const { selection } = cursor;
  if (!selection) return moveVertical(rows, cursor, delta);
  const index = indexRows(rows);
  const at = focusIndex(index, cursor);
  if (at === undefined) return cursor;
  // Down from an open container moves past its subtree, not into it.
  const next = stepItem(rows, delta > 0 ? subtreeEnd(rows, at) : at, delta);
  if (!next) return cursor;
  return extendOnto(rows, index, anchorOf(selection), next, delta > 0);
}

/**
 * →: from a key to its value; from an open container's value, or an open bucket's row, to its
 * first child, at its key where it has one. Expanding a collapsed container or bucket is the
 * view's, before this.
 */
export function moveRight(rows: readonly JsonRow[], cursor: Cursor): Cursor {
  const { selection } = cursor;
  if (!selection) return cursor;
  const index = indexRows(rows);
  const focusAt =
    cursor.focus === null ? undefined : index.at.get(cursor.focus);
  const focusRow = focusAt === undefined ? undefined : rows[focusAt];
  if (isBucketRow(focusRow)) {
    const child = stepItem(rows, focusAt as number, 1);
    if (!focusRow.expanded || !child || child.depth <= focusRow.depth) {
      return cursor;
    }
    return landOn(child, "key");
  }
  if (selection.type === "key") {
    return {
      selection: { type: "value", path: selection.path },
      focus: selection.path,
    };
  }
  if (selection.type === "members") {
    return {
      selection: { type: "value", path: selection.focus },
      focus: selection.focus,
    };
  }
  const at = index.at.get(selection.path);
  const row = at === undefined ? undefined : rows[at];
  const open =
    selection.path === "$" ? rows.length > 0 : isNodeRow(row) && row.expanded;
  if (!open) return cursor;
  const child = stepItem(rows, at ?? -1, 1);
  if (!child || (at !== undefined && child.depth <= (row as JsonRow).depth)) {
    return cursor;
  }
  return landOn(child, "key");
}

/** The keyboard on the row a row sits under: a bucket, or its container as a member. */
function toParentRow(
  rows: readonly JsonRow[],
  at: number,
  cursor: Cursor,
): Cursor {
  const parentAt = parentRowOf(rows, at);
  const parent = parentAt === undefined ? undefined : rows[parentAt];
  if (isBucketRow(parent)) return landOn(parent, "members");
  if (isNodeRow(parent)) {
    return { selection: members(parent.path), focus: parent.path };
  }
  // The top level's parent is the hidden root, which has no row.
  return rows.length > 0 ? { selection: members("$"), focus: "$" } : cursor;
}

/**
 * ←: from a value that has a key to the key; otherwise to the row it sits under, as a member, or
 * the bucket it is in. From a collapsed bucket's row, to the row it sits under. Collapsing an open
 * container or bucket is the view's, before this.
 */
export function moveLeft(rows: readonly JsonRow[], cursor: Cursor): Cursor {
  const { selection } = cursor;
  if (!selection) return cursor;
  const index = indexRows(rows);
  const focusAt =
    cursor.focus === null ? undefined : index.at.get(cursor.focus);
  if (isBucketRow(rows[focusAt ?? -1])) {
    return toParentRow(rows, focusAt as number, cursor);
  }
  const path = focusOf(selection);
  const at = index.at.get(path);
  const row = at === undefined ? undefined : rows[at];
  if (selection.type === "value" && isNodeRow(row) && hasKey(row)) {
    return { selection: { type: "key", path }, focus: path };
  }
  if (at !== undefined) return toParentRow(rows, at, cursor);
  const parent = parentPathOf(path);
  if (!parent) return cursor;
  return { selection: members(parent), focus: parent };
}

/** Home and End: the first or last node or bucket row, in the same column. */
export function moveToEnd(
  rows: readonly JsonRow[],
  cursor: Cursor,
  end: "first" | "last",
): Cursor {
  const row = end === "first" ? firstItem(rows) : lastItem(rows);
  return row ? landOn(row, columnOf(cursor.selection)) : cursor;
}

/** The item row nearest `target`, going on in the direction of travel first, off a comment row. */
function itemNear(
  rows: readonly JsonRow[],
  target: number,
  delta: 1 | -1,
): number | undefined {
  if (isItemRow(rows[target])) return target;
  for (const step of [delta, -delta]) {
    for (let i = target + step; i >= 0 && i < rows.length; i += step) {
      if (isItemRow(rows[i])) return i;
    }
  }
  return undefined;
}

/** The row a page away from the keyboard's, held at the first and last row. */
function pageTarget(
  rows: readonly JsonRow[],
  index: RowIndex,
  cursor: Cursor,
  delta: 1 | -1,
  page: number,
): number | undefined {
  if (rows.length === 0) return undefined;
  const from = focusIndex(index, cursor) ?? (delta > 0 ? -1 : rows.length);
  const target = Math.min(rows.length - 1, Math.max(0, from + delta * page));
  return itemNear(rows, target, delta);
}

/** PageUp and PageDown: a page of rows up or down, in the same column. */
export function movePage(
  rows: readonly JsonRow[],
  cursor: Cursor,
  delta: 1 | -1,
  page: number,
): Cursor {
  const index = indexRows(rows);
  const at = pageTarget(rows, index, cursor, delta, page);
  const row = at === undefined ? undefined : rows[at];
  return isItemRow(row) ? landOn(row, columnOf(cursor.selection)) : cursor;
}

/** Shift+PageUp and Shift+PageDown: moves a range's focus by a page. */
export function extendPage(
  rows: readonly JsonRow[],
  cursor: Cursor,
  delta: 1 | -1,
  page: number,
): Cursor {
  const { selection } = cursor;
  if (!selection) return movePage(rows, cursor, delta, page);
  const index = indexRows(rows);
  const at = pageTarget(rows, index, cursor, delta, page);
  const row = at === undefined ? undefined : rows[at];
  if (!isItemRow(row)) return cursor;
  return extendOnto(rows, index, anchorOf(selection), row, delta > 0);
}

/** Shift+Home and Shift+End: moves a range's focus to the first or last row. */
export function extendToEnd(
  rows: readonly JsonRow[],
  cursor: Cursor,
  end: "first" | "last",
): Cursor {
  const { selection } = cursor;
  if (!selection) return moveToEnd(rows, cursor, end);
  const row = end === "first" ? firstItem(rows) : lastItem(rows);
  if (!row) return cursor;
  return extendOnto(
    rows,
    indexRows(rows),
    anchorOf(selection),
    row,
    end === "last",
  );
}

/** Shift+click, or a tap after Select members…: a range from `anchor` to the row at `target`. */
export function rangeTo(
  rows: readonly JsonRow[],
  anchor: string,
  target: number,
): Cursor {
  const row = rows[target];
  const index = indexRows(rows);
  if (!isItemRow(row)) {
    const member = row?.kind === "comment" ? row.member : anchor;
    const selection = liftMembers(anchor, member);
    return { selection, focus: focusRowOf(rows, index, selection) };
  }
  return extendOnto(rows, index, anchor, row, true);
}

/** The keyboard on the row at `target`, in the same column, as type-ahead moves it. */
export function moveToRow(
  rows: readonly JsonRow[],
  cursor: Cursor,
  target: number,
): Cursor {
  const row = rows[target];
  return isItemRow(row) ? landOn(row, columnOf(cursor.selection)) : cursor;
}

/** Where on a row a press or the pointer is. */
export type Part = "key" | "value" | "gutter";

export interface DragPoint {
  /** The row's index. */
  index: number;
  part: Part;
}

/**
 * The selection a drag makes, from the row and part it was pressed on to the row and part the
 * pointer is over. On the pressed row it is what the press chose while the pointer stays on that
 * part, and the member once it moves to another, as a text selection grows past a word; across
 * rows, a range lifted to siblings. A bucket's row has no parts: on its own row it is the
 * bucket, and a drag from it starts at its first member going down and its last going up, so the
 * bucket stays in the range. A comment row stands for its member's indent. A Shift press passes
 * the range's `anchor`, which the drag then extends from, on its own row too.
 */
export function dragSelection(
  rows: readonly JsonRow[],
  pressed: DragPoint,
  over: DragPoint,
  anchor?: string | null,
): Cursor {
  const index = indexRows(rows);
  const read = (point: DragPoint) => {
    const row = rows[point.index] as JsonRow;
    if (row.kind === "comment") {
      const at = index.at.get(row.member);
      return {
        row: at === undefined ? undefined : (rows[at] as JsonRow),
        path: row.member,
        part: "gutter" as Part,
      };
    }
    return { row, path: row.path, part: point.part };
  };
  const from = read(pressed);
  const to = read(over);
  if (anchor == null && from.path === to.path) {
    const row = from.row;
    if (isBucketRow(row)) return landOn(row, "members");
    if (!isNodeRow(row) || from.part !== to.part) {
      return { selection: members(from.path), focus: from.path };
    }
    return landOn(
      row,
      from.part === "gutter"
        ? "members"
        : from.part === "key"
          ? "key"
          : "value",
    );
  }
  const down = over.index > pressed.index;
  const start =
    anchor ??
    (isBucketRow(from.row)
      ? down
        ? from.row.first
        : from.row.last
      : from.path);
  const target = to.row;
  if (!isItemRow(target)) {
    const selection = liftMembers(start, to.path);
    return { selection, focus: focusRowOf(rows, index, selection) };
  }
  return extendOnto(rows, index, start, target, down);
}

/** Ctrl+A: the root value. */
export const selectAll = (): JsonSelection => ({ type: "value", path: "$" });

export interface SelectionGeometry {
  kind: Column;
  /** The first row the block covers; for a range, its first member's first leading comment. */
  first: number;
  /** The last row the block covers: the last member's last visible descendant. */
  last: number;
  /** The depth the block starts at on every row but a value's own. */
  depth: number;
  /** Whether `first` is the value's own row, where the block starts at the value, not the indent. */
  ownRow: boolean;
}

/**
 * Where a selection is drawn, in rows; `null` when it is not on any row shown. A range whose
 * ends are the first and last members of collapsed buckets is drawn on those buckets' rows.
 */
export function selectionRows(
  rows: readonly JsonRow[],
  selection: JsonSelection | null,
  index: RowIndex = indexRows(rows),
): SelectionGeometry | null {
  if (!selection || rows.length === 0) return null;
  if (selection.type === "members") {
    const range = rangeRows(index, selection);
    if (!range) {
      if (selection.anchor === "$" && selection.focus === "$") {
        return {
          kind: "members",
          first: 0,
          last: rows.length - 1,
          depth: 0,
          ownRow: false,
        };
      }
      return null;
    }
    const [start, end] = range;
    let first = start;
    const startPath = (rows[start] as JsonRow).path;
    while (first > 0) {
      const above = rows[first - 1] as JsonRow;
      if (above.kind !== "comment" || above.member !== startPath) break;
      first--;
    }
    return {
      kind: "members",
      first,
      last: subtreeEnd(rows, end),
      depth: (rows[start] as JsonRow).depth,
      ownRow: false,
    };
  }
  const at = index.at.get(selection.path);
  if (at === undefined) {
    if (selection.path === "$" && selection.type === "value") {
      return {
        kind: "value",
        first: 0,
        last: rows.length - 1,
        depth: 0,
        ownRow: false,
      };
    }
    return null;
  }
  const row = rows[at] as JsonNodeRow;
  if (selection.type === "key") {
    return { kind: "key", first: at, last: at, depth: row.depth, ownRow: true };
  }
  return {
    kind: "value",
    first: at,
    last: subtreeEnd(rows, at),
    depth: row.depth + 1,
    ownRow: true,
  };
}

/** The paths of a bucket's first and last members. */
function bucketEnds(
  holder: object,
  container: string,
  from: number,
  to: number,
): [string, string] {
  const at = (position: number) =>
    Array.isArray(holder)
      ? `${container}[${position}]`
      : childPath(container, keysOf(holder)[position] as string, null);
  return [at(from), at(to)];
}

/**
 * After a container or a bucket collapses, a selection inside it moves to what is still on a
 * row: the container's member, or the bucket's members, the keyboard on its row. A focus left
 * inside moves there too.
 */
export function selectionAfterCollapse(
  value: unknown,
  cursor: Cursor,
  collapsed: string,
): Cursor {
  const { selection, focus } = cursor;
  const bucket = readBucketKey(collapsed);
  let within: (path: string) => boolean;
  let lifted: JsonSelection;
  if (bucket) {
    const found = resolvePath(value, bucket.container);
    if (!found.found || found.value === null || typeof found.value !== "object")
      return cursor;
    const holder = found.value;
    within = (path) => isInBucket(holder, path, bucket);
    const [first, last] = bucketEnds(
      holder,
      bucket.container,
      bucket.from,
      bucket.to,
    );
    lifted = members(first, last);
  } else {
    within = (path) => isInside(path, collapsed);
    lifted = members(collapsed);
  }
  if (
    selection &&
    (within(anchorOf(selection)) || within(focusOf(selection)))
  ) {
    return { selection: lifted, focus: collapsed };
  }
  if (focus !== null && within(focus)) return { selection, focus: collapsed };
  return cursor;
}

/**
 * After Collapse all only the top level is on rows: a selection below it moves to its top-level
 * member, and, where the root is in buckets, to the buckets that member is in.
 */
export function selectionAfterCollapseAll(
  value: unknown,
  cursor: Cursor,
): Cursor {
  const top = (path: string) => ancestorsOf(path)[1] ?? path;
  const size =
    value !== null && typeof value === "object"
      ? Array.isArray(value)
        ? value.length
        : keysOf(value).length
      : 0;
  const bucketed = bucketsOf(0, size - 1).length > 0;
  // The top-level bucket a root member, or a root bucket, sits in: all of them collapse.
  const rootBucket = (key: string) => {
    if (!bucketed || key === "$") return null;
    const own = readBucketKey(key);
    let position: number;
    if (own?.container === "$") {
      position = own.from;
    } else {
      const segment = pathSegments(top(own ? own.container : key))?.[0];
      position =
        segment === undefined ? -1 : positionOf(value as object, segment);
    }
    const bucket = position < 0 ? undefined : chainAt("$", size, position)[0];
    const range = bucket === undefined ? null : readBucketKey(bucket);
    if (!range) return null;
    return {
      key: bucket as string,
      position,
      ends: bucketEnds(value as object, "$", range.from, range.to),
    };
  };

  const current = cursor.selection;
  if (!current) {
    if (cursor.focus === null) return cursor;
    const focus =
      rootBucket(cursor.focus)?.key ??
      top(readBucketKey(cursor.focus)?.container ?? cursor.focus);
    return focus === cursor.focus ? cursor : { selection: null, focus };
  }
  let selection = current;
  const anchor = top(anchorOf(current));
  if (
    anchor !== anchorOf(current) ||
    top(focusOf(current)) !== focusOf(current)
  ) {
    selection = members(anchor);
  }
  let focus = focusOf(selection);
  const a = rootBucket(anchorOf(selection));
  const f = rootBucket(focusOf(selection));
  if (a && f) {
    selection =
      a.position <= f.position
        ? members(a.ends[0], f.ends[1])
        : members(a.ends[1], f.ends[0]);
    focus = f.key;
  }
  return sameSelection(selection, current) && focus === cursor.focus
    ? cursor
    : { selection, focus };
}

/** Whether a selection names something in `value`. */
export function selectionExists(
  value: unknown,
  selection: JsonSelection,
): boolean {
  if (selection.type === "members") {
    return (
      resolvePath(value, selection.anchor).found &&
      resolvePath(value, selection.focus).found &&
      parentPathOf(selection.anchor) === parentPathOf(selection.focus)
    );
  }
  const found = resolvePath(value, selection.path);
  if (!found.found) return false;
  return (
    selection.type === "value" ||
    (found.parent !== null && !Array.isArray(found.parent))
  );
}

// Only these keys make a document: an object with any other is a bare value that happens to hold
// `value` and `source`. Typed so that a key added to JsonDocument fails the typecheck until it is
// listed, since every parser's document carries it.
const DOCUMENT_KEYS: Record<keyof JsonDocument, true> = {
  value: true,
  source: true,
  format: true,
  facts: true,
};

/**
 * A `JsonDocument`, told from a bare value by its `source` text or its `facts` function, beside
 * its `value`.
 */
export function asDocument(input: unknown): JsonDocument {
  if (
    input !== null &&
    typeof input === "object" &&
    !Array.isArray(input) &&
    "value" in input &&
    (typeof (input as JsonDocument).facts === "function" ||
      typeof (input as JsonDocument).source === "string") &&
    Object.keys(input).every((k) => Object.hasOwn(DOCUMENT_KEYS, k))
  ) {
    return input as JsonDocument;
  }
  return { value: input };
}

/** Where a range's members lie in their parent: its places, first to last. */
function spanOf(
  value: unknown,
  selection: Extract<JsonSelection, { type: "members" }>,
):
  | { parent: null; anchor: unknown }
  | { parent: object; parentPath: string; from: number; to: number }
  | null {
  const anchor = resolvePath(value, selection.anchor);
  const focus = resolvePath(value, selection.focus);
  if (!anchor.found || !focus.found) return null;
  const parent = anchor.parent;
  if (parent !== focus.parent) return null;
  const parentPath = parentPathOf(selection.anchor);
  if (parent === null || parentPath === null) {
    return { parent: null, anchor: anchor.value };
  }
  const a = positionOf(parent, anchor.key);
  const f = positionOf(parent, focus.key);
  if (a < 0 || f < 0) return null;
  return { parent, parentPath, from: Math.min(a, f), to: Math.max(a, f) };
}

/** How many members a selection covers, without listing them: a bucket may hold a million. */
export function memberCountOf(
  value: unknown,
  selection: JsonSelection,
): number {
  if (selection.type !== "members") return 1;
  const span = spanOf(value, selection);
  if (!span) return 1;
  return span.parent === null ? 1 : span.to - span.from + 1;
}

/** The members a range covers, in order: their paths and keys, under their parent. */
export function membersOf(
  value: unknown,
  selection: Extract<JsonSelection, { type: "members" }>,
): {
  parent: object | null;
  parentPath: string | null;
  members: { path: string; key: string | number; value: unknown }[];
} | null {
  const span = spanOf(value, selection);
  if (!span) return null;
  if (span.parent === null) {
    return {
      parent: null,
      parentPath: null,
      members: [{ path: "$", key: ROOT_KEY, value: span.anchor }],
    };
  }
  const { parent, parentPath, from, to } = span;
  const keys = Array.isArray(parent) ? null : keysOf(parent);
  const out: { path: string; key: string | number; value: unknown }[] = [];
  for (let i = from; i <= to; i++) {
    const key = keys === null ? i : (keys[i] as string);
    out.push({
      path:
        keys === null
          ? childPath(parentPath, String(i), i)
          : childPath(parentPath, key as string, null),
      key,
      value: (parent as Record<string | number, unknown>)[key],
    });
  }
  return { parent, parentPath, members: out };
}

/**
 * The text Ctrl+C copies for a selection: a key's text; a string value raw and any other value
 * as JSON, a number as written where that is JSON; an object's members as `"key": <json>,` lines
 * and an array's items as `<json>,` lines (one item alone, bare); the root, the whole document.
 * `compact` writes the JSON on one line. `null` when a value cannot be serialised (a cycle, a
 * BigInt), or the selection names nothing. `document` may be a `JsonDocument` or the bare value.
 */
export function selectionText(
  document: JsonDocument | unknown,
  selection: JsonSelection,
  options: { compact?: boolean } = {},
): string | null {
  const { value, facts } = asDocument(document);
  return selectionTextOf(value, selection, { ...options, facts });
}

/**
 * `selectionText` over the value itself, for a caller that already holds it; given the document's
 * `facts`, a number copies as written where that is JSON.
 */
export function selectionTextOf(
  value: unknown,
  selection: JsonSelection,
  options: { compact?: boolean; facts?: JsonDocument["facts"] } = {},
): string | null {
  const { compact = false, facts } = options;
  const stringify = (
    of: unknown,
    holder: object | null,
    key: string | number,
  ) => jsonTextOf(of, { compact, facts, own: facts?.(holder, key) });
  if (selection.type === "key") {
    const found = resolvePath(value, selection.path);
    return found.found ? String(found.key) : null;
  }
  if (selection.type === "value") {
    const found = resolvePath(value, selection.path);
    if (!found.found) return null;
    return typeof found.value === "string"
      ? found.value
      : stringify(found.value, found.parent, found.key);
  }
  const range = membersOf(value, selection);
  if (!range) return null;
  if (range.parent === null) return stringify(value, null, ROOT_KEY);
  if (Array.isArray(range.parent)) {
    if (range.members.length === 1) {
      const only = range.members[0] as { key: number; value: unknown };
      return stringify(only.value, range.parent, only.key);
    }
    const lines: string[] = [];
    for (const member of range.members) {
      const json = stringify(member.value, range.parent, member.key);
      if (json === null) return null;
      lines.push(`${json},`);
    }
    return lines.join("\n");
  }
  const lines: string[] = [];
  for (const member of range.members) {
    const json = stringify(member.value, range.parent, member.key);
    if (json === null) return null;
    lines.push(`${JSON.stringify(String(member.key))}: ${json},`);
  }
  return lines.join("\n");
}

const LINE_BREAK = /(\r\n|[\n\r\u2028\u2029])/;

const isIndent = (c: number) => c === 0x20 || c === 0x09;

/**
 * `source.slice(start, end)`, each line after the first losing up to as many leading spaces or
 * tabs as the first line's own indent, so the slice pastes at the start of a line. A value that
 * starts after its key keeps what it holds indented under it.
 */
function dedentedSlice(source: string, start: number, end: number): string {
  let lineStart = start;
  while (lineStart > 0) {
    const c = source.charCodeAt(lineStart - 1);
    if (c === 0x0a || c === 0x0d || c === 0x2028 || c === 0x2029) break;
    lineStart--;
  }
  let indent = 0;
  while (
    lineStart + indent < start &&
    isIndent(source.charCodeAt(lineStart + indent))
  ) {
    indent++;
  }
  const slice = source.slice(start, end);
  if (indent === 0) return slice;
  // Lines at even indexes, the breaks between them at odd ones.
  const parts = slice.split(LINE_BREAK);
  for (let i = 2; i < parts.length; i += 2) {
    const line = parts[i] as string;
    let n = 0;
    while (n < indent && (line[n] === " " || line[n] === "\t")) n++;
    parts[i] = line.slice(n);
  }
  return parts.join("");
}

/**
 * A selection's text in the document's source, comments and formatting kept, with the first
 * line's indent taken off the lines after it: a value's range, or from a range's first member's
 * first leading comment to its last member's end. A member written in more than one place
 * (`parts`) copies each place, and places with more than comments between them are joined by
 * a blank line. `undefined` when the document has no source, or for a key.
 */
export function selectionSource(
  document: JsonDocument,
  selection: JsonSelection,
): string | undefined {
  const { source, facts, value } = document;
  if (source === undefined || !facts || selection.type === "key") {
    return undefined;
  }
  const factsAt = (path: string): NodeFacts | undefined => {
    const found = resolvePath(value, path);
    return found.found ? facts(found.parent, found.key) : undefined;
  };
  if (selection.type === "value") {
    const at = factsAt(selection.path);
    if (!at) return undefined;
    if (!at.parts) return dedentedSlice(source, ...at.range);
    return joinPieces(source, at.parts);
  }
  const range = membersOf(value, selection);
  if (!range || range.members.length === 0) return undefined;
  const all = range.members.map((member) => factsAt(member.path));
  const first = all[0];
  const last = all.at(-1);
  if (!first || !last) return undefined;
  if (!all.some((at) => at?.parts)) {
    const start =
      first.leading?.[0]?.range[0] ?? (first.memberRange ?? first.range)[0];
    const end = (last.memberRange ?? last.range)[1];
    return dedentedSlice(source, start, end);
  }
  const pieces: [number, number][] = [];
  for (const at of all) {
    if (!at) continue;
    const own = at.parts ?? [at.memberRange ?? at.range];
    own.forEach(([start, end], i) => {
      pieces.push([
        i === 0 ? (at.leading?.[0]?.range[0] ?? start) : start,
        end,
      ]);
    });
  }
  pieces.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [start, end] of pieces) {
    const prev = merged.at(-1);
    if (prev && (start <= prev[1] || onlyTrivia(source, prev[1], start))) {
      prev[1] = Math.max(prev[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return joinPieces(source, merged);
}

/** Each piece dedented on its own, a blank line between them. */
const joinPieces = (source: string, pieces: readonly [number, number][]) =>
  pieces.map(([start, end]) => dedentedSlice(source, start, end)).join("\n\n");
