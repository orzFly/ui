"use client";

import { Slot } from "radix-ui";
import * as React from "react";

import type { Selection } from "../hooks/use-selection.ts";
import { cn } from "../lib/utils.ts";
import { Checkbox } from "./checkbox.tsx";
import { GROUP_LABEL } from "./group-label.ts";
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
 * What a list is for, which decides how each style draws it. `listbox` holds
 * things to pick and marks the ones picked; `menu` holds actions and marks
 * only the one under the pointer; `collection` holds things the user keeps,
 * each row carrying its own actions, and marks none. Places to go are a
 * `NavList` or a `TabNav`.
 * The purpose says nothing to a screen reader: the markup inside says that.
 */
type ListPurpose = "listbox" | "menu" | "collection";

const ListContext = React.createContext<{
  purpose: ListPurpose;
  orientation: "vertical" | "horizontal";
}>({ purpose: "listbox", orientation: "vertical" });

// A framed list clips its rows' fills to its corners. Under raymond a
// listbox's or a collection's well already is its frame, and drops the border.
const FRAMED = "overflow-hidden rounded-frame border";

// A listbox's open row and its highlighted one take the accent fill, text and
// tick that a menu's or a table's highlighted row takes; the open row also
// lifts off the list, its shadow laid over the row below. A picked row takes
// no fill, so the open one stands apart among picked ones, only the pick cue's
// bar; a row that is open or highlighted as well is drawn as that, its own
// checkbox showing it picked.
// Under raymond a listbox is a sunken white well whose open, highlighted and
// picked rows fill with the highlight, as a list box draws them, and its
// bevel stands in for any border the caller gave the frame. A picked row
// beside a ticked box takes the face instead, as Windows draws a selection
// that is not the focused one, and leaves the highlight to the open row: the
// box already marks it, where the face alone barely parts from the well. A
// menu sits on the face, its rows filling with the highlight only under the
// pointer. The highlight's
// text colour reaches a row's quiet text through --muted-foreground, and
// inside the row primary and its text colour swap, so a mark drawn in
// primary (an unread dot, a count) stays seen on the highlight; the swap
// goes through --list-highlight, as two properties naming each other would
// be a cycle and draw nothing. A highlighted row's focus rectangle takes the
// highlight's text colour, as the black one vanishes on it.
// A collection's rows are parted by a rule; under raymond it is a list view,
// a sunken white well whose rows sit on it unruled, their padding its own.
const FRAME: Record<ListPurpose, Record<"vertical" | "horizontal", string>> = {
  listbox: {
    vertical:
      "raymond:border-0 raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken",
    horizontal:
      "raymond:border-0 raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken",
  },
  menu: {
    vertical: "raymond:bg-(--3d-face)",
    horizontal: "raymond:bg-(--3d-face)",
  },
  collection: {
    vertical:
      "raymond:border-0 raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken",
    horizontal:
      "raymond:border-0 raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken",
  },
};

