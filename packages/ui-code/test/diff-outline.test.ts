// @vitest-environment node
import { parseDiffFromFile, processFile } from "@pierre/diffs";
import { describe, expect, it } from "vitest";
import { DIFF_LIBRARY, wholeFileDiff } from "../src/bounded-diff.tsx";
import { compare, outlineDiff } from "../src/diff-outline.ts";
import { MAX_EDITS } from "../src/edit-path.ts";
import {
  dice,
  outlinedRows,
  pierreRows,
  randomCode,
  randomEdit,
} from "./pierre-rows.ts";

type Options = NonNullable<Parameters<typeof outlineDiff>[3]>;

const lines = (count: number, word = "line") =>
  Array.from({ length: count }, (_, i) => `${word} ${i + 1}\n`);
const text = (...parts: (string | string[])[]) => parts.flat().join("");

/** What pierre walks for a diff of two texts, compared as the block has it compare them. */
function pierre(
  before: string | null,
  after: string | null,
  diffStyle: "unified" | "split",
  { whole = false, ...parsing }: Options = {},
) {
  const file = (contents: string | null) =>
    contents === null ? null : { name: "a.txt", contents };
  const [oldFile, newFile] = [file(before), file(after)];
  const far = compare(before, after).far && oldFile && newFile;
  const diff = far
    ? wholeFileDiff({ processFile }, oldFile, newFile, parsing.context)
    : parseDiffFromFile(oldFile as never, newFile as never, {
        ...DIFF_LIBRARY,
        ...parsing,
      });
  if (diff === undefined) throw new Error("no diff");
  return pierreRows(diff, diffStyle, whole);
}

const ours = (
  before: string | null,
  after: string | null,
  options: Options = {},
) =>
  outlineDiff(before ?? "", after ?? "", compare(before, after), options).rows;

/** A change whose longer side has a line that belongs with none of the other's before those that do. */
const RETRIED = [
  text(
    "export async function fetchTask(id) {\n",
    "  const response = await fetch(url(id), { headers });\n",
    "  if (!response.ok) {\n",
    "    throw new Error(response.statusText);\n",
    "  }\n",
    "  return parse(await response.json());\n",
    "}\n",
  ),
  text(
    "export async function fetchTask(id) {\n",
    "  return retryOnce(async () => {\n",
    "    const response = await fetch(url(id), { headers, signal });\n",
    "    if (!response.ok) {\n",
    "      throw new HttpError(response.statusText);\n",
    "    }\n",
    "    return parse(await response.json(), id);\n",
    "  });\n",
    "}\n",
  ),
] as const;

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
  "a line put over those it goes round": [RETRIED[0], RETRIED[1]],
  "a line taken from over them": [RETRIED[1], RETRIED[0]],
  "no newline at the end, and lines put over the last": [
    "a\nconst value = first;",
    "a\nimport x;\nconst value = second;",
  ],
  "no newline at the end, and lines put under the last": [
    "a\nconst value = first;",
    "a\nimport x;\nconst value = second;\nlast",
  ],
  "no newline at the end, and lines gone from under the last": [
    "a\nimport x;\nconst value = second;\nlast",
    "a\nconst value = first;",
  ],
  "an empty text": ["", text(lines(3))],
  "a new file": [null, text(lines(3))],
  "a deleted file": [text(lines(3)), null],
  "too far apart": [
    text(lines(9), lines(MAX_EDITS, "old"), lines(9)),
    text(lines(9), lines(MAX_EDITS, "new"), lines(9)),
  ],
  // Near enough in length for pierre to look which lines belong together.
  "too far apart, and a line put over them": [
    text(lines(9), lines(MAX_EDITS / 2, "old"), lines(9)),
    text(lines(9), "new\n", lines(MAX_EDITS / 2, "old it"), lines(9)),
  ],
};

describe("a diff's outline", () => {
  describe.each(Object.entries(PAIRS))("of %s", (_, [before, after]) => {
    it.each([
      ["with gaps", {}],
      ["whole", { whole: true }],
      ["with one line around a change", { context: 1 }],
      ["its lines left as they stand", { disableLineMatching: true }],
    ])("has pierre's rows, %s", (_, options) => {
      const rows = ours(before, after, options);
      for (const style of ["unified", "split"] as const)
        expect(outlinedRows(rows, style), style).toEqual(
          pierre(before, after, style, options),
        );
    });
  });

  it("has pierre's rows of code edited every which way", () => {
    const roll = dice(610);
    for (let run = 0; run < 400; run++) {
      const lines = randomCode(roll, roll(24));
      const written = (each: string[]) =>
        each.join("\n") + (roll(3) === 0 ? "" : "\n");
      const before = written(lines);
      const after = written(randomEdit(roll, lines));
      const rows = ours(before, after);
      for (const style of ["unified", "split"] as const)
        expect(
          outlinedRows(rows, style),
          `run ${run}, ${style}: ${JSON.stringify([before, after])}`,
        ).toEqual(pierre(before, after, style));
    }
  });

  it("has nothing of two texts alike", () => {
    expect(ours("a\nb\n", "a\nb\n")).toEqual([]);
  });

  it("says on which number the last change ends, for the column of numbers", () => {
    const [before, after] = [text(lines(120)), text("x\n", lines(120))];
    expect(outlineDiff(before, after, compare(before, after), {}).last).toBe(5);
  });
});
