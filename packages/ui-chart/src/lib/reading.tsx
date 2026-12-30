import { windowOf } from "@orz/ui/lib/other-window";
import * as React from "react";
import type { Point, Selecting } from "./selecting.ts";

/** How the row being read came to be read. */
export type Via = "pointer" | "touch" | "keys";

export interface Reading {
  /** The row read, or `null`. */
  index: number | null;
  /** How this chart came to read it; `null` where the app, or a chart beside it, set it. */
  via: Via | null;
  /** Reads a row, or none, as an input of `via` asks. */
  read: (index: number | null, via: Via) => void;
}

/**
 * The row a chart reads: its own, or the app's `active` once given, which the inputs then
 * only ask to change through `onActiveChange`, called when the row would change.
 */
export function useReading({
  active,
  onActiveChange,
  count,
}: {
  active: number | null | undefined;
  onActiveChange: ((active: number | null) => void) | undefined;
  count: number;
}): Reading {
  const [own, setOwn] = React.useState<{
    index: number | null;
    via: Via | null;
  }>({ index: null, via: null });
  const wanted = active === undefined ? own.index : active;
  const index =
    wanted !== null && wanted >= 0 && wanted < count ? wanted : null;
  return {
    index,
    via: index !== null && own.index === index ? own.via : null,
    read: (next, via) => {
      const how = next === null ? null : via;
      setOwn((last) =>
        last.index === next && last.via === how
          ? last
          : { index: next, via: how },
      );
      if (next !== index) onActiveChange?.(next);
    },
  };
}

