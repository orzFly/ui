/** A board's column as `Board` reads it: its id, and its cards' ids in order. */
export interface BoardColumnPlaces {
  id: string;
  items: readonly string[];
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

export type BoardStep = "left" | "right" | "up" | "down";

/**
 * Where a key press sends `ids` from the card `id`: a column over, at the index `id` holds
 * now, or a place up or down in its own column. Undefined at the board's or the column's end.
 */
export function stepCards(
  columns: readonly BoardColumnPlaces[],
  id: string,
  ids: readonly string[],
  step: BoardStep,
): BoardPlace | undefined {
  const own = placeOf(columns, id, ids);
  if (!own) return undefined;
  const at = columns.findIndex((column) => column.id === own.column);
  if (step === "left" || step === "right") {
    const next = columns[at + (step === "left" ? -1 : 1)];
    if (!next) return undefined;
    const stay = next.items.filter((item) => !ids.includes(item));
    return { column: next.id, index: Math.min(own.index, stay.length) };
  }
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

/**
 * The column under `x`, or the nearest one beside it: its index in `spans`, each column's
 * left and right edge in order. -1 when there are none.
 */
export function columnAt(
  spans: readonly { left: number; right: number }[],
  x: number,
): number {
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
