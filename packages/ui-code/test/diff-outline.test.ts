// @vitest-environment node
import { DiffRowCursor, parseDiffFromFile, processFile } from "@pierre/diffs";
import { describe, expect, it } from "vitest";
import { wholeFileDiff } from "../src/bounded-diff.tsx";
import { compare, outlineDiff, splitRows } from "../src/diff-outline.ts";
import { MAX_EDITS } from "../src/edit-path.ts";

const lines = (count: number, word = "line") =>
  Array.from({ length: count }, (_, i) => `${word} ${i + 1}\n`);
const text = (...parts: (string | string[])[]) => parts.flat().join("");

/** What pierre walks for a diff, a row each: its number and text on each side, a gap, a missing newline. */
function pierre(
  before: string | null,
  after: string | null,
  diffStyle: "unified" | "split",
  { whole = false, context }: { whole?: boolean; context?: number } = {},
) {
  const file = (contents: string | null) =>
    contents === null ? null : { name: "a.txt", contents };
  const [oldFile, newFile] = [file(before), file(after)];
  const far = compare(before, after).far && oldFile && newFile;
  const diff = far
    ? wholeFileDiff({ processFile }, oldFile, newFile, context)
    : parseDiffFromFile(oldFile as never, newFile as never, {
        preferredDiffLib: "@pierre/patches",
        ...(context === undefined ? {} : { context }),
      });
  if (diff === undefined) throw new Error("no diff");
  const cursor = new DiffRowCursor({
    diff,
    diffStyle,
    expandedHunks: whole ? true : undefined,
  });
  const read = (line: string) => line.replace(/\r?\n$/, "");
  const out: unknown[] = [];
  while (cursor.next()) {
    if (cursor.collapsedBefore > 0) out.push(["gap", cursor.collapsedBefore]);
    const old = cursor.hasDeletion && [
      cursor.deletionLineNumber,
      read(diff.deletionLines[cursor.deletionLineIndex]),
    ];
    const next = cursor.hasAddition && [
      cursor.additionLineNumber,
      read(diff.additionLines[cursor.additionLineIndex]),
    ];
    const context = cursor.type.startsWith("context");
    if (diffStyle === "unified") out.push(context ? next : old || next);
    else out.push([old || null, next || null]);
    const open = [
      cursor.hasDeletion && cursor.deletionNoEOFCR,
      cursor.hasAddition && cursor.additionNoEOFCR,
    ];
    if (open[0] || open[1])
      out.push(diffStyle === "unified" ? "open" : ["open", ...open]);
    if (cursor.collapsedAfter > 0) out.push(["gap", cursor.collapsedAfter]);
  }
  return out;
}

const ours = (
  before: string | null,
  after: string | null,
  options: { whole?: boolean; context?: number } = {},
) =>
  outlineDiff(before ?? "", after ?? "", compare(before, after).path, options)
    .rows;

const PAIRS: Record<string, [string | null, string | null]> = {
  "a line changed": [
    text(lines(3)),
    text(lines(1), "new\n", lines(3).slice(2)),
  ],
  "changes far apart": [
    text(lines(60)),
    text("first\n", lines(60).slice(1, 40), "mid\n", lines(60).slice(40)),
  ],
  // Eight lines between two changes are drawn, nine leave a gap of one, which is drawn as well.
  "changes eight lines apart": [
    text(lines(20)),
    text(lines(4), "a\n", lines(20).slice(5, 13), "b\n", lines(20).slice(14)),
  ],
  "changes nine lines apart": [
    text(lines(20)),
    text(lines(4), "a\n", lines(20).slice(5, 14), "b\n", lines(20).slice(15)),
  ],
  "changes ten lines apart": [
    text(lines(24)),
    text(lines(4), "a\n", lines(24).slice(5, 15), "b\n", lines(24).slice(16)),
  ],
  "more added than went": [
    text(lines(4)),
    text(lines(1), lines(3, "new"), lines(4).slice(2)),
  ],
  "more gone than came": [text(lines(9)), text("one\n", lines(9).slice(6))],
  "lines moved about": [
    text(lines(12)),
    text(lines(12).slice(6), "new\n", lines(12).slice(0, 5)),
  ],
  "no newline at the end of either": ["a\nb\nc", "a\nb\nd"],
  "a newline put at the end": ["a\nb", "a\nb\n"],
  "no newline after a line that stays": ["a\nb", "x\nb"],
  "no newline after the shorter side": ["a\nb", "a\nb1\nb2\nb3"],
  "CRLF lines": ["a\r\nb\r\n", "a\r\nc\r\n"],
  "an empty text": ["", text(lines(3))],
  "a new file": [null, text(lines(3))],
  "a deleted file": [text(lines(3)), null],
  "too far apart": [
    text(lines(9), lines(MAX_EDITS, "old"), lines(9)),
    text(lines(9), lines(MAX_EDITS, "new"), lines(9)),
  ],
};

describe("a diff's outline", () => {
  describe.each(Object.entries(PAIRS))("of %s", (_, [before, after]) => {
    it.each([
      ["with gaps", {}],
      ["whole", { whole: true }],
      ["with one line around a change", { context: 1 }],
    ])("has pierre's rows, %s", (_, options) => {
      const rows = ours(before, after, options);
      expect(
        rows.map((row) =>
          row.kind === "gap"
            ? ["gap", row.lines]
            : row.kind === "no-newline"
              ? "open"
              : [row.number, row.text],
        ),
      ).toEqual(pierre(before, after, "unified", options));
      const side = (each: { number: number; text: string } | undefined) =>
        each === undefined ? null : [each.number, each.text];
      expect(
        splitRows(rows).map((row) =>
          row.kind === "gap"
            ? ["gap", row.lines]
            : row.kind === "no-newline"
              ? ["open", row.old, row.next]
              : [side(row.old), side(row.next)],
        ),
      ).toEqual(pierre(before, after, "split", options));
    });
  });

  it("has nothing of two texts alike", () => {
    expect(ours("a\nb\n", "a\nb\n")).toEqual([]);
  });

  it("says on which number the last change ends, for the column of numbers", () => {
    const { path } = compare(text(lines(120)), text("x\n", lines(120)));
    expect(
      outlineDiff(text(lines(120)), text("x\n", lines(120)), path, {}).last,
    ).toBe(5);
  });
});
