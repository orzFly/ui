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
type TablePurpose = "data" | "prose";

/**
 * Rows of records, or of prose with `purpose="prose"`. Given a `selection` from `useSelection`,
 * each `TableRow` with a `value` takes part in it: a `TableRowSelect` in the row ticks it, Shift
 * ticks the run from the last one, and a press on a box dragged across other rows ticks every
 * row it crosses, or unticks them from a ticked box, scrolling at the scroller's edges on the
 * way. A `TableHeadSelect` ticks them all.
 */
function Table<K extends SelectionKey>({
  purpose = "data",
  selection,
  className,
  onPointerDownCapture,
  ...props
}: React.ComponentProps<"table"> & {
  purpose?: TablePurpose;
  /** The rows ticked, from `useSelection`: rows with a `value` take part, and sweep. */
  selection?: Selection<K>;
}) {
  const rows = useRowSelectionRoot(selection);
  return (
    <RowSelectionContext.Provider value={rows.selection}>
      <div
        data-slot="table-container"
        // Under raymond a table is a list box, sunken on the window colour.
        className="relative w-full overflow-x-auto raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken"
      >
        <table
          data-slot="table"
          data-purpose={purpose}
          className={cn(
            "group/table w-full caption-bottom",
            purpose === "prose"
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
    </RowSelectionContext.Provider>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      // Its row is not one to point at, so it takes no hover.
      className={cn("[&_tr]:border-b [&_tr]:hover:bg-transparent", className)}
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
        "[&_tr:last-child]:border-0 group-data-[purpose=prose]/table:[&_tr:last-child]:border-b raymond:group-data-[purpose=prose]/table:[&_tr:last-child]:border-b-transparent",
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
        // The current row (aria-current, the one whose details are shown)
        // takes the selection's fill without its cue. Under raymond rows
        // carry no rules and no hover, and only the highlight is filled: the
        // current row, or a selected one with no checkbox, since a ticked
        // box is its own mark. The highlight's quiet text and outlined chips
        // take its text colour, as Windows draws them, and inside the row
        // primary and its text colour swap, as in a List's: a filled chip
        // stays a chip, and a mark drawn in primary (a dot, a link) takes the
        // highlight's text colour. The swap goes through --list-highlight,
        // as two properties naming each other would be a cycle and draw
        // nothing.
        "border-b transition-colors hover:bg-muted/50 group-data-[purpose=prose]/table:hover:bg-transparent has-aria-expanded:bg-muted/50 aria-[current=true]:bg-accent aria-[current=true]:hover:bg-accent aria-[current=true]:*:first:state-cue data-[state=selected]:bg-accent data-[state=selected]:text-accent-foreground data-[state=selected]:*:first:state-cue raymond:border-b-transparent raymond:[&:not([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:bg-transparent raymond:[&:not([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:hover:bg-transparent raymond:[&:not([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:has-aria-expanded:bg-transparent raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:text-primary-foreground raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:[--accent:var(--primary)] raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:[--border:var(--primary-foreground)] raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:[--foreground:var(--primary-foreground)] raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:[--muted-foreground:var(--primary-foreground)] raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:[--list-highlight:var(--primary)] raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:[--list-highlight-text:var(--primary-foreground)] raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:*:[--primary:var(--list-highlight-text)] raymond:[&:is([aria-current=true],[data-state=selected]:not(:has([role=checkbox])))]:*:[--primary-foreground:var(--list-highlight)]",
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
        // Under raymond a column header is a raised button in regular weight.
        // A checkbox or radio alone in the cell sits on a line no taller than
        // itself, which the row centres as it would the box. On touch, see
        // TableCell.
        "h-row-head bg-muted px-2 text-left align-middle font-semibold whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0 [&:has(>[role=checkbox],>[role=radio])]:leading-none touch:has-[>[role=checkbox],>[role=radio]]:h-touch touch:first:has-[>[role=checkbox],>[role=radio]]:pl-[calc((var(--spacing-touch)-1rem)/2)] touch:last:has-[button:not([data-size^=icon])]:pr-hit-xs raymond:touch:first:has-[>[role=checkbox],>[role=radio]]:pl-[calc((var(--spacing-touch)-0.8125rem)/2)] raymond:font-normal raymond:shadow-raised",
        "group-data-[purpose=prose]/table:h-auto group-data-[purpose=prose]/table:bg-transparent group-data-[purpose=prose]/table:px-3 group-data-[purpose=prose]/table:py-2 group-data-[purpose=prose]/table:font-medium group-data-[purpose=prose]/table:whitespace-normal group-data-[purpose=prose]/table:text-muted-foreground raymond:group-data-[purpose=prose]/table:bg-(--3d-face) raymond:group-data-[purpose=prose]/table:py-0.5 raymond:group-data-[purpose=prose]/table:text-foreground",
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
        // Under raymond a row is as tight as what it holds. A checkbox or
        // radio alone in the cell sits on a line no taller than itself, which
        // the row centres as it would the box. On touch a row it is in is as
        // tall as its hit area, and at the table's edge a control sits in by
        // the rest of one, what the style's box leaves of the touch spacing,
        // since the table's container clips: picking rows is what such a
        // table is for. An icon button's own margin leaves that room. A row
        // whose name is a TableRowLink is as tall as that link's hit area.
        "h-row px-2 py-1 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&:has(>[role=checkbox],>[role=radio])]:leading-none touch:has-[>[role=checkbox],>[role=radio]]:h-touch touch:has-[[data-slot=table-row-link]]:h-touch touch:first:has-[>[role=checkbox],>[role=radio]]:pl-[calc((var(--spacing-touch)-1rem)/2)] touch:last:has-[button:not([data-size^=icon])]:pr-hit-xs raymond:touch:first:has-[>[role=checkbox],>[role=radio]]:pl-[calc((var(--spacing-touch)-0.8125rem)/2)] raymond:py-0",
        "group-data-[purpose=prose]/table:h-auto group-data-[purpose=prose]/table:px-3 group-data-[purpose=prose]/table:py-2 group-data-[purpose=prose]/table:align-top group-data-[purpose=prose]/table:whitespace-normal raymond:group-data-[purpose=prose]/table:py-1",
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
      // No colour of its own: it takes the row's, the current row's under
      // raymond included, or the caller's muted one. A name struck through, a
      // closed item's, keeps its strike under the underline. Under raymond in
      // regular weight, as its column headers are. On touch a hit area on its
      // line; a name cut short clips only along the line there, which would
      // cut the hit area off at its height. A clip is no scroll container, so
      // a link that is a flex or grid item would keep its words' width as its
      // least and never be cut: it may shrink to nothing, as hidden lets it.
      className={cn(
        "relative font-medium outline-none hover:underline focus-visible:underline focus-visible:focus-ring [&.line-through]:hover:[text-decoration-line:underline_line-through] [&.line-through]:focus-visible:[text-decoration-line:underline_line-through] touch:min-w-0 touch:overflow-x-clip touch:overflow-y-visible touch:hit-area-inline raymond:font-normal",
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
  type TablePurpose,
  TableRow,
  TableRowLink,
  TableRowSelect,
};
