/** A corner of a shape, in columns and rows. */
export type Corner = readonly [column: number, row: number];

/** The rows of a column: a week. */
const WEEK = 7;

/**
 * The outline of a run of days in a grid of a column a week, `from` and `to` in days from the grid's
 * first cell, a part of one a share of its row. One shape, however many weeks it runs over, or two
 * where it ends in the next week higher than it began, and they do not meet.
 */
export function outline(from: number, to: number): Corner[][] {
  const first = Math.floor(from / WEEK);
  // The end of a week's last day is that week's foot, not the top of the next.
  const last = Math.ceil(to / WEEK) - 1;
  const top = from - first * WEEK;
  const foot = to - last * WEEK;
  const box = (column: number, a: number, b: number): Corner[] => [
    [column, a],
    [column + 1, a],
    [column + 1, b],
    [column, b],
  ];
  if (first === last) return [box(first, top, foot)];
  if (last === first + 1 && foot <= top)
    return [box(first, top, WEEK), box(last, 0, foot)];
  const corners: Corner[] = [
    [first, top],
    [first + 1, top],
    [first + 1, 0],
    [last + 1, 0],
    [last + 1, foot],
    [last, foot],
    [last, WEEK],
    [first, WEEK],
  ];
  // A run from a week's first day, or to its last, turns no corner there.
  return [
    corners.filter(([column, row], i) => {
      const [c, r] = corners.at(i - 1) as Corner;
      return c !== column || r !== row;
    }),
  ];
}

const at = (corner: Corner | undefined) =>
  corner?.map((unit) => Number(unit.toFixed(4))).join(",");

/** The shapes as one path. */
export const pathOf = (shapes: readonly (readonly Corner[])[]) =>
  shapes.map((corners) => `M${corners.map(at).join("L")}Z`).join("");

/**
 * The line round the shapes, as `pathOf` closes them but for an end that is out of the grid's own
 * days: the run goes on past it, and the first day's top, or the last one's foot, is left open.
 */
export function edgeOf(
  shapes: readonly (readonly Corner[])[],
  begins: boolean,
  ends: boolean,
): string {
  return shapes
    .map((corners, shape) => {
      const open = new Set<number>();
      // The first shape sets out along the first day's top; the last comes back along the last day's
      // foot, the one line to the left from the furthest column.
      if (!begins && shape === 0) open.add(0);
      if (!ends && shape === shapes.length - 1) {
        const furthest = Math.max(...corners.map(([column]) => column));
        open.add(corners.findLastIndex(([column]) => column === furthest));
      }
      if (open.size === 0) return pathOf([corners]);
      const from = Math.max(...open) + 1;
      let path = "";
      let drawing = false;
      for (let i = 0; i < corners.length; i++) {
        const n = (from + i) % corners.length;
        if (open.has(n)) {
          drawing = false;
          continue;
        }
        if (!drawing) path += `M${at(corners[n])}`;
        path += `L${at(corners[(n + 1) % corners.length])}`;
        drawing = true;
      }
      return path;
    })
    .join("");
}
