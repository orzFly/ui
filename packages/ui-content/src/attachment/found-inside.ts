import { useLayoutRead } from "@orz/ui/lib/read-layout";
import { type RefObject, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";

/**
 * While `on`, calls `onFound` as the browser's find in page, or a link to a place in the text,
 * lands inside `ref`'s element, before it scrolls there: what lies past a cut has then been laid
 * out to scroll to.
 *
 * Find in page scrolls no box whose overflow is hidden, but in WebKit, and says nothing of what it
 * found, but to an element marked `hidden="until-found"` around it. That mark is for one the
 * browser is not to draw; whether it tells goes by the attribute alone, so the element is marked
 * and drawn all the same (css/content-collapse.base.css). A browser that does not know the mark
 * would only hide the element, so it is not given it (Chromium before 102, Firefox before 139,
 * Safari before 26.2).
 */
export function useFoundInside(
  ref: RefObject<HTMLElement | null>,
  on: boolean,
  onFound: () => void,
): void {
  const found = useRef(onFound);
  found.current = onFound;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || el === null || !("onbeforematch" in el)) return;
    el.setAttribute("hidden", "until-found");
    // The browser takes the mark off itself once its listeners return, and scrolls.
    const onMatch = () => flushSync(() => found.current());
    el.addEventListener("beforematch", onMatch);
    return () => {
      el.removeEventListener("beforematch", onMatch);
      el.removeAttribute("hidden");
    };
  }, [ref, on]);
  // A page's own reset may hide whatever has the attribute (`[hidden] { display: none !important }`,
  // Bootstrap's): there the text is worth more than its being found.
  useLayoutRead(() => {
    const el = ref.current;
    if (!on || !el?.hasAttribute("hidden")) return undefined;
    const { display, contentVisibility } = getComputedStyle(el);
    if (display !== "none" && contentVisibility !== "hidden") return undefined;
    return () => el.removeAttribute("hidden");
  }, [on]);
}
