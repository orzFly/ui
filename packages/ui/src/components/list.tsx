"use client";

import "#base/list.css";
import "#look/list.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import type { Selection } from "../hooks/use-selection.ts";
import { partClass, slotOf } from "../names/index.ts";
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
 * What a list is for, which decides how it draws its rows. `listbox` holds
 * things to pick and marks the ones picked; `menu` holds actions and marks
 * only the one under the pointer; `collection` holds things the user keeps,
 * each row carrying its own actions, and marks none. Places to go are a
 * `NavList` or a `TabNav`.
 * The variant says nothing to a screen reader: the markup inside says that.
 */
type ListVariant = "listbox" | "menu" | "collection";

/** Which way a list's rows run: down the page, or along it. */
type ListOrientation = "vertical" | "horizontal";

// A row draws for the nearest List, which hands it the variant and orientation it carries as its
// own classes (list.css): a list in another list's row draws its own rows.
const ListContext = React.createContext<{
  variant: ListVariant;
  orientation: ListOrientation;
}>({ variant: "listbox", orientation: "vertical" });

/**
 * A list's frame: the element its rows and group labels sit in. With
 * `asChild` it is the caller's own element; the `ul`s go inside. Given a
 * `selection` from `useSelection`, each `ListItem` with a `value` takes part
 * in it, as a `Table`'s rows do: a `ListItemSelect` in the row ticks it,
 * Shift the run from the last one, and a drag from it sweeps the rows it
 * crosses.
 */
function List<K extends SelectionKey>({
  variant,
  orientation = "vertical",
  framed = false,
  asChild = false,
  selection,
  className,
  onPointerDownCapture,
  ...props
}: React.ComponentProps<"div"> & {
  variant: ListVariant;
  orientation?: ListOrientation;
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
    () => ({ variant, orientation }),
    [variant, orientation],
  );
  const rows = useRowSelectionRoot(selection);
  return (
    <ListContext.Provider value={context}>
      <RowSelectionContext.Provider value={rows.selection}>
        <Comp
          data-slot={slotOf("list")}
          data-framed={framed || undefined}
          className={clsx(
            partClass("list", { variant, orientation }),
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
  const { variant, orientation } = React.useContext(ListContext);
  const state = useRowState(value);
  const Comp = asChild ? Slot.Root : "div";
  const row = (
    <Comp
      data-slot={slotOf("list-item")}
      data-sweep-key={state.sweepKey}
      data-current={current || undefined}
      data-selected={(selected ?? state.selected) || undefined}
      data-highlighted={highlighted || undefined}
      className={clsx(
        partClass("list-item", { variant, orientation }),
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
  const Comp = asChild ? Slot.Root : "h2";
  return (
    <Comp
      data-slot={slotOf("list-label")}
      className={clsx(partClass("list-label"), className)}
      {...props}
    />
  );
}

export { List, ListItem, ListItemSelect, ListLabel, type ListVariant };
