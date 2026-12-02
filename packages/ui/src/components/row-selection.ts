import * as React from "react";

import type { Selection } from "../hooks/use-selection.ts";
import { useSweepSelect } from "../hooks/use-sweep-select.ts";

/** A row's key in a view's `selection`: the list's own, a string or a number. */
export type SelectionKey = string | number;

/** The selection a `Table` or a `List` was given, for the rows and boxes in it. */
export const RowSelectionContext =
  React.createContext<Selection<SelectionKey> | null>(null);

/** The `value` of the row a box stands in. */
export const RowValueContext = React.createContext<SelectionKey | undefined>(
  undefined,
);

/**
 * A view's side of its rows' selection: what its rows and boxes read, and the handler that
 * sweeps them, for the element that holds the rows.
 */
export function useRowSelectionRoot<K extends SelectionKey>(
  given: Selection<K> | undefined,
): {
  selection: Selection<SelectionKey> | null;
  onPointerDownCapture:
    | ((event: React.PointerEvent<HTMLElement>) => void)
    | undefined;
} {
  // The rows' keys come back from the page as strings; a sweep reads them
  // back to the list's own, built when one first needs it.
  const index = React.useRef<{
    keys: readonly SelectionKey[];
    byText: Map<string, SelectionKey>;
  }>(undefined);
  const selection = (given ?? null) as Selection<SelectionKey> | null;
  const sweep = useSweepSelect<SelectionKey>({
    isSelected: (key) => selection?.isSelected(key) ?? false,
    paint: (keys, on) => selection?.paint(keys, on),
    parse: (raw) => {
      const keys = selection?.keys ?? [];
      if (index.current?.keys !== keys)
        index.current = {
          keys,
          byText: new Map(keys.map((key) => [String(key), key])),
        };
      return index.current.byText.get(raw) ?? raw;
    },
  });
  return {
    selection,
    onPointerDownCapture: selection ? sweep.onPointerDownCapture : undefined,
  };
}

/** The caller's handler, then the view's. */
export function chain<E>(
  own: ((event: E) => void) | undefined,
  view: ((event: E) => void) | undefined,
): ((event: E) => void) | undefined {
  if (!own || !view) return own ?? view;
  return (event) => {
    own(event);
    view(event);
  };
}

/** What a row with `value` reads from the view around it. */
export function useRowState(value: SelectionKey | undefined) {
  const selection = React.useContext(RowSelectionContext);
  if (!selection || value === undefined)
    return { sweepKey: undefined, selected: undefined };
  return {
    sweepKey: String(value),
    selected: selection.isSelected(value),
  };
}

/**
 * A row's box: whether it is ticked, and its click, which ticks it, or the run from the last
 * one with Shift. Throws, naming `place`, outside a row with a value in a view given a selection.
 */
export function useRowSelect(
  part: string,
  place: string,
  onClick: ((event: React.MouseEvent<HTMLButtonElement>) => void) | undefined,
) {
  const selection = React.useContext(RowSelectionContext);
  const value = React.useContext(RowValueContext);
  if (!selection || value === undefined)
    throw new Error(`${part} must be in ${place}.`);
  return {
    checked: selection.isSelected(value),
    onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(event);
      if (!event.defaultPrevented)
        selection.toggle(value, { extend: event.shiftKey });
    },
  };
}