// Literal, not built from a shared string: Tailwind only generates the
// classes it finds written out.
const ITEM: Record<ListPurpose, Record<"vertical" | "horizontal", string>> = {
  listbox: {
    vertical:
      "rounded-item transition-colors hover:bg-accent/60 data-current:relative data-current:z-1 data-current:bg-accent data-current:text-accent-foreground data-current:state-cue data-current:shadow-surface data-highlighted:bg-accent data-highlighted:text-accent-foreground data-highlighted:state-cue data-selected:not-data-current:not-data-highlighted:pick-cue raymond:border-transparent raymond:transition-none raymond:hover:bg-transparent raymond:data-current:shadow-none raymond:data-selected:not-data-current:has-[[role=checkbox],[type=checkbox]]:bg-(--3d-face) raymond:data-current:bg-primary raymond:data-current:text-primary-foreground raymond:data-current:[--ring:var(--primary-foreground)] raymond:data-current:[--foreground:var(--primary-foreground)] raymond:data-current:[--muted-foreground:var(--primary-foreground)] raymond:data-current:[--border:var(--primary-foreground)] raymond:data-current:[--list-highlight:var(--primary)] raymond:data-current:[--list-highlight-text:var(--primary-foreground)] raymond:data-current:*:[--primary:var(--list-highlight-text)] raymond:data-current:*:[--primary-foreground:var(--list-highlight)] raymond:data-highlighted:bg-primary raymond:data-highlighted:text-primary-foreground raymond:data-highlighted:[--ring:var(--primary-foreground)] raymond:data-highlighted:[--foreground:var(--primary-foreground)] raymond:data-highlighted:[--muted-foreground:var(--primary-foreground)] raymond:data-highlighted:[--border:var(--primary-foreground)] raymond:data-highlighted:[--list-highlight:var(--primary)] raymond:data-highlighted:[--list-highlight-text:var(--primary-foreground)] raymond:data-highlighted:*:[--primary:var(--list-highlight-text)] raymond:data-highlighted:*:[--primary-foreground:var(--list-highlight)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:bg-primary raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:text-primary-foreground raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--ring:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--foreground:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--muted-foreground:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--border:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--list-highlight:var(--primary)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--list-highlight-text:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:*:[--primary:var(--list-highlight-text)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:*:[--primary-foreground:var(--list-highlight)]",
    horizontal:
      "rounded-item transition-colors hover:bg-accent/60 data-current:relative data-current:z-1 data-current:bg-accent data-current:text-accent-foreground data-current:state-cue data-current:shadow-surface data-highlighted:bg-accent data-highlighted:text-accent-foreground data-highlighted:state-cue data-selected:not-data-current:not-data-highlighted:pick-cue raymond:border-transparent raymond:transition-none raymond:hover:bg-transparent raymond:data-current:shadow-none raymond:data-selected:not-data-current:has-[[role=checkbox],[type=checkbox]]:bg-(--3d-face) raymond:data-current:bg-primary raymond:data-current:text-primary-foreground raymond:data-current:[--ring:var(--primary-foreground)] raymond:data-current:[--foreground:var(--primary-foreground)] raymond:data-current:[--muted-foreground:var(--primary-foreground)] raymond:data-current:[--border:var(--primary-foreground)] raymond:data-current:[--list-highlight:var(--primary)] raymond:data-current:[--list-highlight-text:var(--primary-foreground)] raymond:data-current:*:[--primary:var(--list-highlight-text)] raymond:data-current:*:[--primary-foreground:var(--list-highlight)] raymond:data-highlighted:bg-primary raymond:data-highlighted:text-primary-foreground raymond:data-highlighted:[--ring:var(--primary-foreground)] raymond:data-highlighted:[--foreground:var(--primary-foreground)] raymond:data-highlighted:[--muted-foreground:var(--primary-foreground)] raymond:data-highlighted:[--border:var(--primary-foreground)] raymond:data-highlighted:[--list-highlight:var(--primary)] raymond:data-highlighted:[--list-highlight-text:var(--primary-foreground)] raymond:data-highlighted:*:[--primary:var(--list-highlight-text)] raymond:data-highlighted:*:[--primary-foreground:var(--list-highlight)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:bg-primary raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:text-primary-foreground raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--ring:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--foreground:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--muted-foreground:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--border:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--list-highlight:var(--primary)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:[--list-highlight-text:var(--primary-foreground)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:*:[--primary:var(--list-highlight-text)] raymond:data-selected:not-has-[[role=checkbox],[type=checkbox]]:*:[--primary-foreground:var(--list-highlight)]",
  },
  menu: {
    vertical:
      "rounded-item transition-colors hover:bg-accent hover:state-cue focus-visible:bg-accent focus-visible:state-cue raymond:transition-none raymond:hover:bg-primary raymond:hover:text-primary-foreground raymond:hover:[--foreground:var(--primary-foreground)] raymond:hover:[--muted-foreground:var(--primary-foreground)] raymond:hover:[--border:var(--primary-foreground)] raymond:focus-visible:bg-primary raymond:focus-visible:text-primary-foreground raymond:focus-visible:[--foreground:var(--primary-foreground)] raymond:focus-visible:[--muted-foreground:var(--primary-foreground)] raymond:focus-visible:[--border:var(--primary-foreground)]",
    horizontal:
      "rounded-item transition-colors hover:bg-accent hover:state-cue focus-visible:bg-accent focus-visible:state-cue raymond:transition-none raymond:hover:bg-primary raymond:hover:text-primary-foreground raymond:hover:[--foreground:var(--primary-foreground)] raymond:hover:[--muted-foreground:var(--primary-foreground)] raymond:hover:[--border:var(--primary-foreground)] raymond:focus-visible:bg-primary raymond:focus-visible:text-primary-foreground raymond:focus-visible:[--foreground:var(--primary-foreground)] raymond:focus-visible:[--muted-foreground:var(--primary-foreground)] raymond:focus-visible:[--border:var(--primary-foreground)]",
  },
  collection: {
    vertical: "not-first:border-t raymond:border-t-0 raymond:px-1.5",
    horizontal: "not-first:border-l raymond:border-l-0 raymond:px-1.5",
  },
};

const LABEL: Record<ListPurpose, string> = {
  listbox: `${GROUP_LABEL} raymond:font-bold raymond:text-foreground`,
  menu: `${GROUP_LABEL} raymond:text-foreground`,
  collection: `${GROUP_LABEL} raymond:font-bold raymond:text-foreground`,
};

