/** A stretch of an edit path: tokens both sides have, ones only the old has, or only the new. */
export interface Stretch {
  kind: "same" | "removed" | "added";
  count: number;
}

/** No path has come to a diagonal, or none that can go on. */
const NONE = -2;

/**
 * The most tokens removed and added that a comparison looks for: 1,000 lines or words all
 * rewritten, or 2,000 only added. The search costs their square and a page waits for it, so this
 * is what bounds it, under a tenth of a second. Texts further apart share little worth pointing
 * out. `PatchView` folds a file at as many changed lines (`LARGE_DIFF_LINES`).
 */
export const MAX_EDITS = 2000;

/**
 * The shortest edit path from `before` to `after`, or null when it takes more than `maxEdits`
 * tokens removed and added.
 *
 * It walks as jsdiff's `Diff` does and picks the same path of several as short, so what is drawn
 * from it is what jsdiff's was. Two things make it far faster: tokens are compared as numbers,
 * and a path is one byte a step, which way it came, rather than an object; walking it again
 * finds the rest. Its cost is still the square of the edits, in time and in memory (half a byte
 * each), however long the texts: hence `maxEdits`.
 */
export function editPath(
  before: readonly string[],
  after: readonly string[],
  maxEdits: number,
): Stretch[] | null {
  const ids = new Map<string, number>();
  const old = numbered(before, ids);
  const next = numbered(after, ids);
  if (fewest(old, next, ids.size) > maxEdits) return null;
  const came: Uint8Array[] = [];
  const last = walk(old, next, maxEdits, came);
  return last === null ? null : retrace(old, next, came, last);
}

/**
 * Whether `after` is at most `maxEdits` tokens removed and added away from `before`, without the
 * path: what is asked before a comparison that has no such limit of its own.
 */
export function isWithin(
  before: readonly string[],
  after: readonly string[],
  maxEdits: number,
): boolean {
  const ids = new Map<string, number>();
  const old = numbered(before, ids);
  const next = numbered(after, ids);
  return (
    fewest(old, next, ids.size) <= maxEdits &&
    walk(old, next, maxEdits, null) !== null
  );
}

/**
 * Edits there are no fewer than: a token one side has more of is one wherever it goes. It costs
 * a pass, and settles alone a text with nothing left of the old one.
 */
function fewest(old: Int32Array, next: Int32Array, tokens: number): number {
  const surplus = new Int32Array(tokens);
  for (const id of old) surplus[id]++;
  for (const id of next) surplus[id]--;
  return surplus.reduce((sum, count) => sum + Math.abs(count), 0);
}

/**
 * The path that looks for nothing: what the two sides open and close with is the same, and all
 * between is removed and then added.
 */
export function replaced(
  before: readonly string[],
  after: readonly string[],
): Stretch[] {
  const most = Math.min(before.length, after.length);
  let head = 0;
  while (head < most && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < most - head && before.at(-1 - tail) === after.at(-1 - tail)) {
    tail++;
  }
  const all: Stretch[] = [
    { kind: "same", count: head },
    { kind: "removed", count: before.length - head - tail },
    { kind: "added", count: after.length - head - tail },
    { kind: "same", count: tail },
  ];
  return all.filter(({ count }) => count > 0);
}

function numbered(
  tokens: readonly string[],
  ids: Map<string, number>,
): Int32Array {
  const out = new Int32Array(tokens.length);
  for (let i = 0; i < tokens.length; i++) {
    let id = ids.get(tokens[i]);
    if (id === undefined) {
      id = ids.size;
      ids.set(tokens[i], id);
    }
    out[i] = id;
  }
  return out;
}

/** How many tokens the two sides share from `o` in the old and `n` in the new. */
function common(
  old: Int32Array,
  next: Int32Array,
  o: number,
  n: number,
): number {
  const most = Math.min(old.length - o, next.length - n);
  let count = 0;
  while (count < most && old[o + count] === next[n + count]) count++;
  return count;
}

/**
 * Fills `came` with a row for each edit made: for each diagonal, whether the best path to it
 * arrived by an addition (1) or a removal (0). Returns the diagonal the whole path ends on, or
 * null when `maxEdits` do not reach the end.
 */
function walk(
  old: Int32Array,
  next: Int32Array,
  maxEdits: number,
  came: Uint8Array[] | null,
): number | null {
  const oldLength = old.length;
  const nextLength = next.length;
  const limit = Math.min(maxEdits, oldLength + nextLength);
  // How many of the old side's tokens the best path to each diagonal has passed; a diagonal is
  // that less the new side's. Two over at each end, so a neighbour is always there to read.
  const zero = limit + 1;
  const passed = new Int32Array(2 * limit + 3).fill(NONE);
  const start = common(old, next, 0, 0);
  if (start === oldLength && start === nextLength) return 0;
  passed[zero] = start;
  let lowest = -limit;
  let highest = limit;
  for (let edits = 1; edits <= limit; edits++) {
    const row = came === null ? null : new Uint8Array(edits + 1);
    if (row !== null) came?.push(row);
    for (
      let k = lowest > -edits ? lowest : -edits;
      k <= highest && k <= edits;
      k += 2
    ) {
      const byRemoval = passed[zero + k - 1];
      const byAddition = passed[zero + k + 1];
      const canAdd =
        byAddition !== NONE &&
        byAddition - k > 0 &&
        byAddition - k <= nextLength;
      const canRemove = byRemoval !== NONE && byRemoval < oldLength;
      let o: number;
      if (canAdd && (!canRemove || byRemoval < byAddition)) {
        if (row !== null) row[(k + edits) >> 1] = 1;
        o = byAddition;
      } else if (canRemove) {
        o = byRemoval + 1;
      } else {
        passed[zero + k] = NONE;
        continue;
      }
      let n = o - k;
      while (o < oldLength && n < nextLength && old[o] === next[n]) {
        o++;
        n++;
      }
      passed[zero + k] = o;
      // Past the end of a side only the other one's tokens are left, so a diagonal further that
      // way is never on the shortest path.
      if (o >= oldLength) {
        if (n >= nextLength) return k;
        highest = k - 1;
      }
      if (n >= nextLength) lowest = k + 1;
    }
  }
  return null;
}

/** The path that ends on diagonal `last`: back to its start by `came`, then forward in stretches. */
function retrace(
  old: Int32Array,
  next: Int32Array,
  came: Uint8Array[],
  last: number,
): Stretch[] {
  const adds: boolean[] = new Array(came.length);
  let k = last;
  for (let edits = came.length; edits > 0; edits--) {
    const add = came[edits - 1][(k + edits) >> 1] === 1;
    adds[edits - 1] = add;
    k += add ? 1 : -1;
  }
  const out: Stretch[] = [];
  const put = (kind: Stretch["kind"], count: number) => {
    if (count === 0) return;
    const tail = out.at(-1);
    if (tail?.kind === kind) tail.count += count;
    else out.push({ kind, count });
  };
  let o = 0;
  let n = 0;
  const follow = () => {
    const count = common(old, next, o, n);
    put("same", count);
    o += count;
    n += count;
  };
  follow();
  for (const add of adds) {
    put(add ? "added" : "removed", 1);
    if (add) n++;
    else o++;
    follow();
  }
  return out;
}
