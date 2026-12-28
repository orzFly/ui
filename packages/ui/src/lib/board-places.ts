/** A board's column as `Board` reads it: its id, and its cards' ids in order. */
export interface BoardColumnPlaces {
  id: string;
  items: readonly string[];
  /**
   * Where cards moved into the column land, counting the cards that stay, or a function of the
   * cards moved, in the board's order, that says. Set, the column keeps its own order: a drag
   * into it opens that place wherever the pointer is, and scrolls it into view once the drag
   * rests there; a drag within it keeps the card where it was, and Alt with ↑ or ↓ moves nothing.
   */
  landsAt?: number | ((ids: readonly string[]) => number);
  /** How many cards the column holds in all, where `items` holds only those read so far. */
  count?: number;
}

/** Where cards land: a column, and the index there counting the cards that stay. */
export interface BoardPlace {
  column: string;
  index: number;
}

/** One move, as `onMove` hears it: the cards, in the board's order, and where they land. */
export interface BoardMove {
  ids: string[];
  to: BoardPlace;
}

/** Every card on the board, column by column. */
export const boardOrder = (columns: readonly BoardColumnPlaces[]) =>
  columns.flatMap((column) => column.items);

/** The column holding `id`, or undefined. */
export const columnOf = (columns: readonly BoardColumnPlaces[], id: string) =>
  columns.find((column) => column.items.includes(id));

/** Where `id` stands among the cards of its column that are not in `moving`. */
export function placeOf(
  columns: readonly BoardColumnPlaces[],
  id: string,
  moving: readonly string[],
): BoardPlace | undefined {
  const column = columnOf(columns, id);
  if (!column) return undefined;
  const stay = column.items.filter(
    (item) => item === id || !moving.includes(item),
  );
  return { column: column.id, index: stay.indexOf(id) };
}

/**
 * A new array of columns with `ids` taken out of wherever they stand and put, in their board
 * order, at `to`. Columns the move leaves alone are the same objects.
 */
export function moveCards<C extends BoardColumnPlaces>(
  columns: readonly C[],
  ids: readonly string[],
  to: BoardPlace,
): C[] {
  const order = boardOrder(columns);
  const moving = order.filter((id) => ids.includes(id));
  if (moving.length === 0 || !columns.some((c) => c.id === to.column))
    return columns.slice();
  return columns.map((column) => {
    const touched =
      column.id === to.column ||
      column.items.some((item) => moving.includes(item));
    if (!touched) return column;
    const items = column.items.filter((item) => !moving.includes(item));
    if (column.id === to.column) {
      const at = Math.max(0, Math.min(to.index, items.length));
      items.splice(at, 0, ...moving);
    }
    return { ...column, items };
  });
}

/**
 * Where cards moved into a column that keeps its own order land, from its `landsAt`, held to
 * the cards that stay; undefined for a column ordered by hand.
 */
export function landingOf(
  column: BoardColumnPlaces,
  ids: readonly string[],
): number | undefined {
  const { landsAt } = column;
  if (landsAt === undefined) return undefined;
  const at = typeof landsAt === "function" ? landsAt(ids) : landsAt;
  const stay = column.items.filter((item) => !ids.includes(item)).length;
  return Math.max(0, Math.min(at, stay));
}

/** Whether two boards hold the same cards in the same places. */
export const sameBoard = (
  a: readonly BoardColumnPlaces[],
  b: readonly BoardColumnPlaces[],
) =>
  a.length === b.length &&
  a.every(
    (column, i) =>
      column.id === b[i]?.id &&
      column.items.length === b[i].items.length &&
      column.items.every((item, k) => item === b[i]?.items[k]),
  );

/**
 * Whether taking `ids` to `to` moves anything: into a column with `landsAt`, only a card from
 * outside it does, as the column keeps its own order.
 */
export function isMove(
  columns: readonly BoardColumnPlaces[],
  ids: readonly string[],
  to: BoardPlace,
) {
  const target = columns.find((column) => column.id === to.column);
  if (target?.landsAt !== undefined)
    return ids.some((id) => !target.items.includes(id));
  return !sameBoard(columns, moveCards(columns, ids, to));
}

