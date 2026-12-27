import { windowOf } from "@orz/ui/lib/other-window";
import { type RefObject, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

/**
 * Whether the page of `ref`'s element is being printed: from the window's `beforeprint`, drawn
 * before the browser lays the paper out, until its `afterprint`. `keep` is asked before anything
 * changes, and what it returns puts the reader back once the screen's layout is drawn again.
 */
export function usePrinting(
  ref: RefObject<HTMLElement | null>,
  keep: () => () => void,
): boolean {
  const [printing, setPrinting] = useState(false);
  const keepRef = useRef(keep);
  keepRef.current = keep;
  useEffect(() => {
    const owner = windowOf(ref.current);
    let back: (() => void) | undefined;
    // The browser takes the page as it stands once its listeners return.
    const onBefore = () => {
      back ??= keepRef.current();
      flushSync(() => setPrinting(true));
    };
    const onAfter = () => {
      flushSync(() => setPrinting(false));
      back?.();
      back = undefined;
    };
    owner.addEventListener("beforeprint", onBefore);
    owner.addEventListener("afterprint", onAfter);
    return () => {
      owner.removeEventListener("beforeprint", onBefore);
      owner.removeEventListener("afterprint", onAfter);
    };
  }, [ref]);
  return printing;
}
