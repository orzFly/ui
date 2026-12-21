"use client";

import { Slot } from "radix-ui";
import * as React from "react";

import type { Selection } from "../hooks/use-selection.ts";
import { cn } from "../lib/utils.ts";
import { Checkbox } from "./checkbox.tsx";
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
 * Rows of records, or of prose with `variant="prose"`. Given a `selection` from `useSelection`,
 * each `TableRow` with a `value` takes part in it: a `TableRowSelect` in the row ticks it, Shift
 * ticks the run from the last one, and a press on a box dragged across other rows ticks every
 * row it crosses, or unticks them from a ticked box, scrolling at the scroller's edges on the
 * way. A `TableHeadSelect` ticks them all. With `fill` it takes the height of the pane it fills
 * and scrolls inside it, its header staying at the top.
 */
function Table<K extends SelectionKey>({
  variant = "data",
  fill = false,
  selection,
  className,
  onPointerDownCapture,
  ...props
}: React.ComponentProps<"table"> & {
  variant?: TableVariant;
  /**
   * Take the rest of a flex column's height, or all of its parent's, and scroll inside it under a
   * header that stays at the top: a table filling a pane beside the details of its open row.
   */
  fill?: boolean;
  /** The rows ticked, from `useSelection`: rows with a `value` take part, and sweep. */
  selection?: Selection<K>;
}) {
  const rows = useRowSelectionRoot(selection);
  return (
    <RowSelectionContext.Provider value={rows.selection}>
      <div
        data-slot="table-container"
        className={cn("w-full", fill && "flex h-full min-h-0 flex-1 flex-col")}
      >
        <div
          data-slot="table-scroller"
          // Positioned, so it clips what a cell lays out of the flow, as
          // the hidden input Radix adds beside a box in a form. Filling, it
          // keeps what scrolls under the header clear of it.
          className={cn(
            "relative overflow-x-auto",
            fill &&
              "min-h-0 flex-1 overflow-y-auto scroll-pt-(--spacing-row-head) touch:has-[thead>tr>th>:is([role=checkbox],[role=radio])]:scroll-pt-touch",
          )}
        >
          <table
            data-slot="table"
            data-variant={variant}
            data-fill={fill || undefined}
            className={cn(
              "group/table w-full caption-bottom",
              variant === "prose"
                ? "border-collapse text-prose-sm"
                : "text-ui-sm",
              className,
            )}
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
      data-slot="table-header"
      // Its row is not one to point at, so it takes no hover. In a table
      // that fills its pane it stays at the scroller's top, over the current
      // row's lift.
      className={cn(
        "[&_tr]:border-b [&_tr]:hover:bg-transparent group-data-fill/table:sticky group-data-fill/table:top-0 group-data-fill/table:z-2",
        className,
      )}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      // Prose keeps the rule under its last row.
      className={cn(
        "[&_tr:last-child]:border-0 group-data-[variant=prose]/table:[&_tr:last-child]:border-b",
        className,
      )}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className,
      )}
      {...props}
    />
  );
}

