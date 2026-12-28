"use client";

import "#base/table.css";
import "#look/table.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import type { Selection } from "../hooks/use-selection.ts";
import { windowOf } from "../lib/other-window.ts";
import { partClass, slotOf } from "../names/index.ts";
import { Checkbox } from "./checkbox.tsx";
import { type Beside, besideFrom } from "./responsive.ts";
import { useUndrawnBoxes } from "./row-box.ts";
import {
  chain,
  RowSelectionContext,
  RowValueContext,
  type SelectionKey,
  useRowSelect,
  useRowSelectionRoot,
  useRowState,
} from "./row-selection.ts";

/**
 * What a table holds, which decides how it is set. `data` holds rows of records, one line each,
 * that a reader scans, points at and picks. `prose` holds sentences laid out in columns, a docs
 * page's comparison: its cells wrap, sit at the top of their row, and take the size of the prose
 * around them, and its rows take no hover.
 */
type TableVariant = "data" | "prose";

/**
 * How much of the scroller's width its scrollbar takes, for what table.css draws over it and ends
 * where the rows do; nothing where scrollbars float over the page.
 */
function useScrollbarWidth(on: boolean) {
  const scroller = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = scroller.current;
    if (!on || el === null) return;
    const read = () => setWidth(el.offsetWidth - el.clientWidth);
    read();
    const view = windowOf(el);
    if (typeof view.ResizeObserver === "undefined") return;
    // A scrollbar that comes or goes changes the width left inside it.
    const observer = new view.ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [on]);
  return [scroller, on ? width : 0] as const;
}

/**
 * Rows of records, or of prose with `variant="prose"`. Given a `selection` from `useSelection`,
 * each `TableRow` with a `value` takes part in it: a `TableRowSelect` in the row ticks it, Shift
 * ticks the run from the last one, and a press on a box dragged across other rows ticks every
 * row it crosses, or unticks them from a ticked box, scrolling at the scroller's edges on the
 * way. A `TableHeadSelect` ticks them all. With `fill` it takes the height of the pane it fills
 * and scrolls inside it, its header staying at the top.
 *
 * The row whose item is open (`aria-current="true"`) stands up from the rest.
 */
