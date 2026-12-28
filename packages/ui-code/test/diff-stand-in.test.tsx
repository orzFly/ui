// What stands in for a diff beside what pierre draws for it, row for row and side for side, as the reader
// sees the one take the other's place. `diff-outline.test.ts` holds the rows to what pierre walks, over
// many more texts.
import { preloadMultiFileDiff } from "@pierre/diffs/ssr";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DIFF_LIBRARY } from "../src/bounded-diff.tsx";
import { compare } from "../src/diff-outline.ts";
import { DiffStandIn } from "../src/diff-stand-in.tsx";

afterEach(cleanup);

const OPEN = "No newline at end of file";
/** A row of one side: its number and its text, or what is said there; blank beside the other side's. */
type Row = string;
type Style = "split" | "unified";
type Overflow = "wrap" | "scroll";

const file = (contents: string) => ({ name: "a.txt", contents });
const optionsOf = (diffStyle: Style, overflow: Overflow) => ({
  diffStyle,
  overflow,
  disableFileHeader: true,
  parseDiffOptions: DIFF_LIBRARY,
});

/** What pierre draws, a list of rows for each of its columns. */
async function drawn(
  [before, after]: Pair,
  style: Style,
  overflow: Overflow,
): Promise<Row[][]> {
  const { prerenderedHTML } = await preloadMultiFileDiff({
    oldFile: file(before),
    newFile: file(after),
    options: { ...optionsOf(style, overflow), theme: "pierre-dark" },
  });
  const page = new DOMParser().parseFromString(prerenderedHTML, "text/html");
  return [...page.querySelectorAll("[data-content]")].map((column) =>
    [...column.children].flatMap((row): Row[] => {
      if (row.hasAttribute("data-content-buffer"))
        return Array(Number(row.getAttribute("data-buffer-size"))).fill("");
      if (row.hasAttribute("data-no-newline")) return [OPEN];
      const number = row.getAttribute("data-line");
      return number === null ? [] : [`${number} ${row.textContent}`];
    }),
  );
}

/** What stands in for it, in the same terms. */
function standIn(
  [before, after]: Pair,
  style: Style,
  overflow: Overflow,
): Row[][] {
  const { container } = render(
    <DiffStandIn
      oldFile={file(before)}
      newFile={file(after)}
      options={optionsOf(style, overflow)}
      comparison={compare(before, after)}
    />,
  );
  const grids = [
    ...container.querySelectorAll<HTMLElement>(
      '[data-slot="code-block-diff-rows"]',
    ),
  ];
  return grids.flatMap((grid) => {
    // Wrapped, both sides are in one grid of four columns.
    const sides = grid.style.gridTemplateColumns.split("minmax(").length - 1;
    const cells = [...grid.children];
    const columns: Row[][] = Array.from({ length: sides }, () => []);
    for (let at = 0; at < cells.length; at += 2) {
      const [gutter, line] = [cells[at], cells[at + 1]] as [Element, Element];
      const said = line.textContent?.replace(/\n$/, "") ?? "";
      columns[(at / 2) % sides]?.push(
        line.getAttribute("data-slot") === "code-block-diff-end" || said === ""
          ? said
          : `${gutter.textContent} ${said}`,
      );
    }
    return columns;
  });
}

type Pair = readonly [before: string, after: string];
const PAIRS: Record<string, Pair> = {
  "both sides, as long": ["one\ntwo", "one\ndeux"],
  "both sides, the old one shorter": ["one\ntwo", "one\ndeux\ntrois\nquatre"],
  "both sides, the new one shorter": ["one\ntwo\nthree\nfour", "one\ndeux"],
  "the shorter side alone, the old one": ["one\ntwo", "one\ndeux\ntrois\n"],
  "the shorter side alone, the new one": ["one\ntwo\nthree\n", "one\ndeux"],
  "the longer side alone": ["one\ntwo\n", "one\ndeux\ntrois"],
  "both sides, a line put at the end": ["one\ntwo", "one\ntwo\nthree"],
  "both sides, a line gone from the end": ["one\ntwo\nthree", "one\ntwo"],
  "a newline put at the end": ["one\ntwo", "one\ntwo\n"],
  "both sides, under a line that stays": ["zero\none\ntwo", "ZERO\none\ntwo"],
  "a text that is all new": ["", "one\ntwo"],
  "a text that is all gone": ["one\ntwo", ""],
  "neither side": ["one\ntwo\n", "one\ndeux\ntrois\n"],
};

describe("what stands in for a diff, where the file ends in no newline on", () => {
  describe.each(Object.entries(PAIRS))("%s", (_, pair) => {
    it.each([
      ["split", "wrap"],
      ["split", "scroll"],
      ["unified", "wrap"],
    ] as const)("has the rows pierre draws, %s and %s", async (style, over) => {
      const rows = await drawn(pair, style, over);
      expect(rows.flat().some((row) => row !== "")).toBe(true);
      expect(standIn(pair, style, over)).toEqual(rows);
    });
  });
});
