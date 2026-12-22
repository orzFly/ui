import { parsePatchFiles } from "@pierre/diffs";
import { describe, expect, it } from "vitest";
import { type OutlineFile, outlinePatch } from "../src/patch-outline.ts";

const file = (name: string, hunks: string) =>
  `diff --git a/${name} b/${name}\nindex 1111111..2222222 100644\n--- a/${name}\n+++ b/${name}\n${hunks}`;
const HUNK = "@@ -1,3 +1,3 @@ function here() {\n a\n-b\n+c\n d\n";
const LATER = "@@ -40,2 +40,3 @@\n x\n+y\n z\n";

const PATCHES: Record<string, string> = {
  "a file": file("a.ts", HUNK),
  "two hunks with lines between": file("a.ts", HUNK + LATER),
  "two files": file("a.ts", LATER) + file("src/b.ts", HUNK),
  "diff -u":
    "--- a.txt\t2026-01-01\n+++ b.txt\t2026-01-02\n@@ -1 +1 @@\n-a\n+b\n",
  "diff -u of lines like names":
    "diff -u a b\n--- a.md\n+++ a.md\n@@ -1,3 +1,2 @@\n --- x\n--- old\n-+++ y\n+++ new\n--- c.md\n+++ c.md\n@@ -1 +1 @@\n-a\n+b\n",
  "a rename":
    "diff --git a/old.ts b/new.ts\nsimilarity index 100%\nrename from old.ts\nrename to new.ts\n",
  "a rename with changes": `diff --git a/old.ts b/new.ts\nsimilarity index 90%\nrename from old.ts\nrename to new.ts\n--- a/old.ts\n+++ b/new.ts\n${HUNK}`,
  "a new file, a deleted one": `diff --git a/n b/n\nnew file mode 100644\n--- /dev/null\n+++ b/n\n@@ -0,0 +1,2 @@\n+a\n+\ndiff --git a/o b/o\ndeleted file mode 100644\n--- a/o\n+++ /dev/null\n@@ -1 +0,0 @@\n-a\n`,
  "a binary file":
    "diff --git a/i.png b/i.png\nindex 1..2 100644\nBinary files a/i.png and b/i.png differ\n",
  "names git quotes":
    'diff --git "a/\\344\\270\\255 \\"x\\".md" "b/\\344\\270\\255 \\"x\\".md"\n--- "a/\\344\\270\\255 \\"x\\".md"\n+++ "b/\\344\\270\\255 \\"x\\".md"\n@@ -1 +1 @@\n-a\n+b\n',
  "no newline at the end": file(
    "a",
    "@@ -1,2 +1,2 @@\n a\n-b\n\\ No newline at end of file\n+c\n\\ No newline at end of file\n",
  ),
  "CRLF lines": file("a", "@@ -1,2 +1,2 @@\n a\r\n-b\r\n+c\r\n"),
  "a mail": `From 0123456789abcdef0123456789abcdef01234567 Mon Sep 17 00:00:00 2001\nFrom: alice <noreply@example.com>\nSubject: [PATCH 1/2] one\n\nWhy.\n\n---\n a.ts | 2 +-\n\n${file("a.ts", HUNK)}-- \n2.50.0\n\nFrom 1123456789abcdef0123456789abcdef01234567 Mon Sep 17 00:00:00 2001\nFrom: alice <noreply@example.com>\nSubject: [PATCH 2/2] two\n\n---\n${file("b.ts", LATER)}-- \n2.50.0\n\n`,
  "git show": `commit 0123456789abcdef0123456789abcdef01234567\nAuthor: alice <noreply@example.com>\nDate:   Tue Dec 22 2026\n\n    Subject\n\n${file("a.ts", HUNK)}`,
  // What neither takes.
  "a bare snippet": "-const a = 1;\n+const a = 2;\n",
  prose: "just notes\n",
  "a rule in prose": "--- a\n+++ b\nand no hunk\n",
  "a hunk short of a line": file("a.ts", "@@ -1,4 +1,4 @@\n a\n-b\n+c\n"),
  "a hunk with a line too many": file(
    "a.ts",
    "@@ -1,2 +1,2 @@\n a\n-b\n+c\n d\n e\n",
  ),
};

/** pierre's own strict reading, as `parsePatch` asks for it, in the outline's terms. */
function pierre(text: string) {
  try {
    const patches = parsePatchFiles(text, { throwOnError: true });
    if (!patches.some(({ files }) => files.length > 0)) return null;
    return patches.map(({ patchMetadata, files }) => ({
      preamble: patchMetadata,
      files: files.map(({ name, prevName, hunks }) => ({
        name,
        prevName,
        gaps: hunks.map((hunk) => hunk.collapsedBefore).filter((n) => n > 0),
        plus: hunks.reduce((sum, hunk) => sum + hunk.additionLines, 0),
        minus: hunks.reduce((sum, hunk) => sum + hunk.deletionLines, 0),
        lines: hunks.reduce((sum, hunk) => sum + hunk.unifiedLineCount, 0),
      })),
    }));
  } catch {
    return null;
  }
}

function outline(text: string) {
  const lines = ({ rows }: OutlineFile) =>
    rows.filter(({ kind }) => kind !== "gap" && kind !== "no-newline").length;
  return (
    outlinePatch(text)?.map(({ preamble, files }) => ({
      preamble,
      files: files.map((each) => ({
        name: each.name,
        prevName: each.prevName,
        gaps: each.rows.flatMap((row) =>
          row.kind === "gap" ? [row.lines] : [],
        ),
        plus: each.plus,
        minus: each.minus,
        lines: lines(each),
      })),
    })) ?? null
  );
}

describe("a patch's outline", () => {
  it.each(Object.entries(PATCHES))("reads %s as pierre does", (_, text) => {
    expect(outline(text)).toEqual(pierre(text));
  });

  it("numbers each line on the side it stands on", () => {
    expect(outlinePatch(file("a.ts", HUNK + LATER))?.[0].files[0]).toEqual({
      name: "a.ts",
      plus: 2,
      minus: 1,
      last: 42,
      rows: [
        { kind: "context", number: 1, text: "a" },
        { kind: "deletion", number: 2, text: "b" },
        { kind: "addition", number: 2, text: "c" },
        { kind: "context", number: 3, text: "d" },
        { kind: "gap", lines: 36 },
        { kind: "context", number: 40, text: "x" },
        { kind: "addition", number: 41, text: "y" },
        { kind: "context", number: 42, text: "z" },
      ],
    });
  });
});
