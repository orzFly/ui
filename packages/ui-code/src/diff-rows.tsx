import "#base/code-block.css";
import "#look/code-block.css";
import { slotOf } from "@orz/ui/names";
import { type CSSProperties, Fragment, type ReactNode } from "react";
import type { SplitRow } from "./diff-outline.ts";
import { partClass } from "./names.ts";
import type { OutlineRow } from "./patch-outline.ts";
import { WRAP_LINE_STYLE, wrapLineStyle } from "./wrap-indent.ts";
import { WrapMarker } from "./wrap-marker.tsx";

// The rows of a diff as pierre will lay them out, for what stands in for one until it has: a
// block's, an app's own and a patch's (css/code-block.base.css).

type Kind = "context" | "addition" | "deletion";
type Line = Extract<OutlineRow, { text: string }>;

const SIDES = partClass("code-block-diff-sides");
const ROWS = {
  wrap: partClass("code-block-diff-rows", { overflow: "wrap" }),
  scroll: partClass("code-block-diff-rows", { overflow: "scroll" }),
} as const;
const GAP = partClass("code-block-diff-gap");
const GAP_TEXT = partClass("code-block-diff-gap-text");
// By what the row is, once for the module: a diff draws thousands of rows of each.
const NUMBER = {
  context: partClass("code-block-diff-number", { kind: "context" }),
  addition: partClass("code-block-diff-number", { kind: "addition" }),
  deletion: partClass("code-block-diff-number", { kind: "deletion" }),
} as const;
const LINE = {
  context: partClass("code-block-diff-line", { kind: "context" }),
  addition: partClass("code-block-diff-line", { kind: "addition" }),
  deletion: partClass("code-block-diff-line", { kind: "deletion" }),
} as const;
const END = {
  context: partClass("code-block-diff-end", { kind: "context" }),
  addition: partClass("code-block-diff-end", { kind: "addition" }),
  deletion: partClass("code-block-diff-end", { kind: "deletion" }),
} as const;
const END_GUTTER = {
  context: partClass("code-block-diff-end-gutter", { kind: "context" }),
  addition: partClass("code-block-diff-end-gutter", { kind: "addition" }),
  deletion: partClass("code-block-diff-end-gutter", { kind: "deletion" }),
} as const;

export interface RowsLayout {
  overflow: "wrap" | "scroll";
  /** Whether a wrapped line hangs its continuation rows, as this package's own blocks do. */
  hang: boolean;
  /** Without them a changed line keeps the bar beside it. */
  numbers: boolean;
}

/** How wide the column of numbers is, `digits` of them: pierre's room around them and its rule. */
function numbersWidth({ numbers }: RowsLayout, digits: number): string {
  return numbers ? `calc(${digits}ch + 3ch + 2px)` : "6px";
}

// Between the two sides pierre leaves 1px of the ground at the end of one and before the other.
const BEFORE_MIDDLE = { marginInlineEnd: 1 } satisfies CSSProperties;
const AFTER_MIDDLE = { marginInlineStart: 1 } satisfies CSSProperties;

/** One line with its number; without one, the room beside a line only the other side has. */
function LineCells({
  line,
  layout,
  side,
}: {
  line?: Line;
  layout: RowsLayout;
  /** Which of two sides that share their rows it stands on. */
  side?: "old" | "next";
}) {
  const kind: Kind = line?.kind ?? "context";
  const text = line?.text ?? "";
  const hang = layout.hang && layout.overflow === "wrap";
  const style = hang ? wrapLineStyle(text) : PLAIN_LINE_STYLE;
  return (
    <>
      <span
        data-slot={slotOf("code-block-diff-number")}
        aria-hidden
        className={NUMBER[kind]}
        style={numberStyle(layout, side)}
      >
        {layout.numbers ? line?.number : undefined}
      </span>
      <span
        data-slot={slotOf("code-block-diff-line")}
        className={LINE[kind]}
        style={side === "old" ? { ...style, ...BEFORE_MIDDLE } : style}
      >
        {hang && <WrapMarker />}
        {`${text}\n`}
      </span>
    </>
  );
}

const { textIndent: _, ...PLAIN_LINE_STYLE } = WRAP_LINE_STYLE;
const NO_NUMBER = { paddingInline: 0 } satisfies CSSProperties;

function numberStyle(
  { numbers }: RowsLayout,
  side: "old" | "next" | undefined,
): CSSProperties | undefined {
  if (numbers) return side === "next" ? AFTER_MIDDLE : undefined;
  return side === "next" ? { ...NO_NUMBER, ...AFTER_MIDDLE } : NO_NUMBER;
}