/** Whether the focus came by keyboard: a click's focus reads nothing. */
function focusVisible(element: Element) {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/**
 * Whether a key or a press is made with Alt, Ctrl or ⌘ held, and so is the browser's: Alt and ←
 * goes back a page, Ctrl and Home to its top. Shift is a chart's own, to select with.
 */
export const isShortcut = (event: {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}) => event.altKey || event.ctrlKey || event.metaKey;

/**
 * Asks `take` at each Escape pressed with the focus in `ref`, and keeps the key from everything
 * else where it returns true. Caught on its way down from the window: a Dialog around the chart
 * hears it on the document in the same phase, and would close before a handler on the chart ran.
 * With Alt, Ctrl or ⌘ held as well, unlike any other key: the Dialog closes on it all the same.
 */
export function useEscape(
  ref: React.RefObject<HTMLElement | null>,
  take: () => boolean,
) {
  const latest = React.useRef(take);
  latest.current = take;
  React.useEffect(() => {
    const view = windowOf(ref.current);
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !ref.current) return;
      if (!event.composedPath().includes(ref.current)) return;
      if (!latest.current()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    view.addEventListener("keydown", key, true);
    return () => view.removeEventListener("keydown", key, true);
  }, [ref]);
}

/**
 * The handlers of the element around a chart's plot, through which a pointer, a finger and the
 * keys read a row. A pointer reads the row under it and stops off the plot; a finger reads the
 * row it presses, follows a drag, keeps the row once lifted, and lets it go on a second press of
 * it or a press anywhere off the plot; the keys read the last row on a focus from the keyboard,
 * step by `layout`, and stop on Escape or when the focus goes. `rowAt` finds the row under an
 * event, `null` off the plot; `focusable` is the element that takes the focus. With `selecting`
 * they select as well, and a finger's second press lets a row go only as it clears it.
 */
export function useReadingInput<T extends HTMLElement>({
  reading,
  count,
  layout = "row",
  rowAt,
  focusable,
  plotRef,
  selecting,
}: {
  reading: Reading;
  count: number;
  layout?: KeyLayout;
  rowAt: (event: Point) => number | null;
  focusable: (target: EventTarget) => boolean;
  plotRef: React.RefObject<T | null>;
  selecting?: Selecting;
}) {
  const { index, via } = reading;
  const touching = React.useRef(false);
  const latest = React.useRef(reading);
  latest.current = reading;
  React.useEffect(() => {
    if (via !== "touch") return;
    const away = (event: PointerEvent) => {
      if (plotRef.current?.contains(event.target as Node)) return;
      latest.current.read(null, "touch");
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [via, plotRef]);
  // Nothing read, Escape is the page's: a dialog's to close.
  useEscape(plotRef, () => {
    if (selecting?.escape()) return true;
    if (index === null) return false;
    reading.read(null, "keys");
    return true;
  });
  const lift = () => {
    touching.current = false;
  };
  return {
    onPointerDown: (event: React.PointerEvent<T>) => {
      const row = rowAt(event);
      selecting?.press(event, row);
      if (event.pointerType !== "touch") return;
      if (row === null) {
        if (via === "touch") reading.read(null, "touch");
        return;
      }
      touching.current = true;
      const again = !selecting && via === "touch" && index === row;
      reading.read(again ? null : row, "touch");
    },
    onPointerMove: (event: React.PointerEvent<T>) => {
      if (selecting?.dragging()) return;
      if (event.pointerType === "touch") {
        const row = touching.current ? rowAt(event) : null;
        if (row !== null) reading.read(row, "touch");
        return;
      }
      const row = rowAt(event);
      if (row !== null) reading.read(row, "pointer");
      else if (via === "pointer") reading.read(null, "pointer");
    },
    onPointerLeave: (event: React.PointerEvent<T>) => {
      if (selecting?.dragging()) return;
      if (event.pointerType !== "touch" && via === "pointer") {
        reading.read(null, "pointer");
      }
    },
    onPointerUp: lift,
    onPointerCancel: lift,
    onKeyUp: selecting?.settle,
    onKeyDown: (event: React.KeyboardEvent<T>) => {
      if (isShortcut(event) || selecting?.keyDown(event)) return;
      const next = keyTarget(event.key, index, count, layout);
      if (next === undefined) return;
      event.preventDefault();
      reading.read(next, "keys");
    },
    onFocus: (event: React.FocusEvent<T>) => {
      if (!focusable(event.target) || index !== null || count === 0) return;
      if (focusVisible(event.target)) reading.read(count - 1, "keys");
    },
    onBlur: (event: React.FocusEvent<T>) => {
      selecting?.settle();
      if (focusable(event.target) && via === "keys") reading.read(null, "keys");
    },
  };
}

/** How a chart's keys move: along its rows, down its rows too, or about a grid of weeks. */
export type KeyLayout = "row" | "column" | "weeks";

/**
 * The row a key moves the reading to, from `index` (the last row when none is read), among
 * `count`: `undefined` for a key that moves nothing. ← and → step a row; in a `column` ↑ and ↓
 * do too; in `weeks`, a column a week and a row a day of the week, ← and → step a week and ↑
 * and ↓ a day. Home and End go to either end.
 */
export function keyTarget(
  key: string,
  index: number | null,
  count: number,
  layout: KeyLayout = "row",
): number | undefined {
  if (count === 0) return undefined;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const across = layout === "weeks" ? 7 : 1;
  const down = layout === "row" ? undefined : 1;
  const steps: Record<string, number | undefined> = {
    ArrowLeft: -across,
    ArrowRight: across,
    ArrowUp: down && -down,
    ArrowDown: down,
  };
  const step = steps[key];
  if (step === undefined) return undefined;
  return Math.min(count - 1, Math.max(0, (index ?? count - 1) + step));
}

/** A plot's box in the chart's own px. */
export interface PlotBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Whether a point lies on the plot. */
export const onPlot = (x: number, y: number, plot: PlotBox) =>
  x >= plot.x &&
  x <= plot.x + plot.width &&
  y >= plot.y &&
  y <= plot.y + plot.height;

/** The bucket under `x` among `count` laid side by side across `from` to `from + length`. */
export function bandAt(
  x: number,
  from: number,
  length: number,
  count: number,
): number {
  const index = Math.floor(((x - from) / length) * count);
  return Math.min(count - 1, Math.max(0, index));
}

/** The sample nearest `x`, by the samples' x, which run left to right. */
export function nearestAt(x: number, xs: readonly number[]): number {
  let low = 0;
  let high = xs.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((xs[middle] as number) < x) low = middle + 1;
    else high = middle;
  }
  // `low` is the first at or past x; the one before may be nearer.
  if (low > 0 && x - (xs[low - 1] as number) <= (xs[low] as number) - x) {
    return low - 1;
  }
  return low;
}