function Table<K extends SelectionKey>({
  variant = "data",
  fill = false,
  beside = false,
  selection,
  className,
  onPointerDownCapture,
  ...props
}: React.ComponentProps<"table"> & {
  variant?: TableVariant;
  /**
   * Take the rest of a flex column's height, or all of its parent's, and scroll inside it under a
   * header that stays at the top. Filling a pane, its groove runs to the pane's edges and is
   * square; `"inset"` is one with room on every side, in a dialog, a sheet or a card, and keeps
   * its corners.
   */
  fill?: boolean | "inset";
  /**
   * What a row opens stands at the end of the table, always or from a breakpoint up: the open row
   * points at it, in room the table leaves at its end, so a filling one is drawn a step in from its
   * pane's edges. The box in its first cell turns into a hole in the row; without one it has a notch in
   * its start, which the words of the first column stand clear of. Left out where the item takes the table's place, on a phone say.
   */
  beside?: Beside;
  /** The rows ticked, from `useSelection`: rows with a `value` take part, and sweep. */
  selection?: Selection<K>;
}) {
  const rows = useRowSelectionRoot(selection);
  const filling = Boolean(fill);
  const [scroller, scrollbar] = useScrollbarWidth(filling && beside !== false);
  return (
    <RowSelectionContext.Provider value={rows.selection}>
      <div
        data-slot={slotOf("table-container")}
        data-fill={filling || undefined}
        className={partClass("table-container", {
          fill: fill === "inset" ? fill : undefined,
          beside: besideFrom(beside),
        })}
        style={
          scrollbar > 0
            ? ({
                "--orz-table-scrollbar": `${scrollbar}px`,
              } as React.CSSProperties)
            : undefined
        }
      >
        <div
          ref={scroller}
          data-slot={slotOf("table-scroller")}
          data-fill={filling || undefined}
          className={partClass("table-scroller")}
        >
          <table
            data-slot={slotOf("table")}
            data-fill={filling || undefined}
            className={clsx(partClass("table", { variant }), className)}
            onPointerDownCapture={chain(
              onPointerDownCapture,
              rows.onPointerDownCapture,
            )}
            {...props}
          />
        </div>
      </div>
    </RowSelectionContext.Provider>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot={slotOf("table-header")}
      className={clsx(partClass("table-header"), className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot={slotOf("table-body")}
      className={clsx(partClass("table-body"), className)}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot={slotOf("table-footer")}
      className={clsx(partClass("table-footer"), className)}
      {...props}
    />
  );
}

function TableRow({
  value,
  className,
  ref: given,
  ...props
}: React.ComponentProps<"tr"> & {
  /** The row's key in the table's `selection`. */
  value?: SelectionKey;
}) {
  const { sweepKey, selected } = useRowState(value);
  const current = props["aria-current"];
  const ref = useUndrawnBoxes(current === true || current === "true", given);
  const row = (
    <tr
      ref={ref}
      data-slot={slotOf("table-row")}
      data-sweep-key={sweepKey}
      data-state={selected ? "selected" : undefined}
      className={clsx(partClass("table-row"), className)}
      {...props}
    />
  );
  return (
    <RowValueContext.Provider value={value}>{row}</RowValueContext.Provider>
  );
}

/**
 * The row's box to tick: Shift ticks the run from the last one, a drag from it sweeps. Name it
 * with `aria-label`. In a `TableRow` with a `value`, in a `Table` given a `selection`.
 */
function TableRowSelect({
  onClick,
  ...props
}: Omit<
  React.ComponentProps<typeof Checkbox>,
  "checked" | "defaultChecked" | "onCheckedChange"
>) {
  const box = useRowSelect(
    "TableRowSelect",
    "a TableRow with a value, in a Table given a selection",
    onClick,
  );
  return (
    <Checkbox
      data-sweep-start=""
      {...props}
      checked={box.checked}
      onClick={box.onClick}
    />
  );
}

/**
 * The header's box: every row, or the rows of `keys` in a group's heading. Short of all of them
 * it ticks the rest, and all of them it unticks. `aria-label` defaults to "Select all". In a
 * `Table` given a `selection`, out of the rows a sweep crosses.
 */
function TableHeadSelect({
  keys,
  onClick,
  "aria-label": label = "Select all",
  ...props
}: Omit<
  React.ComponentProps<typeof Checkbox>,
  "checked" | "defaultChecked" | "onCheckedChange"
> & {
  /** The rows a group's heading ticks; all of them by default. */
  keys?: readonly SelectionKey[];
}) {
  const selection = React.useContext(RowSelectionContext);
  if (!selection)
    throw new Error("TableHeadSelect must be in a Table given a selection.");
  const state = keys ? selection.groupState(keys) : selection.state;
  return (
    <Checkbox
      aria-label={label}
      {...props}
      checked={
        state === "all" ? true : state === "some" ? "indeterminate" : false
      }
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (keys) selection.toggleGroup(keys);
        else selection.toggleAll();
      }}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot={slotOf("table-head")}
      className={clsx(partClass("table-head"), className)}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot={slotOf("table-cell")}
      className={clsx(partClass("table-cell"), className)}
      {...props}
    />
  );
}

/**
 * A row's name as a link to the item it stands for. A plain click handled in place keeps the
 * `href` and checks `isPlainClick`. The caller's classes come after its look: a name cut short
 * (`truncate`) writes `touch:overflow-x-clip touch:overflow-y-visible` beside it to keep its hit
 * area whole on touch, and a struck one (`line-through`)
 * `hover:[text-decoration-line:underline_line-through]` and its `focus-visible:` twin to keep the
 * strike under the underline.
 */
function TableRowLink({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"a"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot={slotOf("table-row-link")}
      className={clsx(partClass("table-row-link"), className)}
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot={slotOf("table-caption")}
      className={clsx(partClass("table-caption"), className)}
      {...props}
    />
  );
}

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableHeadSelect,
  TableRow,
  TableRowLink,
  TableRowSelect,
  type TableVariant,
};