/** What says the file ends in no newline, under the line it is said of; blank where it is not. */
function EndCells({
  of,
  layout,
  side,
}: {
  of?: Kind;
  layout: RowsLayout;
  side?: "old" | "next";
}) {
  return (
    <>
      <span
        data-slot={slotOf("code-block-diff-end-gutter")}
        aria-hidden
        className={END_GUTTER[of ?? "context"]}
        style={numberStyle(layout, side)}
      />
      <span
        data-slot={slotOf("code-block-diff-end")}
        className={END[of ?? "context"]}
        style={side === "old" ? BEFORE_MIDDLE : undefined}
      >
        {of === undefined ? "\n" : "No newline at end of file"}
      </span>
    </>
  );
}

function Gap({ lines }: { lines: number }) {
  return (
    <span data-slot={slotOf("code-block-diff-gap")} className={GAP}>
      <span data-slot={slotOf("code-block-diff-gap-text")} className={GAP_TEXT}>
        {lines} unmodified {lines === 1 ? "line" : "lines"}
      </span>
    </span>
  );
}

/** Each row drawn in turn. */
function inTurn<R>(rows: readonly R[], draw: (row: R) => ReactNode) {
  return rows.map((row, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a row is its position
    <Fragment key={index}>{draw(row)}</Fragment>
  ));
}

function columns(layout: RowsLayout, digits: readonly number[]): string {
  const line =
    layout.overflow === "wrap" ? "minmax(0, 1fr)" : "minmax(max-content, 1fr)";
  return digits
    .map((each, side) => {
      const width = numbersWidth(layout, each);
      return `${side === 0 ? width : `calc(${width} + 1px)`} ${line}`;
    })
    .join(" ");
}

/** The rows one under another, what went above what came. */
export function DiffRows({
  rows,
  digits,
  ...layout
}: RowsLayout & {
  rows: readonly OutlineRow[];
  /** How many the widest number has. */
  digits: number;
}) {
  return (
    <div
      data-slot={slotOf("code-block-diff-rows")}
      className={ROWS[layout.overflow]}
      style={{ gridTemplateColumns: columns(layout, [digits]) }}
    >
      {inTurn(rows, (row) => {
        if (row.kind === "gap") return <Gap lines={row.lines} />;
        if (row.kind === "no-newline")
          return <EndCells of={row.of} layout={layout} />;
        return <LineCells line={row} layout={layout} />;
      })}
    </div>
  );
}

type Side = "old" | "next";

/** The cells of one side of a row. */
function SideCells({
  row,
  of,
  layout,
  shared,
}: {
  row: Exclude<SplitRow, { kind: "gap" }>;
  of: Side;
  layout: RowsLayout;
  /** Whether the two sides stand in one grid, so a row is as tall as the taller. */
  shared: boolean;
}) {
  const side = shared ? of : undefined;
  if (row.kind === "lines")
    return <LineCells line={row[of]} layout={layout} side={side} />;
  const changed = of === "old" ? "deletion" : "addition";
  const kind = row.of === "context" ? "context" : changed;
  return (
    <EndCells of={row[of] ? kind : undefined} layout={layout} side={side} />
  );
}

/**
 * The old version's rows beside the new one's. Wrapped, a row is as tall as the taller of its two
 * lines, so they share one grid; else every row is one line tall and each side scrolls by itself.
 */
export function SplitDiffRows({
  rows,
  digits,
  ...layout
}: RowsLayout & {
  rows: readonly SplitRow[];
  digits: readonly [old: number, next: number];
}) {
  const draw = (sides: readonly Side[]) => (row: SplitRow) =>
    row.kind === "gap" ? (
      <Gap lines={row.lines} />
    ) : (
      sides.map((of) => (
        <SideCells
          key={of}
          row={row}
          of={of}
          layout={layout}
          shared={sides.length === 2}
        />
      ))
    );
  if (layout.overflow === "wrap") {
    return (
      <div
        data-slot={slotOf("code-block-diff-rows")}
        className={ROWS.wrap}
        style={{ gridTemplateColumns: columns(layout, digits) }}
      >
        {inTurn(rows, draw(["old", "next"]))}
      </div>
    );
  }
  return (
    <div data-slot={slotOf("code-block-diff-sides")} className={SIDES}>
      {(["old", "next"] as const).map((of, at) => (
        <div
          key={of}
          data-slot={slotOf("code-block-diff-rows")}
          className={ROWS.scroll}
          style={{ gridTemplateColumns: columns(layout, [digits[at]]) }}
        >
          {inTurn(rows, draw([of]))}
        </div>
      ))}
    </div>
  );
}
