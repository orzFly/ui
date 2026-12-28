import * as React from "react";

import { windowOf } from "../lib/other-window.ts";
import { mergeRefs } from "../lib/utils.ts";
import { sel } from "../names/index.ts";

/** The box a row is ticked by, or the drawing of one in a row pressed whole. */
const BOX = [sel("orz-checkbox"), sel("orz-checkbox-mark")].join();

/**
 * The ref of a row that may be the open one, `given` merged in. While it is, each box in it that is
 * not drawn is marked (`data-undrawn`): an app puts its boxes away on touch, or has two and shows one
 * by the room there is. The looks draw a row whose every box is as one with none
 * (css/shared/open-row.css).
 *
 * No selector can tell, only layout, which is read here when the browser has it at hand and before
 * it paints. A box that is not drawn has no size to report as it starts to be watched, but the row
 * it stands in has.
 */
export function useUndrawnBoxes<T extends HTMLElement>(
  open: boolean,
  given: React.Ref<T> | undefined,
): React.RefCallback<T> {
  const own = React.useRef<T>(null);
  const ref = React.useMemo(() => mergeRefs(own, given), [given]);
  // After every render of the row, as a box may come or go with any.
  React.useLayoutEffect(() => {
    const row = own.current;
    if (!open || !row) return;
    const boxes = [...row.querySelectorAll(BOX)];
    const view = windowOf(row);
    if (boxes.length === 0 || typeof view.ResizeObserver === "undefined")
      return;
    const observer = new view.ResizeObserver(() => {
      for (const box of boxes)
        box.toggleAttribute("data-undrawn", box.getClientRects().length === 0);
    });
    for (const each of [row, ...boxes]) observer.observe(each);
    return () => {
      observer.disconnect();
      for (const box of boxes) box.removeAttribute("data-undrawn");
    };
  });
  return ref;
}
