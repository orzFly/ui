"use client";

import "#base/list.css";
import "#look/list.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import type { Selection } from "../hooks/use-selection.ts";
import { partClass, slotOf } from "../names/index.ts";
import { Checkbox, SelectSlot } from "./checkbox.tsx";
import { type Beside, besideFrom } from "./responsive.ts";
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

/** The selection a `ListSet` was given, for the lists straight in it. */
const ListSetContext = React.createContext<Selection<SelectionKey> | null>(
  null,
);

/** Marks what holds a selection with anything in it, for the boxes that stand in for an icon. */
const isSelecting = (
  selection: { selected: readonly unknown[] } | undefined,
) => (selection && selection.selected.length > 0 ? "" : undefined);

/**
 * A list's frame: the element its rows and group labels sit in. With
 * `asChild` it is the caller's own element; the `ul`s go inside. Given a
 * `selection` from `useSelection`, each `ListItem` with a `value` takes part
 * in it, as a `Table`'s rows do: a `ListItemSelect` in the row ticks it,
 * Shift the run from the last one, and a drag from it sweeps the rows it
 * crosses.
 *
 * While a row is open (`ListItem`'s `current`) the others of a `framed` list
 * step back from it, which the list knows by the row being in the page: one
 * that mounts only the rows near the screen keeps the open one mounted.
 */
function List<K extends SelectionKey>({
  variant,
  orientation = "vertical",
  framed = false,
  beside = false,
  asChild = false,
  selection,
  className,
  onPointerDownCapture,
  ...props
}: React.ComponentProps<"div"> & {
  variant: ListVariant;
  orientation?: ListOrientation;
  /** Its rows as blocks laid in a groove of the list's own, rather than on what holds it. */
  framed?: boolean;
  /**
   * What a row opens stands at the end of the list, always or from a breakpoint up: the open row
   * points at it. Its point is 12px past the list's own edge and the focus ring 2px past that, so
   * what scrolls the list leaves 14px of padding. Left out where the item takes the list's place,
   * on a phone say.
   */
  beside?: Beside;
  asChild?: boolean;
  /** The rows ticked, from `useSelection`: rows with a `value` take part, and sweep. */
  selection?: Selection<K>;
}) {
  const Comp = asChild ? Slot.Root : "div";
  const context = React.useMemo(
    () => ({ variant, orientation }),
    [variant, orientation],
  );
  const set = React.useContext(ListSetContext);
  const rows = useRowSelectionRoot(selection);
  return (
    <ListContext.Provider value={context}>
      <RowSelectionContext.Provider value={rows.selection ?? set}>
        <ListSetContext.Provider value={null}>
          <Comp
            data-slot={slotOf("list")}
            data-framed={framed || undefined}
            data-selecting={isSelecting(selection)}
            className={clsx(
              partClass("list", {
                variant,
                orientation,
                beside: besideFrom(beside),
              }),
              className,
            )}
            onPointerDownCapture={chain(
              onPointerDownCapture,
              rows.onPointerDownCapture,
            )}
            {...props}
          />
        </ListSetContext.Provider>
      </RowSelectionContext.Provider>
    </ListContext.Provider>
  );
}

/**
 * Several framed `List`s that are one: the days of a mailbox, a feed's groups. While a row of one
 * is open the rows of them all step back from it. Given a `selection` it is every list's, so a
 * run ticked with Shift and a drag down the boxes cross from one into the next. With `asChild` it
 * is the caller's own element.
 */
function ListSet<K extends SelectionKey>({
  asChild = false,
  selection,
  className,
  onPointerDownCapture,
  ...props
}: React.ComponentProps<"div"> & {
  asChild?: boolean;
  /** The rows ticked, from `useSelection`, over every list in the set. */
  selection?: Selection<K>;
}) {
  const Comp = asChild ? Slot.Root : "div";
  const rows = useRowSelectionRoot(selection);
  return (
    <ListSetContext.Provider value={rows.selection}>
      <Comp
        data-slot={slotOf("list-set")}
        data-selecting={isSelecting(selection)}
        className={clsx(partClass("list-set"), className)}
        onPointerDownCapture={chain(
          onPointerDownCapture,
          rows.onPointerDownCapture,
        )}
        {...props}
      />
    </ListSetContext.Provider>
  );
}

/**
 * A row. `current` marks the row whose item is open, `selected` the rows
 * ticked or picked, and `highlighted` the row the keys are on in a list whose
 * focus stays in a field, as a search box's results: a shape, a colour and a
 * ring, so one row can wear all three. The open one stands up from the rest,
 * and where its list says so (`beside`) points at what it opened; it moves no
 * other row. None of them speaks to a screen reader: the caller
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
  /** The row whose item is open: the mail being read. */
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
 *
 * Given an `icon`, the row's own, a sender's face say, it stands where the icon does, as a
 * `SelectSlot`: the box shows while the pointer is on the row, while it is ticked or has the
 * focus, and on a touch screen on every row once one is ticked. The icon is hidden from a screen
 * reader.
 */
function ListItemSelect({
  icon,
  onClick,
  ...props
}: Omit<
  React.ComponentProps<typeof Checkbox>,
  "checked" | "defaultChecked" | "onCheckedChange"
> & { icon?: React.ReactNode }) {
  const box = useRowSelect(
    "ListItemSelect",
    "a ListItem with a value, in a List given a selection",
    onClick,
  );
  const given = {
    "data-sweep-start": "",
    ...props,
    checked: box.checked,
    onClick: box.onClick,
  };
  return icon === undefined ? (
    <Checkbox {...given} />
  ) : (
    <SelectSlot icon={icon} {...given} />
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

export {
  type Beside,
  List,
  ListItem,
  ListItemSelect,
  ListLabel,
  ListSet,
  type ListVariant,
};
