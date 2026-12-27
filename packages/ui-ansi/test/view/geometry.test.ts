import { cellWidth } from "@orz/ui/lib/cell-width";
import { describe, expect, it, vi } from "vitest";

import { parseAnsi } from "../../src/parse/parser.ts";
import {
  buildRowIndex,
  columnsFor,
  hangCells,
  lineAtRow,
  lineIdAt,
  splitRows,
  VIRTUALIZE_ABOVE,
} from "../../src/view/geometry.ts";

// A plain count, as a spy keeps each of the millions of calls a long line takes.
const asked = vi.hoisted(() => ({ widths: 0 }));

vi.mock("@orz/ui/lib/cell-width", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@orz/ui/lib/cell-width")>();
  return {
    ...actual,
    cellWidth: (cp: number) => {
      asked.widths++;
      return actual.cellWidth(cp);
    },
  };
});

function line(text: string) {
  let cells = 0;
  for (const char of text) cells += cellWidth(char.codePointAt(0) as number);
  return { text, cells };
}

/** The text of each row of `text` at `cols`. */
const rowsOf = (text: string, cols: number) =>
  splitRows(line(text), cols).map(([from, to]) => text.slice(from, to));

describe("columnsFor", () => {
  it("floors the width to whole cells", () => {
    expect(columnsFor(800, 8)).toBe(100);
    expect(columnsFor(807.9, 8)).toBe(100);
    expect(columnsFor(800, 7.5)).toBe(106);
  });

  it("keeps at least 20 columns", () => {
    expect(columnsFor(100, 8)).toBe(20);
    expect(columnsFor(0, 8)).toBe(20);
    expect(columnsFor(800, 0)).toBe(20);
  });
});

describe("hangCells", () => {
  it("is two past the line's own indentation", () => {
    expect(hangCells("no indentation", 40)).toBe(2);
    expect(hangCells("    at load", 40)).toBe(6);
    expect(hangCells("", 40)).toBe(2);
  });

  it("is half the width at most", () => {
    expect(hangCells(`${" ".repeat(18)}deep`, 40)).toBe(20);
    expect(hangCells(`${" ".repeat(19)}deep`, 40)).toBe(20);
    expect(hangCells(`${" ".repeat(60)}deep`, 41)).toBe(20);
  });
});

