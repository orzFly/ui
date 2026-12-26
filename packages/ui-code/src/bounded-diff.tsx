import "#base/code-block.css";
import "#look/code-block.css";
import { slotOf } from "@orz/ui/names";
import type {
  FileContents,
  FileDiffMetadata,
  ParseDiffOptions,
} from "@pierre/diffs";
import type { MultiFileDiffProps } from "@pierre/diffs/react";
import { type ComponentType, useMemo } from "react";
import { PIERRE_DIFF_CSS } from "./diff-css.ts";
import { isWithin, MAX_EDITS, replaced } from "./edit-path.ts";
import { partClass } from "./names.ts";

const NOTE = partClass("code-block-note");

type Pierre = Pick<typeof import("@pierre/diffs"), "processFile">;
type PierreReact = Pick<
  typeof import("@pierre/diffs/react"),
  "FileDiff" | "MultiFileDiff"
>;

/**
 * The library pierre compares with: its own, whose result is jsdiff's to the character at a
 * fraction of the time. It marks the words changed inside a line too, where jsdiff took 24 ms
 * for one pair of 1,000-character lines, the longest pierre marks.
 */
export const DIFF_LIBRARY = {
  preferredDiffLib: "@pierre/patches",
} satisfies ParseDiffOptions;

/** `text` as lines, each with the newline that ends it, as pierre's differs take them. */
function linesOf(text: string): string[] {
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

/**
 * The two versions as one change, unlooked for: the lines they open and close with stay, and all
 * between is removed and then added.
 */
export function wholeFileDiff(
  pierre: Pierre,
  oldFile: FileContents,
  newFile: FileContents,
  context = 4,
): FileDiffMetadata | undefined {
  const before = linesOf(oldFile.contents);
  const after = linesOf(newFile.contents);
  const path = replaced(before, after);
  const count = (kind: "removed" | "added") =>
    path.find((stretch) => stretch.kind === kind)?.count ?? 0;
  const head = path[0]?.kind === "same" ? path[0].count : 0;
  const removed = count("removed");
  const added = count("added");
  const start = Math.max(0, head - context);
  const lead = before.slice(start, head);
  const trail = before.slice(head + removed, head + removed + context);
  // A side with no lines in the hunk is written as the line before it.
  const range = (length: number) =>
    `${length === 0 ? start : start + 1},${length}`;
  const kept = lead.length + trail.length;
  const write = (sign: string, lines: string[]) =>
    lines
      .map((line) =>
        line.endsWith("\n")
          ? `${sign}${line}`
          : `${sign}${line}\n\\ No newline at end of file\n`,
      )
      .join("");
  return pierre.processFile(
    [
      `--- ${oldFile.name}\n+++ ${newFile.name}\n`,
      `@@ -${range(kept + removed)} +${range(kept + added)} @@\n`,
      write(" ", lead),
      write("-", before.slice(head, head + removed)),
      write("+", after.slice(head, head + added)),
      write(" ", trail),
    ].join(""),
    { oldFile, newFile },
  );
}

/**
 * pierre's `MultiFileDiff`, with a bound on what finding the changes may cost. pierre compares
 * line by line with jsdiff, whose cost is the square of the changed lines: 3,600 rewritten lines
 * held the tab for over three seconds, and twice as many four times as long. Here its own faster
 * library compares, to the same hunks, up to `MAX_EDITS` changed lines; past them the old text
 * stands whole above the new, under a line that says so. The changed words are marked as every
 * diff here marks them, the caller's own `unsafeCSS` after that.
 */
export function boundedDiff(
  pierre: Pierre,
  react: PierreReact,
  // Through an alias of this file's own, `LazyMultiFileDiff`'s declaration would spell the props
  // out, down to a type pierre does not export, and the build would fail.
): ComponentType<MultiFileDiffProps<undefined, undefined>> {
  return function BoundedMultiFileDiff(
    props: MultiFileDiffProps<undefined, undefined>,
  ) {
    const { oldFile, newFile, options, ...rest } = props;
    const parsing = options?.parseDiffOptions;
    const whole = useMemo(() => {
      // A file that is all new or all gone has nothing to look for.
      if (oldFile === null || newFile === null) return undefined;
      const before = comparable(oldFile.contents, parsing);
      const after = comparable(newFile.contents, parsing);
      return isWithin(before, after, MAX_EDITS)
        ? undefined
        : wholeFileDiff(pierre, oldFile, newFile, parsing?.context);
    }, [oldFile, newFile, parsing]);
    const drawn = useMemo(() => {
      const unsafeCSS = PIERRE_DIFF_CSS + (options?.unsafeCSS ?? "");
      return whole === undefined
        ? {
            ...options,
            unsafeCSS,
            parseDiffOptions: { ...DIFF_LIBRARY, ...parsing },
          }
        : // Two lines that happen to stand opposite are no two versions of one.
          { ...options, unsafeCSS, lineDiffType: "none" as const };
    }, [options, parsing, whole]);
    if (whole === undefined)
      return <react.MultiFileDiff {...props} options={drawn} />;
    return (
      <>
        <p data-slot={slotOf("code-block-note")} className={NOTE}>
          Too many changes to compare line by line — showing the old text, then
          the new.
        </p>
        <react.FileDiff {...rest} fileDiff={whole} options={drawn} />
      </>
    );
  };
}
