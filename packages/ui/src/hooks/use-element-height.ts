import { useEffect, useRef, useState } from "react";
import { windowOf } from "../lib/other-window.ts";

/**
 * The live height of one element, for anything that has to sit directly
 * beneath it — a header that gains a second row on narrow screens has a
 * height no CSS offset can name. `fallback` stands in until the first
 * measurement, and for good when `target` finds nothing.
 *
 * `target` is asked once, after mount (`() => ref.current`, or a
 * `querySelector`), so it may be a fresh closure every render.
 */
export function useElementHeight(
  target: () => Element | null,
  fallback: number,
): number {
  const [height, setHeight] = useState(fallback);
  const find = useRef(target);
  find.current = target;

  useEffect(() => {
    const element = find.current();
    if (element === null) return;
    // The element's own window: this one's observer never hears of one in a
    // Picture-in-Picture window.
    const view = windowOf(element);
    const measure = () => setHeight(element.getBoundingClientRect().height);
    measure();
    view.addEventListener("resize", measure);
    const observer =
      typeof view.ResizeObserver === "undefined"
        ? null
        : new view.ResizeObserver(measure);
    observer?.observe(element);
    return () => {
      view.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, []);

  return height;
}
