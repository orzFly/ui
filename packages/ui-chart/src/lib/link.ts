import * as React from "react";
import type { SelectionLabels } from "./format.ts";
import { type Span, sameSpan, spanOf, type TimeSpan } from "./spans.ts";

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

export interface LinkState {
  /** What a press or a key held is selecting, until it is let go. */
  draft: Span | null;
  /** What the reader settled last, and the chart they did it on: that one alone says it. */
  said: { by: object; span: Span | null } | null;
}

/**
 * What a chart holds of a selection beside the app's `selected`. Outside React, so a step of a drag
 * draws the charts it is drawn on and not the page around them.
 */
export class Link {
  state: LinkState = { draft: null, said: null };
  /** Where the last selection began, for a click with Shift to go on from. */
  anchor: number | null = null;
  settled: ((selected: TimeSpan<number> | null) => void) | undefined;
  private readonly heard = new Set<() => void>();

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

/** A chart's selection, as its marks and its gestures need it. */
export interface Selection extends LinkState {
  link: Link;
  /** The chart itself, in what the link says of one. */
  me: object;
  /** Whether the reader may select. */
  selectable: boolean;
  /** The app's, whatever is being selected. */
  selected: Span | null;
}

/** The selection of a chart; with no `rows` of any length there is nothing on it to select. */
export function useSelection(
  { selected: given, onSelectedChange }: SpanSelection,
  rows: boolean,
): Selection {
  const [link] = React.useState(() => new Link());
  const [me] = React.useState(() => ({}));
  React.useLayoutEffect(() => {
    link.settled = onSelectedChange;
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
    selectable: rows && onSelectedChange !== undefined,
    selected,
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
