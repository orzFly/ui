import type {
  FileContents,
  FileDiffMetadata,
  ParseDiffOptions,
} from "@pierre/diffs";
import type { MultiFileDiffProps } from "@pierre/diffs/react";
import { type ComponentType, useMemo } from "react";
import { PIERRE_DIFF_CSS } from "./diff-css.ts";
import { linesOf } from "./diff-outline.ts";
import { TooManyChanges } from "./diff-stand-in.tsx";
import { replaced } from "./edit-path.ts";
import { MOUNTING } from "./mounting.ts";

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
    // Else pierre may set some of the new lines over the old ones.
    { oldFile, newFile, disableLineMatching: true },
  );
}

/** What `code-block.tsx` works out before pierre is here, and asks to be told. */
export interface Bounded {
  /** Whether the two versions are too far apart to have pierre compare them. */
  far: boolean;
  /** Whether they are alike, so that pierre has no row to draw. */
  alike: boolean;
  /** Whether what stands in for the diff is still what is seen. */
  waiting: boolean;
  onDrawn: () => void;
}

/**
 * pierre's `MultiFileDiff`, with a bound on what finding the changes may cost. pierre compares
 * line by line with jsdiff, whose cost is the square of the changed lines: 3,600 rewritten lines
 * held the tab for over three seconds, and twice as many four times as long. Here its own faster
 * library compares, to the same hunks, up to `MAX_EDITS` changed lines (`compare` in
 * diff-outline.ts); past them the old text stands whole above the new, under a line that says so.
 * The changed words are marked as every diff here marks them, the caller's own `unsafeCSS` after
 * that.
 *
 * Until pierre has drawn a line it is laid out unseen and out of the page's way, as it draws over
 * what stands in for it.
 */
export function boundedDiff(
  pierre: Pierre,
  react: PierreReact,
  // Through an alias of this file's own, `LazyMultiFileDiff`'s declaration would spell the props
  // out, down to a type pierre does not export, and the build would fail.
): ComponentType<MultiFileDiffProps<undefined, undefined> & Bounded> {
  return function BoundedMultiFileDiff({
    far,
    alike,
    waiting,
    onDrawn,
    ...props
  }: MultiFileDiffProps<undefined, undefined> & Bounded) {
    const { oldFile, newFile, options, ...rest } = props;
    const parsing = options?.parseDiffOptions;
    const whole = useMemo(
      () =>
        far && oldFile !== null && newFile !== null
          ? wholeFileDiff(pierre, oldFile, newFile, parsing?.context)
          : undefined,
      [far, oldFile, newFile, parsing],
    );
    const drawn = useMemo(() => {
      const shared = {
        ...options,
        unsafeCSS: PIERRE_DIFF_CSS + (options?.unsafeCSS ?? ""),
        onPostRender: ((container, instance, phase) => {
          options?.onPostRender?.(container, instance, phase);
          if (phase !== "unmount" && (alike || hasDrawn(container))) onDrawn();
        }) satisfies Options["onPostRender"],
      };
      return whole === undefined
        ? { ...shared, parseDiffOptions: { ...DIFF_LIBRARY, ...parsing } }
        : // Two lines that happen to stand opposite are no two versions of one.
          { ...shared, lineDiffType: "none" as const };
    }, [options, parsing, whole, alike, onDrawn]);
    const style = waiting ? { ...props.style, ...MOUNTING } : props.style;
    if (whole === undefined)
      return <react.MultiFileDiff {...props} options={drawn} style={style} />;
    return (
      <>
        {!waiting && <TooManyChanges />}
        <react.FileDiff
          {...rest}
          fileDiff={whole}
          options={drawn}
          style={style}
        />
      </>
    );
  };
}

type Options = NonNullable<MultiFileDiffProps<undefined, undefined>["options"]>;

/** Whether pierre has put a diff's rows in `container`, or the header that is all a folded one has. */
function hasDrawn(container: HTMLElement): boolean {
  return (
    container.shadowRoot?.querySelector("[data-line], [data-diffs-header]") !=
    null
  );
}
