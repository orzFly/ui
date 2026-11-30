import { useId, useLayoutEffect, useState } from "react";
import { useLentTitleBar } from "./title-bar.tsx";
import type { ContentSource } from "./types.ts";

/** A rendered view of the source, or its text as written. */
export type ContentView = "rendered" | "source";

/**
 * Which view a renderer shows of `source`, for one that draws it rendered and as written:
 * markdown, a diagram, a page, a message, a tree. The renderer holds it, and draws
 * `ContentSourceToggle` while `switchable`.
 *
 * It starts in the view the surface lent with the title bar (`ContentTitleBar`'s `view`, what a
 * card showed when it opened the viewer), else in `initial`, read once, when it mounts. What it
 * shows is reported back to the lent slot, which the surface reads when it opens the source
 * elsewhere; with no surface around, the view is only held here.
 */
export function useContentView(
  source: ContentSource,
  options: {
    /** The view this renderer opens in at this placement. */
    initial: ContentView;
    /** Whether the rendered view can be drawn right now; false shows the source and offers no switch. */
    rendered: boolean;
  },
): {
  /** What is shown: the chosen view, or "source" while `rendered` is false. */
  view: ContentView;
  setView(view: ContentView): void;
  /** Both views can be shown: draw `ContentSourceToggle`. */
  switchable: boolean;
} {
  const lent = useLentTitleBar(source);
  const [chosen, setView] = useState<ContentView>(
    () => lent?.view ?? options.initial,
  );
  const view = options.rendered ? chosen : "source";
  const slot = lent?.slot;
  const id = useId();
  // As `ContentTitleBarCopy`: this one holds the place, the next fills it.
  useLayoutEffect(() => {
    if (slot === undefined) return;
    slot.putView(id, undefined);
    return () => slot.removeView(id);
  }, [slot, id]);
  useLayoutEffect(() => {
    slot?.putView(id, view);
  });
  return { view, setView, switchable: options.rendered };
}
