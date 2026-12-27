"use client";

import "#base/page-scrollbar.css";
import "#look/page-scrollbar.css";
import { clsx } from "clsx";
import * as React from "react";
import { replacePageScrollbar } from "../lib/page-scrollbar.ts";
import { mergeRefs } from "../lib/utils.ts";
import { partClass, slotOf } from "../names/index.ts";

/**
 * A thin bar for the window itself, in place of the browser's: the one `useOverlayScrollbars` draws
 * for a container, for the page. It is out of sight until the page scrolls or the pointer comes over
 * `area`, and goes again a little after. Rendered once, anywhere no ancestor has a `transform`, a
 * `filter` or a `contain`, any of which would be what a fixed bar is placed in.
 *
 * The window scrolls as it did: `window.scrollTo`, a router's restored place, anchors and sticky parts
 * are all the browser's, and so are the keys. The bar only shows where the page is and scrolls it as
 * it is dragged, or pressed beside the thumb. It is no stop for Tab and nothing for a screen reader,
 * as the browser's is not. While a menu, a Select, a dialog or a sheet holds the page, it stays where
 * it is and, like the browser's, scrolls nothing.
 *
 * It runs the height of the window at its right-hand edge, or the left in Safari on a page set right to
 * left, where each browser has its own. `className` or `style` place its ends, below a sticky header
 * with `top` (`useElementHeight` gives the height of one that changes), and its layer; `gap` its
 * distance from the edge.
 *
 * Where the primary pointer is a finger nothing is drawn and the system's bar stays, as it does
 * without `@orz/ui/tailwind.css` (or `page.css`), which holds the rule that hides it. On a platform whose
 * bars take room, a page rendered on a server is laid out for one until this mounts: with
 * `data-orz-page-scrollbar` on its `<html>` it is not.
 */
export function PageScrollbar({
  area,
  gap = 1,
  className,
  style,
  ref,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /**
   * What the pointer has to be over for the bar to come up: the column that scrolls with the window,
   * where a sidebar beside it has a bar of its own. Anywhere on the page when left out. The bar comes
   * up as the page scrolls either way.
   */
  area?: React.RefObject<Element | null>;
  /** How far the thumb stands from the window's edge, in pixels. A press in between is on the bar. */
  gap?: number;
}) {
  const bar = React.useRef<HTMLDivElement>(null);
  const thumb = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef(area);
  latest.current = area;
  // Before the first frame, or the page would be drawn once with the browser's bar in it.
  React.useLayoutEffect(() => {
    if (bar.current === null || thumb.current === null) return;
    return replacePageScrollbar(bar.current, thumb.current, () =>
      latest.current === undefined ? undefined : latest.current.current,
    );
  }, []);
  const merged = React.useMemo(() => mergeRefs(bar, ref), [ref]);
  return (
    <div
      data-slot={slotOf("page-scrollbar")}
      aria-hidden
      {...props}
      ref={merged}
      className={clsx(partClass("page-scrollbar"), className)}
      style={
        {
          "--orz-page-scrollbar-gap": `${gap}px`,
          ...style,
        } as React.CSSProperties
      }
    >
      <div
        ref={thumb}
        data-slot={slotOf("page-scrollbar-thumb")}
        className={partClass("page-scrollbar-thumb")}
      />
    </div>
  );
}
