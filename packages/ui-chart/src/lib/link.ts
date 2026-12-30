import * as React from "react";
import type { SelectionLabels } from "./format.ts";
import type { Reading, Via } from "./reading.tsx";
import {
  type ActiveSpan,
  activeOf,
  type Span,
  sameActive,
  sameSpan,
  spanOf,
  type TimeSpan,
} from "./spans.ts";

/** Whether the reader may select, and what is selected: the two go together. */
export type SpanSelection =
  | {
      /**
       * The stretch of time selected, `null` for none: the app's, and drawn as it says. A chart
       * draws what of it lies in its own time.
       */
      selected: TimeSpan | null;
      /**
       * The reader settled on a stretch, in milliseconds, or cleared it: called once, as a press or
       * a key is let go. Given, the chart lets a reader select.
       */
      onSelectedChange: (selected: TimeSpan<number> | null) => void;
    }
  | { selected?: TimeSpan | null; onSelectedChange?: undefined };

export type LinkedChartsOptions = SpanSelection & {
  /**
   * What is read, `null` for nothing. Given, the reading is the app's: the charts only ask, and draw
   * what it says.
   */
  active?: ActiveSpan | null;
  /** What is read changed, whichever chart it is read on, in milliseconds. */
  onActiveChange?: (active: ActiveSpan<number> | null) => void;
};

declare const LINKED: unique symbol;
/** Joins charts, as `useLinkedCharts` gives it; what is in it is the package's own. */
export interface ChartLink {
  readonly [LINKED]: true;
}

/**
 * What a chart takes to be read and selected with. Each is optional by itself, and no two shut one
 * another out in the types: a union of the ways they go together would keep an app from wrapping a
 * chart with `Omit` or `extends`.
 */
export interface SpanProps {
  /**
   * What `useLinkedCharts` gives: what is read and what is selected are then the link's, the same on
   * every chart it is given to, and the chart's own `active`, `selected` and `onSelectedChange` are
   * not looked at.
   */
  link?: ChartLink;
  /** The index in `data` of the row read, `null` for none. Given, the reading is the app's. */
  active?: number | null;
  /**
   * The stretch of time selected, `null` for none: the app's, and drawn as it says. The chart draws
   * what of it lies in its own time.
   */
  selected?: TimeSpan | null;
  /**
   * The reader settled on a stretch, in milliseconds, or cleared it: called once, as a press or a key
   * is let go. Given, the chart lets a reader select. It keeps nothing itself: without `selected`
   * what the reader selects is drawn as they do, and gone once they let go.
   */
  onSelectedChange?: (selected: TimeSpan<number> | null) => void;
}

export interface LinkState {
  /** What is read, on a link: the app's where it holds that (`held`), else a chart's own. */
  active: ActiveSpan<number> | null;
  held: boolean;
  /** The chart the reader reads on: it alone says what. */
  reader: object | null;
  /** The app's, on a link: what is selected, and whether the reader may change it. */
  selected: Span | null;
  selectable: boolean;
  /** What a press or a key held is selecting, until it is let go. */
  draft: Span | null;
  /** What the reader settled last, and the chart they did it on: that one alone says it. */
  said: { by: object; span: Span | null } | null;
}

/** What an app gives a link, as the link keeps it. */
const takenFrom = ({
  selected,
  onSelectedChange,
  active,
}: LinkedChartsOptions): Pick<
  LinkState,
  "held" | "selected" | "selectable"
> => ({
  held: active !== undefined,
  selected: spanOf(selected),
  selectable: onSelectedChange !== undefined,
});

/**
 * What linked charts share, and what a chart by itself holds of a selection beside the app's
 * `selected`. Outside React, so a step of a pointer, or of a drag, draws the charts it is drawn on
 * and not the page around them.
 */
export class Link implements ChartLink {
  declare readonly [LINKED]: true;
  state: LinkState;
  /** Where the last selection began, for a click with Shift to go on from. */
  anchor: number | null = null;
  settled: LinkedChartsOptions["onSelectedChange"];
  private asked: LinkedChartsOptions["onActiveChange"];
  private readonly heard = new Set<() => void>();

  constructor(options: LinkedChartsOptions) {
    // From the first, so the server draws what is selected.
    this.state = {
      ...takenFrom(options),
      active: activeOf(options.active),
      reader: null,
      draft: null,
      said: null,
    };
  }

