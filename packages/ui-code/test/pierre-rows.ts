import { DiffRowCursor, type FileDiffMetadata } from "@pierre/diffs";
import { splitRows } from "../src/diff-outline.ts";
import type { OutlineRow } from "../src/patch-outline.ts";

type DiffStyle = "unified" | "split";
type Side = [number: number, text: string] | null;
type Seen =
  | [what: "gap", lines: number]
  /** What is said of a side whose last line has no newline after it. */
  | [what: "open", old: boolean, next: boolean]
  | [old: Side, next: Side];

/** What pierre walks for a diff, a row each. */
export function pierreRows(
  diff: FileDiffMetadata,
  diffStyle: DiffStyle,
  whole = false,
): Seen[] {
  const cursor = new DiffRowCursor({
    diff,
    diffStyle,
    expandedHunks: whole ? true : undefined,
  });
  const read = (line: string) => line.replace(/\r?\n$/, "");
  const out: Seen[] = [];
  while (cursor.next()) {
    if (cursor.collapsedBefore > 0) out.push(["gap", cursor.collapsedBefore]);
    const old: Side = cursor.hasDeletion
      ? [
          cursor.deletionLineNumber,
          read(diff.deletionLines[cursor.deletionLineIndex]),
        ]
      : null;
    const next: Side = cursor.hasAddition
      ? [
          cursor.additionLineNumber,
          read(diff.additionLines[cursor.additionLineIndex]),
        ]
      : null;
    // One column shows a line both sides have once, by its new number.
    const once =
      diffStyle === "unified" && cursor.type.startsWith("context") ? null : old;
    out.push([once, next]);
    // Beside each other, a change's two sides are said of under both, whichever ends first, though
    // the cursor tells it of a side whose last line is in the last row alone: see below.
    const beside = diffStyle === "split" && cursor.type === "change";
    const open = [
      !beside && cursor.hasDeletion && cursor.deletionNoEOFCR,
      !beside && cursor.hasAddition && cursor.additionNoEOFCR,
    ] as const;
    if (open[0] || open[1]) out.push(["open", ...open]);
    if (cursor.collapsedAfter > 0) out.push(["gap", cursor.collapsedAfter]);
  }
  // As pierre draws it, which diff-stand-in.test.tsx reads.
  const hunk = diff.hunks.at(-1);
  const end = hunk?.hunkContent.at(-1);
  if (diffStyle === "split" && hunk && end?.type === "change") {
    const old = end.deletions > 0 && hunk.noEOFCRDeletions;
    const next = end.additions > 0 && hunk.noEOFCRAdditions;
    if (old || next) out.push(["open", old, next]);
  }
  return out;
}

/** An outline's rows, in the same terms. */
export function outlinedRows(
  rows: readonly OutlineRow[],
  diffStyle: DiffStyle,
): Seen[] {
  if (diffStyle === "unified")
    return rows.map((row): Seen => {
      if (row.kind === "gap") return ["gap", row.lines];
      if (row.kind === "no-newline")
        return ["open", row.of !== "addition", row.of !== "deletion"];
      const line: Side = [row.number, row.text];
      return row.kind === "deletion" ? [line, null] : [null, line];
    });
  const side = (each: { number: number; text: string } | undefined): Side =>
    each === undefined ? null : [each.number, each.text];
  return splitRows(rows).map((row): Seen => {
    if (row.kind === "gap") return ["gap", row.lines];
    if (row.kind === "no-newline") return ["open", row.old, row.next];
    return [side(row.old), side(row.next)];
  });
}

/** Numbers under `below`, the same ones on every run. */
export function dice(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

const WORDS = ["return", "const", "retryOnce(", "await", "task", "{", "}", "="];

/** Code of few enough words that its lines are often alike, near enough alike, or the same. */
export function randomCode(roll: (below: number) => number, count: number) {
  return Array.from(
    { length: count },
    () =>
      `${"  ".repeat(roll(3))}${Array.from({ length: roll(5) }, () => WORDS[roll(WORDS.length)]).join(" ")}`,
  );
}

/** `lines` as a hand would edit them: some gone, some changed by a word, some put in. */
export function randomEdit(
  roll: (below: number) => number,
  lines: readonly string[],
): string[] {
  const out: string[] = [];
  for (let at = 0; at < lines.length; at++) {
    if (roll(6) > 0) {
      out.push(lines[at]);
      continue;
    }
    const gone = roll(5);
    const kept = lines.slice(at, at + gone);
    out.push(...randomCode(roll, roll(4)));
    out.push(
      ...kept
        .filter(() => roll(4) > 0)
        .map((line) => `${line} ${WORDS[roll(8)]}`),
    );
    out.push(...randomCode(roll, roll(3)));
    at += gone;
  }
  return out;
}
