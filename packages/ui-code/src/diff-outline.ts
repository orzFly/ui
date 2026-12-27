// What a diff of two texts will be drawn as, worked out as the page is first drawn. pierre compares
// them too, but in a chunk that arrives later, and never on a server; what stands in for the diff
// until then has to be as tall as it is, row for row (UI-601). The rows are pierre's:
// `diff-outline.test.ts` walks both.
import type { ParseDiffOptions } from "@pierre/diffs";
import { type ChangedLine, putChange } from "./change-rows.ts";
import { editPath, MAX_EDITS, replaced, type Stretch } from "./edit-path.ts";
import type { OutlineRow } from "./patch-outline.ts";

/** How two texts differ, line by line. */
export interface Comparison {
  path: Stretch[];
  /**
   * They are more than `MAX_EDITS` lines apart, which is not looked into: `path` is all of the old
   * text between what they open and close with, then all of the new.
   */
  far: boolean;
}

/** The lines pierre leaves around a change, unless it is told how many. */
const CONTEXT = 4;

/** `text` as lines, each with the newline that ends it, as pierre's differs take them. */
export function linesOf(text: string): string[] {
  return text === "" ? [] : text.split(/(?<=\n)/);
}

/** The lines two versions are compared by: `options` may have a difference not count. */
function comparable(text: string, options: ParseDiffOptions | undefined) {
  const lines = linesOf(text);
  if (options?.ignoreWhitespace) return lines.map((line) => line.trim());
  if (options?.stripTrailingCr) {
    return lines.map((line) => line.replace(/\r\n$/, "\n"));
  }
  return lines;
}

/** Compares two texts; null is a file that is not there, whose other side is all new or all gone. */
export function compare(
  before: string | null,
  after: string | null,
  options?: ParseDiffOptions,
): Comparison {
  const path =
    before === null || after === null
      ? null
      : editPath(
          comparable(before, options),
          comparable(after, options),
          MAX_EDITS,
        );
  if (path !== null) return { path, far: false };
  return {
    path: replaced(linesOf(before ?? ""), linesOf(after ?? "")),
    far: before !== null && after !== null,
  };
}

/**
 * The rows of a diff as `compare` found it, and the number its last change's hunk ends on, on the
 * side that is longer.
 */
export function outlineDiff(
  before: string,
  after: string,
  { path, far }: Comparison,
  {
    context = CONTEXT,
    whole = false,
    disableLineMatching = false,
  }: { whole?: boolean } & Pick<
    ParseDiffOptions,
    "context" | "disableLineMatching"
  >,
): { rows: OutlineRow[]; last: number } {
  const old = linesOf(before);
  const next = linesOf(after);
  const rows: OutlineRow[] = [];
  let o = 0;
  let n = 0;
  let last = 0;
  const read = (line: string) => line.replace(/\r?\n$/, "");
  const same = (count: number, inHunk: boolean) => {
    if (count === 0) return;
    for (let i = 0; i < count; i++) {
      const line = next[n];
      o++;
      n++;
      rows.push({ kind: "context", number: n, text: read(line) });
      if (inHunk && !line.endsWith("\n"))
        rows.push({ kind: "no-newline", of: "context" });
    }
    if (inHunk) last = Math.max(o, n);
  };
  const changed = path.some(({ kind }) => kind !== "same");
  for (let at = 0; changed && at < path.length; ) {
    const { kind, count } = path[at];
    if (kind === "same") {
      const tail = at === 0 ? 0 : Math.min(count, context);
      const lead = at === path.length - 1 ? 0 : Math.min(count - tail, context);
      const between = count - tail - lead;
      same(tail, true);
      // A gap of one line would be taller than the line.
      if (whole || between === 1) same(between, false);
      else if (between > 0) {
        rows.push({ kind: "gap", lines: between });
        o += between;
        n += between;
      }
      same(lead, true);
      at++;
      continue;
    }
    const removed: ChangedLine[] = [];
    const added: ChangedLine[] = [];
    for (; at < path.length && path[at].kind !== "same"; at++) {
      for (let i = 0; i < path[at].count; i++) {
        if (path[at].kind === "removed")
          removed.push({ text: read(old[o]), number: ++o });
        else added.push({ text: read(next[n]), number: ++n });
      }
    }
    const ends = (lines: string[], to: number) =>
      to === lines.length && !lines[to - 1]?.endsWith("\n");
    putChange(rows, removed, added, {
      open: { removed: ends(old, o), added: ends(next, n) },
      // Texts too far apart are said to stand one after the other.
      matched: !far && !disableLineMatching,
    });
    last = Math.max(o, n);
  }
  return { rows, last };
}

/** One side of a row where the two versions stand beside each other. */
interface SplitSide {
  kind: "context" | "addition" | "deletion";
  number: number;
  text: string;
}
export type SplitRow =
  | { kind: "gap"; lines: number }
  /** The old side's last line has no newline after it, or the new one's. */
  | {
      kind: "no-newline";
      of: "context" | "change";
      old: boolean;
      next: boolean;
    }
  | { kind: "lines"; old?: SplitSide; next?: SplitSide };

/** `rows` with the old version's lines beside the new one's. */
export function splitRows(rows: readonly OutlineRow[]): SplitRow[] {
  const out: SplitRow[] = [];
  // How far the old side's numbers are ahead of the new one's.
  let ahead = 0;
  for (let at = 0; at < rows.length; ) {
    const row = rows[at];
    if (row.kind === "gap") {
      out.push(row);
      at++;
      continue;
    }
    if (row.kind === "context") {
      const old: SplitSide = { ...row, number: row.number + ahead };
      out.push({ kind: "lines", old, next: row });
      at++;
      continue;
    }
    if (row.kind === "no-newline" && row.of === "context") {
      out.push({ kind: "no-newline", of: "context", old: true, next: true });
      at++;
      continue;
    }
    const sides = { deletion: [] as SplitSide[], addition: [] as SplitSide[] };
    const open = { deletion: false, addition: false };
    for (; at < rows.length; at++) {
      const each = rows[at];
      if (each.kind === "deletion" || each.kind === "addition") {
        if (each.apart && each !== row) break;
        sides[each.kind].push(each);
      } else if (each.kind === "no-newline" && each.of !== "context") {
        open[each.of] = true;
      } else break;
    }
    const { deletion, addition } = sides;
    ahead += deletion.length - addition.length;
    const count = Math.max(deletion.length, addition.length);
    for (let i = 0; i < count; i++) {
      out.push({ kind: "lines", old: deletion[i], next: addition[i] });
    }
    // pierre says it under the last row alone, so of a side that ends above that it does not.
    const old = open.deletion && deletion.length === count;
    const next = open.addition && addition.length === count;
    if (old || next) out.push({ kind: "no-newline", of: "change", old, next });
  }
  return out;
}