function TableRow({
  value,
  className,
  ...props
}: React.ComponentProps<"tr"> & {
  /** The row's key in the table's `selection`. */
  value?: SelectionKey;
}) {
  const { sweepKey, selected } = useRowState(value);
  const row = (
    <tr
      data-slot="table-row"
      data-sweep-key={sweepKey}
      data-state={selected ? "selected" : undefined}
      className={cn(
        // A row's states are drawn as a list box's rows are (ListItem). The
        // current row (aria-current, the one whose details are open beside
        // the table) takes the accent fill, text and bar, flush with the rows
        // round it. A selected row takes no
        // fill, only the pick cue's bar, so the current one stands apart
        // among selected ones; a row that is current as well is drawn as
        // that, its own checkbox showing it selected. The bar is a layer
        // over the first cell reaching up over the rule above it, which a
        // cell's own background stays under, so selected rows in a run read
        // as one stroke, as in a list box. Up rather than down: under the
        // last row it would overflow the scroller by the rule's width.
        // The cue goes on the row's first cell, which may be the caller's: a
        // rule over the row's state that named it (`*:`) would restyle
        // everything under any element that toggles the state. The states set
        // --table-cue on the row instead, and rules under container queries on
        // it draw the cell, at the weight the old rules had (`&&&`); every row
        // sets its own cue, so a table in a cell draws none from the row
        // around it.
        "border-b transition-colors hover:bg-muted/50 group-data-[variant=prose]/table:hover:bg-transparent has-aria-expanded:bg-muted/50 aria-[current=true]:relative aria-[current=true]:z-1 aria-[current=true]:bg-accent aria-[current=true]:text-accent-foreground aria-[current=true]:hover:bg-accent [--table-cue:initial] aria-[current=true]:[--table-cue:current] [@container_style(--table-cue:current)]:[&&>*:first-child]:state-cue data-[state=selected]:not-aria-[current=true]:[--table-cue:picked] [@container_style(--table-cue:picked)]:[&&&>*:first-child]:relative [@container_style(--table-cue:picked)]:[&&&>*:first-child]:before:pointer-events-none [@container_style(--table-cue:picked)]:[&&&>*:first-child]:before:absolute [@container_style(--table-cue:picked)]:[&&&>*:first-child]:before:inset-[-1px_0_0] [@container_style(--table-cue:picked)]:[&&&>*:first-child]:before:pick-cue",
        className,
      )}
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
      data-slot="table-head"
      className={cn(
        // A column's name, in the UI face and in sentence case as the data
        // spells it, quieter than the rows it heads. A checkbox or radio
        // alone in the cell sits on a line no taller than itself, which the
        // row centres as it would the box. On touch, see TableCell.
        "h-row-head bg-muted px-2 text-left align-middle font-semibold whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0 [&:has(>[role=checkbox],>[role=radio])]:leading-none touch:has-[>[role=checkbox],>[role=radio]]:h-touch touch:first:has-[>[role=checkbox],>[role=radio]]:pl-[calc((var(--spacing-touch)-1rem)/2)] touch:last:has-[button:not(.orz-button--size-icon,.orz-button--size-icon-xs,.orz-button--size-icon-sm,.orz-button--size-icon-lg)]:pr-hit-xs",
        "group-data-[variant=prose]/table:h-auto group-data-[variant=prose]/table:bg-transparent group-data-[variant=prose]/table:px-3 group-data-[variant=prose]/table:py-2 group-data-[variant=prose]/table:font-medium group-data-[variant=prose]/table:whitespace-normal group-data-[variant=prose]/table:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        // A checkbox or radio alone in the cell sits on a line no taller than
        // itself, which the row centres as it would the box. On touch a row
        // that holds a control (a box, a select, a button, a field, a
        // TableRowLink) is at least as tall as the control's hit area, so the
        // hit areas of rows one above the other never meet: a cell's height
        // is its least, so the row still grows with what it holds, as a
        // list's min-h-touch lets it; a control is a field's height there,
        // which the cell holds with no padding of its own. At the table's edge
        // a box sits in by the rest of its hit area, what its 16px leave of
        // the touch spacing, since the table's scroller clips: picking rows is
        // what such a table is for. An icon button's own margin leaves that
        // room.
        "h-row px-2 py-1 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&:has(>[role=checkbox],>[role=radio])]:leading-none touch:has-[button,input:not([type=hidden]),select,textarea,a[data-slot=button],[data-slot=table-row-link]]:h-touch touch:has-[button,input:not([type=hidden]),select,textarea,a[data-slot=button],[data-slot=table-row-link]]:py-0 touch:first:has-[>[role=checkbox],>[role=radio]]:pl-[calc((var(--spacing-touch)-1rem)/2)] touch:last:has-[button:not(.orz-button--size-icon,.orz-button--size-icon-xs,.orz-button--size-icon-sm,.orz-button--size-icon-lg)]:pr-hit-xs",
        "group-data-[variant=prose]/table:h-auto group-data-[variant=prose]/table:px-3 group-data-[variant=prose]/table:py-2 group-data-[variant=prose]/table:align-top group-data-[variant=prose]/table:whitespace-normal",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A row's name as a link to the item it stands for. A plain click handled in place keeps the
 * `href` and checks `isPlainClick`.
 */
function TableRowLink({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"a"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="table-row-link"
      // No colour of its own: it takes the row's, or the caller's muted one. A
      // name struck through, a closed item's, keeps its strike under the
      // underline. On touch a hit area on its
      // line; a name cut short clips only along the line there, which would
      // cut the hit area off at its height. A clip is no scroll container, so
      // a link that is a flex or grid item would keep its words' width as its
      // least and never be cut: it may shrink to nothing, as hidden lets it.
      className={cn(
        "relative font-medium outline-none hover:underline focus-visible:underline focus-visible:focus-ring [&.line-through]:hover:[text-decoration-line:underline_line-through] [&.line-through]:focus-visible:[text-decoration-line:underline_line-through] touch:min-w-0 touch:overflow-x-clip touch:overflow-y-visible touch:hit-area-inline",
        className,
      )}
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
      data-slot="table-caption"
      className={cn("mt-2 text-ui-sm text-muted-foreground", className)}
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
