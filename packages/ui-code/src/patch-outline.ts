// What a patch will be drawn as, read off its text at once. pierre parses a patch too, but in a
// chunk that arrives after the page has been drawn, and never on a server; what stands in for the
// drawn diffs until then has to be as tall as they are, row for row. The reading is pierre's,
// strict as `parsePatch` asks it to be: `patch-outline.test.ts` holds the two together.
import { type ChangedLine, putChange } from "./change-rows.ts";

export type OutlineRow =
  | {
      kind: "context" | "addition" | "deletion";
      /** The line's number on the side the row is numbered by: the new one, or a deletion's old. */
      number: number;
      text: string;
      /** It starts a change of its own right under another, whose lines it is not set beside. */
      apart?: true;
    }
  /** Lines between two hunks, or before the first, that the patch leaves out. */
  | { kind: "gap"; lines: number }
  /** The last line of a side has no newline after it. */
  | { kind: "no-newline"; of: "context" | "addition" | "deletion" };

export interface OutlineFile {
  name: string;
  prevName?: string;
  plus: number;
  minus: number;
  rows: OutlineRow[];
  /** The number of the last line its hunks reach, on the side where it is higher. */
  last: number;
}

export interface OutlinePatch {
  /** The text before the first file: the commit it came from, if it says one. */
  preamble?: string;
  files: OutlineFile[];
}