/** A place up or down a column, or a column over, in the order the board has them. */
export type BoardStep = "previous" | "next" | "up" | "down";

/**
 * Where a key press sends `ids` from the card `id`: a column over, at the index `id` holds
 * now or the column's `landsAt`, or a place up or down in its own column. Undefined at the
 * board's or the column's end, and up or down in a column with `landsAt`.
 */
export function stepCards(
  columns: readonly BoardColumnPlaces[],
  id: string,
  ids: readonly string[],
  step: BoardStep,
  /** Columns folded to a strip: a step into one lands at its `landsAt`, or its top. */
  folded?: ReadonlySet<string>,
): BoardPlace | undefined {
  const own = placeOf(columns, id, ids);
  if (!own) return undefined;
  const at = columns.findIndex((column) => column.id === own.column);
  if (step === "previous" || step === "next") {
    const next = columns[at + (step === "previous" ? -1 : 1)];
    if (!next) return undefined;
    const landing = landingOf(next, ids);
    if (landing !== undefined) return { column: next.id, index: landing };
    // Its cards are not drawn, so the index the card holds here means nothing there.
    if (folded?.has(next.id)) return { column: next.id, index: 0 };
    const stay = next.items.filter((item) => !ids.includes(item));
    return { column: next.id, index: Math.min(own.index, stay.length) };
  }
  if (columns[at]?.landsAt !== undefined) return undefined;
  const stay = (columns[at]?.items ?? []).filter((item) => !ids.includes(item));
  // A selection spread over the column gathers at the card's place before it steps.
  const gathered =
    ids.length > 1 && !sameBoard(columns, moveCards(columns, ids, own));
  if (gathered) return own;
  const index = own.index + (step === "up" ? -1 : 1);
  if (index < 0 || index > stay.length) return undefined;
  return { column: own.column, index };
}

/** How many of the cards' middles, top to bottom, lie above `y`: the index a drop there takes. */
export const dropIndex = (mids: readonly number[], y: number) =>
  mids.filter((mid) => mid < y).length;

/** Where something stands across the page. */
export interface Span {
  left: number;
  right: number;
}

/**
 * The column under `x`, or the nearest one beside it: its index in `spans`, each column's
 * left and right edge in order. -1 when there are none.
 */
export function columnAt(spans: readonly Span[], x: number): number {
  let best = -1;
  let gap = Number.POSITIVE_INFINITY;
  spans.forEach(({ left, right }, i) => {
    const d = x < left ? left - x : x > right ? x - right : 0;
    if (d < gap) {
      gap = d;
      best = i;
    }
  });
  return best;
}

/** How much of `span` shows in `view`, of its width: from 0, scrolled out, to 1. */
export function shareIn(span: Span, view: Span) {
  const width = span.right - span.left;
  const shown =
    Math.min(span.right, view.right) - Math.max(span.left, view.left);
  return width > 0 ? Math.max(0, shown) / width : 0;
}

/**
 * The column a pointer at `x` is on, or nearest to, of those that show in `view`: past the
 * board's end, the last one seen there and not one scrolled out beyond it.
 */
export function columnSeenAt(
  spans: readonly Span[],
  view: Span,
  x: number,
): number {
  const seen = spans.flatMap((span, i) =>
    shareIn(span, view) > 0
      ? [
          {
            i,
            left: Math.max(span.left, view.left),
            right: Math.min(span.right, view.right),
          },
        ]
      : [],
  );
  // Nothing shows on a board with no box, one not laid out.
  return seen[columnAt(seen, x)]?.i ?? columnAt(spans, x);
}

/** Of the columns at least half in `view`, the farthest to the left (-1) or the right (1). */
export function lastHalfIn(
  spans: readonly Span[],
  view: Span,
  side: number,
): number {
  let last = -1;
  spans.forEach((span, i) => {
    if (shareIn(span, view) < 0.5) return;
    const than = spans[last];
    if (!than || (side < 0 ? span.left < than.left : span.right > than.right))
      last = i;
  });
  return last;
}