describe("splitRows", () => {
  it("yields one empty row for an empty line", () => {
    expect(splitRows(line(""), 20)).toEqual([[0, 0, 0]]);
  });

  it("breaks after the last space that fits, the rows after the first two cells in", () => {
    expect(rowsOf("the deploy failed on host-one today", 20)).toEqual([
      "the deploy failed ",
      "on host-one today",
    ]);
    expect(splitRows(line("ab cd ef gh"), 6)).toEqual([
      [0, 6, 0],
      [6, 9, 6],
      [9, 11, 9],
    ]);
  });

  it("cuts a word longer than a row at the edge", () => {
    expect(splitRows(line("abcdefgh"), 4)).toEqual([
      [0, 4, 0],
      [4, 6, 4],
      [6, 8, 6],
    ]);
    // From the row it starts, which the space before it ends.
    expect(rowsOf(`id ${"x".repeat(30)}`, 20)).toEqual([
      "id ",
      "x".repeat(18),
      "x".repeat(12),
    ]);
  });

  it("does not break in the line's own indentation", () => {
    expect(rowsOf(`    ${"x".repeat(30)}`, 20)).toEqual([
      `    ${"x".repeat(16)}`,
      "x".repeat(14),
    ]);
  });

  it("hangs past the indentation, half the width at most", () => {
    // 4 cells of indentation: the rows after the first hold 20 - 6.
    expect(rowsOf(`    at ${"y".repeat(40)}`, 20)).toEqual([
      "    at ",
      "y".repeat(14),
      "y".repeat(14),
      "y".repeat(12),
    ]);
    expect(rowsOf(`${" ".repeat(16)}${"y".repeat(24)}`, 20)).toEqual([
      `${" ".repeat(16)}yyyy`,
      "y".repeat(10),
      "y".repeat(10),
    ]);
  });

  it("breaks a run of spaces at the edge, and leaves what is over with the word after it", () => {
    expect(rowsOf(`ab${" ".repeat(8)}cd`, 6)).toEqual(["ab    ", "    ", "cd"]);
    // Six of the nine spaces start the second row, and the word stays with them.
    expect(
      rowsOf(`${"a".repeat(17)}${" ".repeat(9)}${"b".repeat(16)}`, 20),
    ).toEqual([`${"a".repeat(17)}   `, `      ${"b".repeat(12)}`, "bbbb"]);
  });

  it("takes a space that ends on the edge, and not one past it", () => {
    expect(rowsOf("abcd efgh", 5)).toEqual(["abcd ", "efg", "h"]);
    expect(rowsOf("ab cde fgh", 6)).toEqual(["ab ", "cde ", "fgh"]);
  });

  it("leaves the space after a word that fills a row at that row's end, where it does not show", () => {
    expect(rowsOf(`${"a".repeat(20)} b c`, 20)).toEqual([
      `${"a".repeat(20)} `,
      "b c",
    ]);
    expect(rowsOf(`at ${"a".repeat(18)} by ${"b".repeat(16)}`, 20)).toEqual([
      "at ",
      `${"a".repeat(18)} `,
      "by ",
      "b".repeat(16),
    ]);
    // The line's last, it starts no row of its own.
    expect(rowsOf(`${"a".repeat(20)} `, 20)).toEqual([`${"a".repeat(20)} `]);
    expect(rowsOf(`${"部".repeat(10)} `, 20)).toEqual([`${"部".repeat(10)} `]);
    // Character by character, too: 20 cells, then 18.
    expect(rowsOf(`${"部".repeat(10)} 请${"检".repeat(8)} b`, 20)).toEqual([
      `${"部".repeat(10)} `,
      `请${"检".repeat(8)} `,
      "b",
    ]);
  });

  it("breaks Chinese at the edge and at a space, each character whole", () => {
    // Rows of 20 cells, then of 18.
    expect(rowsOf("部署失败了 请检查一下数据库的连接 再试", 20)).toEqual([
      "部署失败了 ",
      "请检查一下数据库的",
      "连接 再试",
    ]);
  });

  it("moves a wide character that would straddle the cut to the next row", () => {
    // "abc" + 中 needs 5 cells; at 4 columns 中 starts row two.
    expect(splitRows(line("abc中d"), 4)).toEqual([
      [0, 3, 0],
      [3, 4, 3],
      [4, 5, 5],
    ]);
  });

  it("keeps a wide character that ends exactly at the cut", () => {
    expect(splitRows(line("ab中c"), 4)).toEqual([
      [0, 3, 0],
      [3, 4, 4],
    ]);
  });

  it("counts a surrogate pair as one code point", () => {
    // U+1F600 is wide and two UTF-16 units long.
    expect(splitRows(line("ab\u{1F600}\u{1F600}"), 4)).toEqual([
      [0, 4, 0],
      [4, 6, 4],
    ]);
  });

  it("keeps a zero-width code point with the character before it", () => {
    // U+0301 combines with the "d" that fills the first row.
    expect(splitRows(line("abcd\u0301e"), 4)).toEqual([
      [0, 5, 0],
      [5, 6, 4],
    ]);
    // With the space a row ends on, too.
    expect(splitRows(line("ab \u0301cde"), 4)).toEqual([
      [0, 4, 0],
      [4, 6, 3],
      [6, 7, 5],
    ]);
  });

  it("keeps a zero-width code point with a pushed wide character", () => {
    expect(splitRows(line("abc中\u0301"), 4)).toEqual([
      [0, 3, 0],
      [3, 5, 3],
    ]);
  });

  it("keeps a leading zero-width code point on the first row", () => {
    expect(splitRows(line("\u0301abcde"), 4)).toEqual([
      [0, 5, 0],
      [5, 6, 4],
    ]);
  });

  it("never splits a surrogate pair at a cut", () => {
    expect(splitRows(line("abc\u{1F600}"), 4)).toEqual([
      [0, 3, 0],
      [3, 5, 3],
    ]);
  });

  it.each([
    ["mixed", "ab中\u{1F600}e\u0301".repeat(500_000)],
    ["with no space", "x".repeat(3 << 20)],
    ["with no space, and a combining mark", `${"x".repeat(3 << 20)}\u0301`],
    ["of spaces", " ".repeat(3 << 20)],
  ])("splits a 3 MiB line %s quickly", (_, text) => {
    const big = line(text);
    // This thread's CPU time: a loaded machine stretches the wall clock, not the work.
    const start = process.threadCpuUsage();
    const rows = splitRows(big, 80);
    const { user, system } = process.threadCpuUsage(start);
    expect((user + system) / 1000).toBeLessThan(2000);
    expect(rows.at(-1)?.[1]).toBe(big.text.length);
  });

  it("puts a lone wide character on its own row when cols is too narrow", () => {
    expect(splitRows(line("中中"), 1)).toEqual([
      [0, 1, 0],
      [1, 2, 2],
    ]);
  });
});

