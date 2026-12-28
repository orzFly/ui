import "#base/code-block.css";
import "#look/code-block.css";
import { slotOf } from "@orz/ui/names";
import type { FileContents } from "@pierre/diffs";
import type { MultiFileDiffProps } from "@pierre/diffs/react";
import { useMemo } from "react";
import { type Comparison, outlineDiff, splitRows } from "./diff-outline.ts";
import { DiffRows, SplitDiffRows } from "./diff-rows.tsx";
import { partClass } from "./names.ts";
import type { OutlineRow } from "./patch-outline.ts";

const DIFF = partClass("code-block-diff");
const HEADER = partClass("code-block-diff-header");
const NAME = partClass("code-block-diff-name");
const PREVIOUS = partClass("code-block-diff-previous");
const NOTE = partClass("code-block-note");

/** As wide as pierre's, so the name after it stays where it is. */
const ARROW = { width: 16, flexShrink: 0, textAlign: "center" } as const;

/** Above two texts that are shown one after the other, for all that lies between their ends. */
export function TooManyChanges() {
  return (
    <p data-slot={slotOf("code-block-note")} className={NOTE}>
      Too many changes to compare line by line — showing the old text, then the
      new.
    </p>
  );
}

type Options = NonNullable<MultiFileDiffProps<undefined, undefined>["options"]>;

/** How many digits the widest number of a column has, which is as wide as its hunks' last at least. */
const digitsOf = (last: number, numbers: readonly (number | undefined)[]) =>
  String(numbers.reduce<number>((most, n) => Math.max(most, n ?? 0), last))
    .length;

const numberOf = (row: OutlineRow) =>
  "number" in row ? row.number : undefined;

/**
 * A diff as pierre will draw it, but for the colours of its code: what shows until pierre has, and
 * for good where it cannot. It is as tall, row for row, in either of pierre's two styles, wrapped or
 * not, with its numbers or without, so nothing moves when the drawn diff takes its place (UI-601),
 * and it holds the text find in page looks for. What an app draws into a diff of its own, an
 * annotation or a header, is not in it.
 */
export function DiffStandIn({
  oldFile,
  newFile,
  options = {},
  comparison,
  hang = false,
  header = options.disableFileHeader !== true,
}: {
  oldFile: FileContents | null;
  newFile: FileContents | null;
  options?: Options;
  comparison: Comparison;
  /** Whether a wrapped line hangs its continuation rows, as this package's own blocks do. */
  hang?: boolean;
  /** Whether pierre draws its own above the diff. */
  header?: boolean;
}) {
  const before = oldFile?.contents ?? "";
  const after = newFile?.contents ?? "";
  const { context, disableLineMatching } = options.parseDiffOptions ?? {};
  const whole = options.expandUnchanged === true;
  const folded = options.collapsed === true;
  // A text beside nothing has pierre's one column, the whole width of it.
  const split =
    (options.diffStyle ?? "split") === "split" && before !== "" && after !== "";
  const { rows, last } = useMemo(
    () =>
      folded
        ? { rows: [], last: 0 }
        : outlineDiff(before, after, comparison, {
            context,
            whole,
            disableLineMatching,
          }),
    [before, after, comparison, context, whole, disableLineMatching, folded],
  );
  const paired = useMemo(() => (split ? splitRows(rows) : null), [split, rows]);
  const layout = {
    overflow: options.overflow ?? "scroll",
    numbers: options.disableLineNumbers !== true,
    hang,
  };
  if (rows.length === 0 && !header) return null;
  const name = newFile?.name ?? oldFile?.name;
  const previous = newFile === null ? undefined : oldFile?.name;
  return (
    <>
      {comparison.far && <TooManyChanges />}
      <div data-slot={slotOf("code-block-diff")} className={DIFF}>
        {header && (
          <div data-slot={slotOf("code-block-diff-header")} className={HEADER}>
            {previous !== undefined && previous !== name && (
              <>
                <span
                  data-slot={slotOf("code-block-diff-previous")}
                  className={PREVIOUS}
                >
                  {previous}
                </span>
                <span aria-hidden style={ARROW}>
                  →
                </span>
              </>
            )}
            <span data-slot={slotOf("code-block-diff-name")} className={NAME}>
              {name}
            </span>
          </div>
        )}
        {rows.length > 0 &&
          (paired === null ? (
            <DiffRows
              {...layout}
              rows={rows}
              digits={digitsOf(last, rows.map(numberOf))}
            />
          ) : (
            <SplitDiffRows
              {...layout}
              rows={paired}
              digits={[
                digitsOf(
                  last,
                  paired.map((row) => sideNumber(row, "old")),
                ),
                digitsOf(
                  last,
                  paired.map((row) => sideNumber(row, "next")),
                ),
              ]}
            />
          ))}
      </div>
    </>
  );
}

function sideNumber(
  row: ReturnType<typeof splitRows>[number],
  side: "old" | "next",
) {
  return row.kind === "lines" ? row[side]?.number : undefined;
}
