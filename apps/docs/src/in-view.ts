import { type RefObject, useEffect, useState } from "react";

/**
 * True from the first time the element meets its root's view, and from then on. The options go
 * to the `IntersectionObserver` as they are, so with none the root is the viewport.
 */
export function useFirstInView(
  ref: RefObject<Element | null>,
  { root, rootMargin }: { root?: Element | null; rootMargin?: string } = {},
): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (seen || element === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          setSeen(true);
        }
      },
      { root, rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, seen, root, rootMargin]);
  return seen;
}
