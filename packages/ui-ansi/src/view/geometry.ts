import { cellWidth as codePointCells } from "@orz/ui/lib/cell-width";
import type { AnsiLine } from "../parse/types.ts";

/** Above this many visual rows the view mounts only the visible ones. */
export const VIRTUALIZE_ABOVE = 5000;

const MIN_COLUMNS = 20;

// U+1100 is the first wide code point, and supplementary code points start
// with a surrogate, so text without these code units has no wide character.
const MAYBE_WIDE = /[\u1100-\uffff]/;

/** The wrap column count for a content width, at least 20. */
export function columnsFor(width: number, cellWidth: number): number {
  const cols = Math.floor(width / cellWidth);
  return Number.isFinite(cols) && cols > MIN_COLUMNS ? cols : MIN_COLUMNS;
}

const SPACE = 32;

/**
 * The cells a line's rows after its first stand in from the text's edge: two past the line's own
 * indentation, half the width at most (`@orz/ui/lib/wrap-hang`).
 */
export function hangCells(text: string, cols: number): number {
  const most = cols >> 1;
  let indent = 0;
  while (indent < most && text.charCodeAt(indent) === SPACE) indent++;
  return Math.min(indent + 2, most);
}

type OnCut = (from: number, to: number, fromCell: number) => void;

/**
 * The row from `from` ends after the last space before `edge`, or at `edge` where it has none. The
 * spaces a row starts with are its line's indentation, or what a run of them left over: a cut there
 * would leave a row of nothing. The space after a word that fills the row stays with it: one cell
 * past the edge, in the view's own padding, where nothing shows, it would else set the next row a
 * cell in.
 */
function cutBefore(text: string, from: number, edge: number): number {
  let word = from;
  while (word < edge && text.charCodeAt(word) === SPACE) word++;
  // Never `lastIndexOf`, which with no space to find reads back to the line's start for each row.
  for (let i = edge - 1; i > word; i--) {
    if (text.charCodeAt(i) === SPACE) return i + 1;
  }
  return word < edge && text.charCodeAt(edge) === SPACE ? edge + 1 : edge;
}

/** `walkRows` for a text whose every character takes one cell. */
function walkEvenRows(text: string, cols: number, onCut: OnCut): void {
  const rest = cols - hangCells(text, cols);
  let from = 0;
  let edge = cols;
  while (edge < text.length) {
    const to = cutBefore(text, from, edge);
    onCut(from, to, from);
    from = to;
    edge = from + rest;
  }
  if (from < text.length || from === 0) onCut(from, text.length, from);
}

function walkRows(
  { text, cells }: Pick<AnsiLine, "text" | "cells">,
  cols: number,
  onCut: OnCut,
): void {
  // The count alone is not enough: a mark, which takes none, makes up for a wide character.
  if (cells === text.length && !MAYBE_WIDE.test(text)) {
    walkEvenRows(text, cols, onCut);
    return;
  }
  const rest = cols - hangCells(text, cols);
  let room = cols;
  let rowStart = 0;
  let rowFromCell = 0;
  let rowCells = 0;
  /** Past the row's last space, or `rowStart` before there is one to cut at. */
  let cut = 0;
  let cutCells = 0;
  let inWord = false;
  let i = 0;
  while (i < text.length) {
    const cp = text.codePointAt(i) as number;
    const w = codePointCells(cp);
    if (w > 0 && rowCells > 0 && rowCells + w > room) {
      if (cut === rowStart) {
        // As `cutBefore` has it.
        const over = cp === SPACE && inWord;
        cut = over ? i + 1 : i;
        cutCells = over ? rowCells + 1 : rowCells;
      }
      const to = cut;
      onCut(rowStart, to, rowFromCell);
      rowFromCell += cutCells;
      // Read again from the cut: what it leaves over may be more than the next row holds.
      i = rowStart = cut = to;
      rowCells = 0;
      inWord = false;
      room = rest;
      continue;
    }
    const next = i + (cp > 0xffff ? 2 : 1);
    rowCells += w;
    if (cp !== SPACE) {
      // A mark on the space goes with it.
      if (w === 0 && cut === i && cut > rowStart) cut = next;
      else inWord = true;
    } else if (inWord) {
      cut = next;
      cutCells = rowCells;
    }
    i = next;
  }
  if (rowStart < text.length || rowStart === 0) {
    onCut(rowStart, text.length, rowFromCell);
  }
}

/**
 * Each visual row of `line` wrapped at `cols`, as `[fromOffset, toOffset,
 * fromCell]` with UTF-16 offsets into `line.text`. A row ends after the last space that fits, or
 * at the edge in a word longer than a row, the space after one that fills it a cell over; the rows
 * after the first are {@link hangCells} narrower.
 * Zero-width code points stay with the character before them; a wide character that would straddle
 * the edge starts the next row.
 */
export function splitRows(
  line: Pick<AnsiLine, "text" | "cells">,
  cols: number,
): Array<[number, number, number]> {
  const rows: Array<[number, number, number]> = [];
  walkRows(line, cols, (from, to, fromCell) => rows.push([from, to, fromCell]));
  return rows;
}

function rowsOf(line: Pick<AnsiLine, "text" | "cells">, cols: number): number {
  let rows = 0;
  walkRows(line, cols, () => rows++);
  return rows;
}

/**
 * The first visual row of each line, then the total row count at index
 * `lines.length`. `cols` of `null` means no wrap: one row per line. `prev`, an
 * index built with the same `cols` over a prefix of `lines`, is extended
 * rather than rebuilt. With `shown`, the index runs over `lines[shown[i]]`
 * only, and `prev` must cover a prefix of `shown`.
 */
export function buildRowIndex(
  lines: readonly Pick<AnsiLine, "text" | "cells">[],
  cols: number | null,
  prev?: Uint32Array,
  shown?: Uint32Array | null,
): Uint32Array {
  const n = shown ? shown.length : lines.length;
  let start = 0;
  let index: Uint32Array;
  if (prev && prev.length > 0 && prev.length <= n + 1) {
    start = prev.length - 1;
    // A streamed log extends its index on every publish; spare capacity
    // keeps that from copying the whole index each time.
    if (prev.byteOffset === 0 && prev.buffer.byteLength >= (n + 1) * 4) {
      index = new Uint32Array(prev.buffer, 0, n + 1);
    } else {
      const grown = new Uint32Array(Math.max(n + 1, 2 * prev.length));
      grown.set(prev);
      index = grown.subarray(0, n + 1);
    }
  } else {
    index = new Uint32Array(n + 1);
  }
  if (cols === null) {
    for (let i = start; i <= n; i++) index[i] = i;
    return index;
  }
  let row = index[start];
  for (let i = start; i < n; i++) {
    index[i] = row;
    const line = lines[shown ? shown[i] : i];
    row += line.cells <= cols ? 1 : rowsOf(line, cols);
  }
  index[n] = row;
  return index;
}

/** The line holding visual `row`, clamped to the index's lines. */
export function lineAtRow(index: Uint32Array, row: number): number {
  const last = index.length - 2;
  if (last < 0) return 0;
  let lo = 0;
  let hi = last;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (index[mid] <= row) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** The line id at `pos` in a shown list, or `pos` itself when all are shown. */
export function lineIdAt(shown: Uint32Array | null, pos: number): number {
  return shown ? shown[pos] : pos;
}