  /** Takes what the app gives by now. */
  hear(options: LinkedChartsOptions) {
    this.settled = options.onSelectedChange;
    this.asked = options.onActiveChange;
    const { state } = this;
    const next = takenFrom(options);
    const active = next.held ? activeOf(options.active) : state.active;
    if (
      next.held === state.held &&
      next.selectable === state.selectable &&
      sameSpan(next.selected, state.selected) &&
      sameActive(active, state.active)
    )
      return;
    this.set({ ...next, active });
  }

  subscribe = (callback: () => void) => {
    this.heard.add(callback);
    return () => {
      this.heard.delete(callback);
    };
  };
  get = () => this.state;

  private set(next: Partial<LinkState>) {
    this.state = { ...this.state, ...next };
    for (const callback of this.heard) callback();
  }

  /** A chart reads a stretch, or nothing; where the app holds what is read, it is only asked. */
  read(active: ActiveSpan<number> | null, by: object) {
    const { state } = this;
    const reader = active && by;
    const moves = !sameActive(active, state.active);
    if (state.held ? reader !== state.reader : moves || reader !== state.reader)
      this.set(state.held ? { reader } : { active, reader });
    if (moves) this.asked?.(active);
  }

  draft(span: Span) {
    if (!sameSpan(this.state.draft, span)) this.set({ draft: span });
  }

  /** Lets go of what was being selected: `selected` is drawn again. */
  drop() {
    if (this.state.draft !== null) this.set({ draft: null });
  }

  settle(span: Span | null, by: object) {
    this.set({ draft: null, said: { by, span } });
    this.settled?.(span && { start: span[0], end: span[1] });
  }
}

/** A chart's part in a link, or what it holds by itself. */
export interface Selection extends LinkState {
  link: Link;
  /** The chart itself, in what the link says of one. */
  me: object;
}

/**
 * What a chart draws as selected and lets a reader select: the link's where it has one, else its own
 * props'. With no `rows` of any length there is nothing on it to select.
 */
export function useSelection(
  {
    link: shared,
    selected: given,
    onSelectedChange,
  }: Pick<SpanProps, "link" | "selected" | "onSelectedChange">,
  rows: boolean,
): Selection {
  const [alone] = React.useState(() => new Link({}));
  const [me] = React.useState(() => ({}));
  const link = shared ? (shared as Link) : alone;
  React.useLayoutEffect(() => {
    alone.settled = onSelectedChange;
  });
  const state = React.useSyncExternalStore(link.subscribe, link.get, link.get);
  // The same stretch for as long as it is the same time, in whatever form an app writes it anew.
  const [start, end] = spanOf(given) ?? [];
  const selected = React.useMemo<Span | null>(
    () => (start === undefined || end === undefined ? null : [start, end]),
    [start, end],
  );
  return {
    ...state,
    link,
    me,
    selectable:
      rows && (shared ? state.selectable : onSelectedChange !== undefined),
    selected: shared ? state.selected : selected,
  };
}

/**
 * The row a linked chart reads: the one the reader is on where they are on this chart, else the one
 * `rowOf` finds for what is read on another. `activeAt` is what a row of this chart is to the others.
 */
export function useLinkedReading({
  selection: { link, me, active, held, reader },
  count,
  rowOf,
  activeAt,
  onActiveChange,
}: {
  selection: Selection;
  count: number;
  rowOf: (active: ActiveSpan<number>) => number | null;
  activeAt: (row: number) => ActiveSpan<number>;
  onActiveChange: ((active: number | null) => void) | undefined;
}): Reading {
  const [own, setOwn] = React.useState<{ index: number; via: Via } | null>(
    null,
  );
  React.useEffect(
    () => () => {
      // Gone with the pointer on it, it leaves the others nothing to go on drawing.
      if (link.state.reader === me) link.read(null, me);
    },
    [link, me],
  );
  const here = own !== null && active !== null && reader === me;
  // By the row itself, not by its time: a day the clocks jumped over has none to be found by.
  const still =
    here && own.index < count && sameActive(active, activeAt(own.index));
  const index = still ? own.index : active && rowOf(active);
  return {
    index,
    via: here && index !== null && (still || !held) ? own.via : null,
    read: (next, via) => {
      setOwn((last) =>
        next === null
          ? null
          : last?.index === next && last.via === via
            ? last
            : { index: next, via },
      );
      link.read(next === null ? null : activeAt(next), me);
      if (next !== index) onActiveChange?.(next);
    },
  };
}

/** What a screen reader hears of the selection, on the chart it was settled on: what the app holds. */
export function selectionText(
  { said, me, selected }: Selection,
  write: (span: Span) => string,
  labels: SelectionLabels,
): string {
  if (said?.by !== me) return "";
  if (selected !== null) return labels.selected(write(selected));
  return said.span === null ? labels.cleared : "";
}