const COMMIT = /(?=^From [a-f0-9]+ .+$)/m;
const GIT_FILE = /(?=^diff --git)/m;
const GIT_NAMES =
  /^diff --git ("a\/(?:[^"\\]|\\.)*"|a\/.+?) ("b\/(?:[^"\\]|\\.)*"|b\/.+?)$/;
const NAME_LINE = /^(---|\+\+\+)[ \t]+([^\t\r\n]+)/;
const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

/** The patches in `text`, or null when it is not one that `parsePatch` takes. */
export function outlinePatch(text: string): OutlinePatch[] | null {
  const patches: OutlinePatch[] = [];
  for (const part of text.split(COMMIT)) {
    const patch = GIT_FILE.test(part) ? gitPatch(part) : plainPatch(part);
    if (patch === null) return null;
    patches.push(patch);
  }
  return patches.some(({ files }) => files.length > 0) ? patches : null;
}

function gitPatch(text: string): OutlinePatch | null {
  const patch: OutlinePatch = { files: [] };
  for (const part of text.split(GIT_FILE)) {
    if (!part.startsWith("diff --git")) {
      patch.preamble = part;
      continue;
    }
    const lines = linesOf(part);
    const names = GIT_NAMES.exec(lines[0].trim());
    if (names === null) return null;
    let prevName = nameOf(names[1], true);
    let name = nameOf(names[2], true);
    let renamed = false;
    let at = 1;
    for (; at < lines.length && !lines[at].startsWith("@@ "); at++) {
      const line = lines[at];
      const from = /^(?:rename|copy) from (.*)/.exec(line);
      const to = /^(?:rename|copy) to (.*)/.exec(line);
      const named = NAME_LINE.exec(line);
      if (line.startsWith("similarity index")) renamed = true;
      if (from !== null) prevName = nameOf(from[1]);
      else if (to !== null) name = nameOf(to[1]);
      else if (named !== null && named[2].trim() !== "/dev/null") {
        if (named[1] === "---") prevName = nameOf(named[2], true);
        name = nameOf(named[2], true);
      }
    }
    const file = hunksOf(lines, at);
    if (file === null) return null;
    patch.files.push({
      name,
      ...(renamed && prevName !== name ? { prevName } : {}),
      ...file,
    });
  }
  return patch;
}

/** A patch `diff -u` wrote, whose files are told apart by their two name lines alone. */
function plainPatch(text: string): OutlinePatch | null {
  const patch: OutlinePatch = { files: [] };
  const lines = linesOf(text);
  const names = (at: number) => {
    const old = NAME_LINE.exec(lines[at] ?? "");
    const next = NAME_LINE.exec(lines[at + 1] ?? "");
    return old?.[1] === "---" && next?.[1] === "+++" ? [old[2], next[2]] : null;
  };
  let at = 0;
  while (at < lines.length && names(at) === null) at++;
  if (at > 0) patch.preamble = lines.slice(0, at).join("");
  while (at < lines.length) {
    const [old, next] = names(at) as string[];
    const start = at + 2;
    // To the next file's names, which a removed `-- x` over an added `++ y` only looks like.
    let old_ = 0;
    let next_ = 0;
    for (at = start; at < lines.length; at++) {
      const line = lines[at];
      if (old_ <= 0 && next_ <= 0) {
        if (names(at) !== null) break;
        const hunk = HUNK.exec(line);
        if (hunk !== null) {
          old_ = Number(hunk[2] ?? 1);
          next_ = Number(hunk[4] ?? 1);
        }
        continue;
      }
      if (line[0] === " " || line[0] === "-") old_--;
      if (line[0] === " " || line[0] === "+") next_--;
    }
    const own = lines.slice(start, at);
    const first = own.findIndex((line) => line.startsWith("@@ "));
    // Named and then nothing: what a pair of `---` and `+++` lines in prose is.
    if (first === -1) return null;
    const file = hunksOf(own, first);
    if (file === null) return null;
    const prevName = nameOf(old);
    const name = next.trim() === "/dev/null" ? prevName : nameOf(next);
    patch.files.push({
      name,
      ...(old.trim() !== "/dev/null" && prevName !== name ? { prevName } : {}),
      ...file,
    });
  }
  return patch;
}

/** The rows of a file whose first hunk is at `at`, or null when a hunk's counts do not add up. */
function hunksOf(
  lines: string[],
  at: number,
): Pick<OutlineFile, "rows" | "plus" | "minus" | "last"> | null {
  const rows: OutlineRow[] = [];
  let plus = 0;
  let minus = 0;
  let end = 0;
  let lastLine = 0;
  let i = at;
  while (i < lines.length) {
    const hunk = HUNK.exec(lines[i]);
    if (hunk === null) return null;
    const oldCount = Number(hunk[2] ?? 1);
    const newCount = Number(hunk[4] ?? 1);
    // A side with no lines names the one before it.
    const before = (start: string, count: number) =>
      Number(start) - (count === 0 ? 0 : 1);
    let old = before(hunk[1], oldCount);
    let next = before(hunk[3], newCount);
    const [oldEnd, newEnd] = [old + oldCount, next + newCount];
    if (next > end) rows.push({ kind: "gap", lines: next - end });
    end = newEnd;
    lastLine = Math.max(oldEnd, newEnd);
    let last: "context" | "addition" | "deletion" | undefined;
    let removed: ChangedLine[] = [];
    let added: ChangedLine[] = [];
    // The sides said to end in no newline: said of the hunk, wherever in it the line stands.
    const open = { removed: false, added: false };
    for (i++; i < lines.length && !lines[i].startsWith("@@ "); i++) {
      const line = lines[i];
      const full = old >= oldEnd && next >= newEnd;
      if (line[0] === "\\") {
        if (last !== undefined && last !== "addition") open.removed = true;
        if (last !== undefined && last !== "deletion") open.added = true;
        continue;
      }
      const body = line[0] === " " || line[0] === "+" || line[0] === "-";
      if (full) {
        // What follows the last hunk, the `-- ` over git's version, is not of the file.
        if (!body || /^--[ \t\r\n]*$/.test(line)) {
          i = nextHunk(lines, i);
          break;
        }
        return null;
      }
      // An empty line some tool stripped the leading space of.
      if (!body) {
        if (line.trim() === "" && nextHunk(lines, i) === lines.length) break;
        return null;
      }
      const text = line.slice(1).replace(/\r?\n$/, "");
      if (line[0] === "+") {
        last = "addition";
        plus++;
        next++;
        added.push({ number: next, text });
      } else if (line[0] === "-") {
        last = "deletion";
        minus++;
        old++;
        removed.push({ number: old, text });
      } else {
        putChange(rows, removed, added);
        removed = [];
        added = [];
        last = "context";
        old++;
        next++;
        rows.push({ kind: last, number: next, text });
      }
      if (old > oldEnd || next > newEnd) return null;
    }
    if (old !== oldEnd || next !== newEnd) return null;
    if (last !== "context") putChange(rows, removed, added, { open });
    else if (open.removed || open.added)
      rows.push({ kind: "no-newline", of: "context" });
  }
  return { rows, plus, minus, last: lastLine };
}

function nextHunk(lines: string[], from: number): number {
  let at = from;
  while (at < lines.length && !lines[at].startsWith("@@ ")) at++;
  return at;
}

/** `text` as lines, each with the newline that ends it. */
function linesOf(text: string): string[] {
  return text.split(/(?<=\n)/);
}

const ESCAPES: Record<string, string> = {
  a: "\x07",
  b: "\b",
  t: "\t",
  n: "\n",
  v: "\v",
  f: "\f",
  r: "\r",
};

/** A name as a header line writes it: git quotes one with anything past ASCII, byte by byte. */
function nameOf(written: string, prefixed = false): string {
  let name = written.trim();
  if (name.startsWith('"')) {
    name = name
      .slice(1, -1)
      .replace(/(?:\\[0-3][0-7]{2})+/g, (bytes) =>
        new TextDecoder().decode(
          Uint8Array.from(bytes.slice(1).split("\\"), (byte) =>
            Number.parseInt(byte, 8),
          ),
        ),
      )
      .replace(/\\(.)/g, (_, escaped) => ESCAPES[escaped] ?? escaped);
  }
  return prefixed && /^[ab]\//.test(name) ? name.slice(2) : name;
}