describe("buildRowIndex", () => {
  it("is one row per line without wrap", () => {
    const lines = [line("a".repeat(100)), line(""), line("中".repeat(50))];
    expect([...buildRowIndex(lines, null)]).toEqual([0, 1, 2, 3]);
  });

  it("is a prefix sum of rows per line", () => {
    const lines = [
      line("a".repeat(20)),
      line("a".repeat(21)),
      line(""),
      line("a".repeat(41)),
    ];
    // The rows after a line's first hold 18.
    expect([...buildRowIndex(lines, 20)]).toEqual([0, 1, 3, 4, 7]);
  });

  it("counts the extra row a pushed wide character adds", () => {
    // 38 cells fill a row of 20 and one of 18 only if no cut is wasted; 中 leaves cell 20 empty.
    const pushed = line(`${"a".repeat(19)}中${"b".repeat(17)}`);
    expect(pushed.cells).toBe(38);
    expect(splitRows(pushed, 20)).toEqual([
      [0, 19, 0],
      [19, 36, 19],
      [36, 37, 37],
    ]);
    expect([...buildRowIndex([pushed, line("x")], 20)]).toEqual([0, 3, 4]);
  });

  it("agrees with splitRows on mixed lines", () => {
    const lines = [
      line(""),
      line("a".repeat(57)),
      line(`${"a".repeat(19)}中`.repeat(5)),
      line("中".repeat(31)),
      line(`ab\u0301${"\u{1F600}".repeat(15)}`),
      line("e\u0301".repeat(45)),
    ];
    const index = buildRowIndex(lines, 20);
    lines.forEach((l, i) => {
      expect(index[i + 1] - index[i]).toBe(splitRows(l, 20).length);
    });
  });

  it("has no wide code point below U+1100, which its fast path assumes", () => {
    const wide: number[] = [];
    for (let cp = 0; cp < 0x1100; cp++) if (cellWidth(cp) === 2) wide.push(cp);
    expect(wide).toEqual([]);
  });

  it("agrees with splitRows on random mixed text at every column count", () => {
    const pieces = [
      "a",
      "bcd",
      " ",
      "中",
      "\u{1F600}",
      "\u0301",
      "\u200d",
      "é",
    ];
    let seed = 7;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const lines = Array.from({ length: 400 }, () => {
      let text = "";
      const n = Math.floor(random() * 90);
      for (let i = 0; i < n; i++)
        text += pieces[Math.floor(random() * pieces.length)];
      return line(text);
    });
    for (const cols of [20, 21, 23, 40]) {
      const index = buildRowIndex(lines, cols);
      lines.forEach((l, i) => {
        const rows = splitRows(l, cols);
        expect(index[i + 1] - index[i]).toBe(rows.length);
        expect(rows.map(([from, to]) => l.text.slice(from, to)).join("")).toBe(
          l.text,
        );
        rows.forEach(([from, to], k) => {
          const most = k === 0 ? cols : cols - hangCells(l.text, cols);
          const text = l.text.slice(from, to);
          expect(line(text).cells).toBeLessThanOrEqual(
            text.endsWith(" ") ? most + 1 : most,
          );
          expect(to > from || l.text === "").toBe(true);
        });
      });
    }
  });

  it("finds every row's line from its own index", () => {
    const lines = [
      line("a".repeat(45)),
      line(""),
      line(`${"a".repeat(19)}中b`),
      line("x"),
    ];
    const index = buildRowIndex(lines, 20);
    for (let i = 0; i < lines.length; i++) {
      for (let row = index[i]; row < index[i + 1]; row++) {
        expect(lineAtRow(index, row)).toBe(i);
      }
    }
  });

  it("extends an index over a prefix to the same result", () => {
    const lines = Array.from({ length: 300 }, (_, i) =>
      line(i % 3 ? "a".repeat(i % 70) : `${"a".repeat(19)}中`.repeat(3)),
    );
    for (const cols of [null, 20, 33]) {
      let index = buildRowIndex(lines.slice(0, 1), cols);
      for (const n of [1, 2, 50, 51, 200, 300]) {
        const prev = index;
        const prevCopy = [...prev];
        index = buildRowIndex(lines.slice(0, n), cols, prev);
        expect([...index]).toEqual([...buildRowIndex(lines.slice(0, n), cols)]);
        // The earlier index still reads as it did.
        expect([...prev]).toEqual(prevCopy);
      }
    }
  });

  it("sums rows over the shown lines only", () => {
    const lines = [
      line("a".repeat(45)),
      line("hidden"),
      line(`${"a".repeat(19)}中b`),
      line(""),
      line("a".repeat(21)),
    ];
    const shown = Uint32Array.from([0, 2, 4]);
    expect([...buildRowIndex(lines, 20, undefined, shown)]).toEqual([
      0, 3, 5, 7,
    ]);
    expect([...buildRowIndex(lines, null, undefined, shown)]).toEqual([
      0, 1, 2, 3,
    ]);
    expect([
      ...buildRowIndex(lines, 20, undefined, new Uint32Array(0)),
    ]).toEqual([0]);
  });

  it("over every line, equals the index without a shown list", () => {
    const lines = Array.from({ length: 50 }, (_, i) => line("a".repeat(i * 3)));
    const all = Uint32Array.from(lines.keys());
    for (const cols of [null, 20]) {
      expect([...buildRowIndex(lines, cols, undefined, all)]).toEqual([
        ...buildRowIndex(lines, cols),
      ]);
    }
  });

  it("extends an index over a prefix of a shown list", () => {
    const lines = Array.from({ length: 600 }, (_, i) =>
      line(i % 4 ? "a".repeat(i % 90) : `${"a".repeat(19)}中`.repeat(3)),
    );
    const shown = Uint32Array.from(
      Array.from(lines.keys()).filter((i) => i % 3 !== 1),
    );
    for (const cols of [null, 20, 33]) {
      let index = buildRowIndex(lines, cols, undefined, shown.subarray(0, 1));
      for (const n of [1, 2, 50, 51, 200, shown.length]) {
        const prev = index;
        const prevCopy = [...prev];
        const part = shown.subarray(0, n);
        index = buildRowIndex(lines, cols, prev, part);
        expect([...index]).toEqual([
          ...buildRowIndex(lines, cols, undefined, part),
        ]);
        expect([...prev]).toEqual(prevCopy);
      }
    }
  });

  it("is empty but for the total when there are no lines", () => {
    expect([...buildRowIndex([], 20)]).toEqual([0]);
  });

  it("indexes a million lines", () => {
    const long = line("x".repeat(130));
    const lines = Array.from({ length: 1_000_000 }, (_, i) =>
      i % 10 ? line("short") : long,
    );
    const index = buildRowIndex(lines, 80);
    expect(index[lines.length]).toBe(1_100_000);
  });

  // Asking each character's width makes a million lines several times slower. The calls tell
  // the two ways apart without a clock, which under load measures the machine rather than the
  // code.
  it("asks no character's width in a line that takes a cell for each", () => {
    const narrow = line(`é ${"x".repeat(60)} `.repeat(4));
    const marked = line(`e\u0301 ${"x".repeat(60)} `.repeat(4));
    asked.widths = 0;
    expect([...buildRowIndex([narrow], 80)]).toEqual([0, 4]);
    expect(asked.widths).toBe(0);
    // A mark takes none, so its line is not one of them, though nothing in it is wide.
    expect([...buildRowIndex([marked], 80)]).toEqual([0, 4]);
    expect(asked.widths).toBeGreaterThan(0);
  });
});

