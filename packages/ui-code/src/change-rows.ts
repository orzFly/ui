// The rows of a change, what went over what came, as pierre orders them. `partsOf` and `likeness` are
// adapted from @pierre/diffs 1.7.2, Copyright 2025 Pierre Computer Company, Apache-2.0; see this
// package's NOTICE for what was modified.
import type { OutlineRow } from "./patch-outline.ts";

export interface ChangedLine {
  number: number;
  text: string;
}

/** As many lines gone as `removed`, over as many new ones as `added`. */
interface Part {
  removed: number;
  added: number;
}

/** pierre's own two bounds: how many pairs it looks at, and how much alike a pair has to gain. */
const MAX_COMPARISONS = 4096;
const MIN_GAIN_PER_PAIR = 0.5;

/**
 * The parts pierre draws a change in, each what went over what came. Where one side is longer, it
 * looks for the run of it that is most like the other side, and what stands before and after that
 * run is a part of its own, so a line put over others does not part them from what they were.
 *
 * This is its `realignChangeBlock`, which it exports nowhere, and which is wanted before pierre is
 * here and on a server, where all of pierre would come with it. `diff-outline.test.ts` and
 * `patch-outline.test.ts` hold the two together.
 */
function partsOf(removed: readonly string[], added: readonly string[]): Part[] {
  const pairs = Math.min(removed.length, added.length);
  const surplus = Math.abs(removed.length - added.length);
  const whole = [{ removed: removed.length, added: added.length }];
  if (pairs === 0 || surplus === 0 || pairs * (surplus + 1) > MAX_COMPARISONS)
    return whole;
  const bare = (lines: readonly string[]) =>
    lines.map((line) => line.replace(/\s+/g, ""));
  const grew = added.length > removed.length;
  const short = bare(grew ? removed : added);
  const long = bare(grew ? added : removed);
  let before = 0;
  let best = 0;
  for (let offset = 0; offset <= surplus; offset++) {
    let score = 0;
    for (let pair = 0; pair < pairs; pair++)
      score += likeness(short[pair], long[pair + offset]);
    // Added last, as pierre adds it: two sums that tie have to tie here too.
    if (offset === 0) best = score + pairs * MIN_GAIN_PER_PAIR;
    else if (score > best) {
      best = score;
      before = offset;
    }
  }
  if (before === 0) return whole;
  const alone = (lines: number) =>
    grew ? { removed: 0, added: lines } : { removed: lines, added: 0 };
  const after = surplus - before;
  return [
    alone(before),
    { removed: pairs, added: pairs },
    ...(after > 0 ? [alone(after)] : []),
  ];
}

/** How much of the longer of two lines is what they both open and close with. */
function likeness(a: string, b: string): number {
  if (a === b) return 1;
  const most = Math.min(a.length, b.length);
  if (most === 0) return 0;
  let head = 0;
  while (head < most && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < most - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  return (head + tail) / Math.max(a.length, b.length);
}

/** Puts all that changed between two lines that stay after `rows`. */
export function putChange(
  rows: OutlineRow[],
  removed: readonly ChangedLine[],
  added: readonly ChangedLine[],
  {
    open = {},
    matched = true,
  }: {
    /** The sides whose last line has no newline after it, where the change ends its hunk. */
    open?: { removed?: boolean; added?: boolean };
    /** Whether lines are matched to those most like them; else it is one part. */
    matched?: boolean;
  } = {},
) {
  if (removed.length === 0 && added.length === 0) return;
  const textOf = ({ text }: ChangedLine) => text;
  const parts = matched
    ? partsOf(removed.map(textOf), added.map(textOf))
    : [{ removed: removed.length, added: added.length }];
  let o = 0;
  let n = 0;
  parts.forEach((part, at) => {
    const before = rows.at(-1)?.kind;
    const apart =
      before === "addition" || before === "deletion" || before === "no-newline";
    const first = rows.length;
    // pierre says it under the last part alone, so not of a side that has no line there.
    const last = at === parts.length - 1;
    for (const line of removed.slice(o, o + part.removed))
      rows.push({ kind: "deletion", ...line });
    if (last && open.removed && part.removed > 0)
      rows.push({ kind: "no-newline", of: "deletion" });
    for (const line of added.slice(n, n + part.added))
      rows.push({ kind: "addition", ...line });
    if (last && open.added && part.added > 0)
      rows.push({ kind: "no-newline", of: "addition" });
    const row = rows[first];
    if (apart && (row.kind === "deletion" || row.kind === "addition"))
      row.apart = true;
    o += part.removed;
    n += part.added;
  });
}
