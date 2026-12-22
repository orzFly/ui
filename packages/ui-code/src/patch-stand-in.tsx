import { cn } from "@orz/ui/lib/utils";
import { type ReactNode, useMemo } from "react";
import type { OutlineRow } from "./patch-outline.ts";
import { STAND_IN_LINES, useServed } from "./stand-in.ts";
import { WRAP_MARKER_STYLE, wrapLineStyle } from "./wrap-indent.ts";

/** An item of a patch, a commit's message or a file's diff, as it stands before pierre draws it. */
export interface StandInItem {
  id: string;
  header: ReactNode;
  /** A commit's message, prose on flush lines. */
  message?: string;
  rows?: OutlineRow[];
  /** How many digits the file's last line number has: the column is that wide from its top. */
  digits?: number;
}

// pierre's own shares of the change's colour in a line and beside its number, over the palette's
// colours for a change; pierre takes the syntax theme's, which only it knows.
const LINE_TINT = {
  context: "",
  addition:
    "bg-[color-mix(in_lab,var(--background)_88%,var(--diff-addition))] dark:bg-[color-mix(in_lab,var(--background)_80%,var(--diff-addition))]",
  deletion:
    "bg-[color-mix(in_lab,var(--background)_88%,var(--diff-deletion))] dark:bg-[color-mix(in_lab,var(--background)_80%,var(--diff-deletion))]",
};
const NUMBER_TINT = {
  context: "pl-[2ch] text-muted-foreground",
  // pierre's bar down a changed line, out of the room before its number.
  addition:
    "border-l-4 border-l-(--diff-addition) pl-[calc(2ch-4px)] bg-[color-mix(in_lab,var(--background)_91%,var(--diff-addition))] text-(--diff-addition) dark:bg-[color-mix(in_lab,var(--background)_85%,var(--diff-addition))]",
  deletion:
    "border-l-4 border-l-(--diff-deletion) pl-[calc(2ch-4px)] bg-[color-mix(in_lab,var(--background)_91%,var(--diff-deletion))] text-(--diff-deletion) dark:bg-[color-mix(in_lab,var(--background)_85%,var(--diff-deletion))]",
};
const NUMBER =
  "box-content border-r-2 border-r-background pr-[1ch] text-right select-none";

function Row({ row, first }: { row: OutlineRow; first: boolean }) {
  if (row.kind === "gap") {
    return (
      <span
        data-slot="patch-view-stand-in-gap"
        className={cn(
          "col-span-2 mb-2 flex h-8 px-2 font-ui text-muted-foreground select-none",
          !first && "mt-2",
        )}
      >
        <span
          data-slot="patch-view-stand-in-gap-text"
          className="flex min-w-0 flex-1 items-center truncate rounded-control bg-[color-mix(in_lab,var(--background)_96%,black)] px-[1ch] dark:bg-[color-mix(in_lab,var(--background)_85%,white)]"
        >
          {row.lines} unmodified {row.lines === 1 ? "line" : "lines"}
        </span>
      </span>
    );
  }
  if (row.kind === "no-newline") {
    return (
      <>
        <span
          data-slot="patch-view-stand-in-number"
          aria-hidden
          className={cn(NUMBER, NUMBER_TINT[row.of])}
        />
        <span
          data-slot="patch-view-stand-in-end"
          className={cn(
            "px-[1ch] text-muted-foreground select-none",
            LINE_TINT[row.of],
          )}
        >
          No newline at end of file
        </span>
      </>
    );
  }
  return (
    <>
      <span
        data-slot="patch-view-stand-in-number"
        aria-hidden
        className={cn(NUMBER, NUMBER_TINT[row.kind])}
      >
        {row.number}
      </span>
      <span
        data-slot="patch-view-stand-in-line"
        className={cn("wrap-anywhere whitespace-pre-wrap", LINE_TINT[row.kind])}
        style={wrapLineStyle(row.text)}
      >
        <span aria-hidden style={WRAP_MARKER_STYLE} />
        {`${row.text}\n`}
      </span>
    </>
  );
}

/**
 * A patch as pierre will draw it, but for its colours: what shows until pierre has, and for as
 * long as the reader stays away from the block. It is as tall, header for header and row for row,
 * so nothing moves when the drawn diffs take its place, and it holds the text find in page looks
 * for. The box the diffs scroll in is capped, so past the rows that fill it only a server, whose
 * page may be all the reader ever has, writes the rest.
 */
export function PatchStandIn({
  items,
  className,
}: {
  items: StandInItem[];
  /** The view's own, cap and header room. */
  className: string;
}) {
  const served = useServed();
  const shown = useMemo(() => {
    if (served) return items;
    const kept: StandInItem[] = [];
    let left = STAND_IN_LINES;
    for (const item of items) {
      if (left <= 0) break;
      kept.push({ ...item, rows: item.rows?.slice(0, left) });
      left -= 1 + (item.rows?.length ?? 0);
    }
    return kept;
  }, [items, served]);
  return (
    <div data-slot="patch-stand-in" className={className}>
      <div
        data-slot="patch-view-stand-in-list"
        className="flex flex-col gap-2 font-mono text-[length:var(--diffs-font-size,13px)] leading-[var(--diffs-line-height,20px)] text-foreground [tab-size:var(--diffs-tab-size,2)]"
      >
        {shown.map(({ id, header, message, rows = [], digits = 1 }) => (
          <div
            key={id}
            data-slot="patch-view-stand-in-item"
            className="bg-background"
          >
            <div
              data-slot="patch-view-stand-in-header"
              className="sticky top-0 z-10 font-ui leading-normal"
            >
              {header}
            </div>
            {message !== undefined && message !== "" && (
              <pre
                data-slot="patch-view-stand-in-message"
                className="m-0 rounded-none bg-transparent px-[1ch] pt-0 pb-2 wrap-anywhere whitespace-pre-wrap [font:inherit]"
              >
                {message}
              </pre>
            )}
            {rows.length > 0 && (
              <div
                data-slot="patch-view-stand-in-rows"
                className="grid pb-2"
                style={{
                  gridTemplateColumns: `calc(${digits}ch + 3ch + 2px) minmax(0, 1fr)`,
                }}
              >
                {rows.map((row, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a row is its position
                  <Row key={index} row={row} first={index === 0} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