describe("lineAtRow", () => {
  // Rows: line 0 is 0, line 1 is 1–2, line 2 is 3, line 3 is 4–6.
  const index = Uint32Array.from([0, 1, 3, 4, 7]);

  it("finds the line at each line's first and last row", () => {
    expect(lineAtRow(index, 0)).toBe(0);
    expect(lineAtRow(index, 1)).toBe(1);
    expect(lineAtRow(index, 2)).toBe(1);
    expect(lineAtRow(index, 3)).toBe(2);
    expect(lineAtRow(index, 4)).toBe(3);
    expect(lineAtRow(index, 6)).toBe(3);
  });

  it("clamps rows outside the index", () => {
    expect(lineAtRow(index, -5)).toBe(0);
    expect(lineAtRow(index, 7)).toBe(3);
    expect(lineAtRow(index, 1e9)).toBe(3);
  });

  it("returns 0 for an empty index", () => {
    expect(lineAtRow(Uint32Array.from([0]), 3)).toBe(0);
  });
});

describe("lineIdAt", () => {
  it("is the position itself when every line is shown", () => {
    expect(lineIdAt(null, 0)).toBe(0);
    expect(lineIdAt(null, 41)).toBe(41);
  });

  it("maps a row's position through the shown list at the boundaries", () => {
    const lines = [
      line("a".repeat(45)),
      line("hidden"),
      line("x"),
      line("hidden"),
      line("hidden"),
      line("a".repeat(30)),
    ];
    const shown = Uint32Array.from([0, 2, 5]);
    // Rows: line 0 is 0–2, line 2 is 3, line 5 is 4–5.
    const index = buildRowIndex(lines, 20, undefined, shown);
    expect([...index]).toEqual([0, 3, 4, 6]);
    const at = (row: number) => lineIdAt(shown, lineAtRow(index, row));
    expect([0, 2, 3, 4, 5].map(at)).toEqual([0, 0, 2, 5, 5]);
    expect(at(-1)).toBe(0);
    expect(at(99)).toBe(5);
  });
});