/**
 * A list's frame: the element its rows and group labels sit in, which a
 * style may draw as a well. With `asChild` it is the caller's own element;
 * the `ul`s go inside. A list that scrolls puts its scroller inside the
 * frame: a well's bevel is an inset shadow, which a scroller would paint its
 * rows over. Given a `selection` from `useSelection`, each `ListItem` with a
 * `value` takes part in it, as a `Table`'s rows do: a `ListItemSelect` in
 * the row ticks it, Shift the run from the last one, and a drag from it
 * sweeps the rows it crosses.
 */
function List<K extends SelectionKey>({
  purpose,
  orientation = "vertical",
  framed = false,
  asChild = false,
  selection,
  className,
  onPointerDownCapture,
  ...props
}: React.ComponentProps<"div"> & {
  purpose: ListPurpose;
  orientation?: "vertical" | "horizontal";
  /**
   * Set in the flow of a surface (a card, a sheet, a pane) rather than filling a column, framed
   * on its own.
   */
  framed?: boolean;
  asChild?: boolean;
  /** The rows ticked, from `useSelection`: rows with a `value` take part, and sweep. */
  selection?: Selection<K>;
}) {
  const Comp = asChild ? Slot.Root : "div";
  const context = React.useMemo(
    () => ({ purpose, orientation }),
    [purpose, orientation],
  );
  const rows = useRowSelectionRoot(selection);
  return (
    <ListContext.Provider value={context}>
      <RowSelectionContext.Provider value={rows.selection}>
        <Comp
          data-slot="list"
          data-purpose={purpose}
          data-orientation={orientation}
          className={cn(
            "text-ui",
            framed && FRAMED,
            FRAME[purpose][orientation],
            className,
          )}
          onPointerDownCapture={chain(
            onPointerDownCapture,
            rows.onPointerDownCapture,
          )}
          {...props}
        />
      </RowSelectionContext.Provider>
    </ListContext.Provider>
  );
}

/**
 * A row. In a listbox, `current` marks the row whose item is open beside the
 * list, `selected` the rows ticked or picked, and `highlighted` the row the
 * keys are on in a list whose focus stays in a field, as a search box's
 * results; a row that is current or highlighted is drawn as that, whether or
 * not it is picked too. None of them speaks to a screen reader: the caller
 * still sets `aria-current` on the row's link or button, `aria-selected`, or a
 * checkbox. With `asChild` the row is the caller's button or `li`; a
 * collection's row is the `li`, the rule between rows going on each one after
 * the first. In a `List` given a `selection`, `value` is the row's key in it.
 */
function ListItem({
  current = false,
  selected,
  highlighted = false,
  asChild = false,
  value,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  /** The row whose item is open beside the list: the mail being read. */
  current?: boolean;
  /** A row ticked or picked; by default, whether `value` is in the list's `selection`. */
  selected?: boolean;
  /** The row the keys are on while focus stays in a field. */
  highlighted?: boolean;
  asChild?: boolean;
  /** The row's key in the list's `selection`. */
  value?: SelectionKey;
}) {
  const { purpose, orientation } = React.useContext(ListContext);
  const state = useRowState(value);
  const Comp = asChild ? Slot.Root : "div";
  const row = (
    <Comp
      data-slot="list-item"
      data-sweep-key={state.sweepKey}
      data-current={current || undefined}
      data-selected={(selected ?? state.selected) || undefined}
      data-highlighted={highlighted || undefined}
      className={cn(
        "outline-none focus-visible:focus-ring-inset",
        ITEM[purpose][orientation],
        // On touch a row that holds a control, or is one, is the touch
        // spacing tall, so the targets of rows stacked stand that far apart
        // and none shares a tap.
        orientation === "vertical" &&
          "touch:has-[button,a[href],input,[role=checkbox]]:min-h-touch touch:[&:is(button,a[href])]:min-h-touch",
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
 * The row's box to tick, as `TableRowSelect`: Shift ticks the run from the last one, a drag from
 * it sweeps. Name it with `aria-label`. In a `ListItem` with a `value`, in a `List` given a
 * `selection`.
 */
function ListItemSelect({
  onClick,
  ...props
}: Omit<
  React.ComponentProps<typeof Checkbox>,
  "checked" | "defaultChecked" | "onCheckedChange"
>) {
  const box = useRowSelect(
    "ListItemSelect",
    "a ListItem with a value, in a List given a selection",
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
 * A heading between a list's groups. `asChild` renders the heading element the page's outline
 * needs (`h3`).
 */
function ListLabel({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"h2"> & { asChild?: boolean }) {
  const { purpose } = React.useContext(ListContext);
  const Comp = asChild ? Slot.Root : "h2";
  return (
    <Comp
      data-slot="list-label"
      className={cn(LABEL[purpose], className)}
      {...props}
    />
  );
}

export { List, ListItem, ListItemSelect, ListLabel, type ListPurpose };
