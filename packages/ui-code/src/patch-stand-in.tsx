import "#base/patch-view.css";
import "#look/patch-view.css";
import { slotOf } from "@orz/ui/names";
import { type ReactNode, useMemo } from "react";
import { partClass } from "./names.ts";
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

const LIST = partClass("patch-view-stand-in-list");
const ITEM = partClass("patch-view-stand-in-item");
const HEADER = partClass("patch-view-stand-in-header");
const MESSAGE = partClass("patch-view-stand-in-message");
const ROWS = partClass("patch-view-stand-in-rows");
const GAP = partClass("patch-view-stand-in-gap");
const GAP_TEXT = partClass("patch-view-stand-in-gap-text");
// By what the row is, once for the module: a patch draws up to 500 rows of each, and on a server
// every one.
const NUMBER = {
  context: partClass("patch-view-stand-in-number", { kind: "context" }),
  addition: partClass("patch-view-stand-in-number", { kind: "addition" }),
  deletion: partClass("patch-view-stand-in-number", { kind: "deletion" }),
} as const;
const LINE = {
  context: partClass("patch-view-stand-in-line", { kind: "context" }),
  addition: partClass("patch-view-stand-in-line", { kind: "addition" }),
  deletion: partClass("patch-view-stand-in-line", { kind: "deletion" }),
} as const;
const END = {
  context: partClass("patch-view-stand-in-end", { kind: "context" }),
  addition: partClass("patch-view-stand-in-end", { kind: "addition" }),
  deletion: partClass("patch-view-stand-in-end", { kind: "deletion" }),
} as const;

function Row({ row }: { row: OutlineRow }) {
  if (row.kind === "gap") {
    return (
      <span data-slot={slotOf("patch-view-stand-in-gap")} className={GAP}>
        <span
          data-slot={slotOf("patch-view-stand-in-gap-text")}
          className={GAP_TEXT}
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
          data-slot={slotOf("patch-view-stand-in-number")}
          aria-hidden
          className={NUMBER[row.of]}
        />
        <span
          data-slot={slotOf("patch-view-stand-in-end")}
          className={END[row.of]}
        >
          No newline at end of file
        </span>
      </>
    );
  }
  return (
    <>
      <span
        data-slot={slotOf("patch-view-stand-in-number")}
        aria-hidden
        className={NUMBER[row.kind]}
      >
        {row.number}
      </span>
      <span
        data-slot={slotOf("patch-view-stand-in-line")}
        className={LINE[row.kind]}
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
  /** The view's own: its cap, and the height it reserves for a header. */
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
    <div data-slot={slotOf("patch-stand-in")} className={className}>
      <div data-slot={slotOf("patch-view-stand-in-list")} className={LIST}>
        {shown.map(({ id, header, message, rows = [], digits = 1 }) => (
          <div
            key={id}
            data-slot={slotOf("patch-view-stand-in-item")}
            className={ITEM}
          >
            <div
              data-slot={slotOf("patch-view-stand-in-header")}
              className={HEADER}
            >
              {header}
            </div>
            {message !== undefined && message !== "" && (
              <pre
                data-slot={slotOf("patch-view-stand-in-message")}
                className={MESSAGE}
              >
                {message}
              </pre>
            )}
            {rows.length > 0 && (
              <div
                data-slot={slotOf("patch-view-stand-in-rows")}
                className={ROWS}
                style={{
                  gridTemplateColumns: `calc(${digits}ch + 3ch + 2px) minmax(0, 1fr)`,
                }}
              >
                {rows.map((row, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a row is its position
                  <Row key={index} row={row} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