it("virtualises above 5,000 rows", () => {
  expect(VIRTUALIZE_ABOVE).toBe(5000);
});

describe("geometry agrees with the parse", () => {
  const samples = [
    "ab\x1b[10Cx",
    "a\tb",
    "中\x1b[5G文",
    "éx",
    "\x00\x01abc\x7f",
    "a​b",
    "x\x1b[3D中",
    "\u{1F600}a",
    "a\x85b\x90c",
    "abc\x1b[1K",
    "中文\b\bx",
    "abc\x1b[2Dd",
    "中文\x1b[3D\x1b[K",
    "abcdef\x1b[3Gx\x1b[0K",
    "é́x",
    "\x1b[30C中",
  ];

  it("a line's cells are the sum of its code points' widths", () => {
    for (const s of samples) {
      for (const line of parseAnsi(s).lines) {
        let sum = 0;
        for (const ch of line.text) sum += cellWidth(ch.codePointAt(0) ?? 0);
        expect([s, line.text, sum]).toEqual([s, line.text, line.cells]);
      }
    }
  });

  it("the row index counts the rows splitRows makes", () => {
    for (const s of samples) {
      const long = `${s}${"中".repeat(15)}${s}${"y".repeat(9)}${s}`;
      const { lines } = parseAnsi(long);
      for (const cols of [20, 21, 33]) {
        const index = buildRowIndex(lines, cols);
        const split = lines.reduce(
          (n, l) => n + (l.cells <= cols ? 1 : splitRows(l, cols).length),
          0,
        );
        expect([long, cols, index[lines.length]]).toEqual([long, cols, split]);
      }
    }
  });
});
