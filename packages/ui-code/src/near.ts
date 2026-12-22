import { useCallback, useEffect, useRef, useState } from "react";

/**
 * How far outside the window, and outside any box that scrolls it, a code view is mounted, in
 * px: a reader going down a page at 10,000 px a second finds every block drawn.
 */
export const NEAR_MARGIN = 1000;

interface Waiting {
  /** Whether the observer has said where the block was when it mounted. */
  placed: boolean;
  arrive: (jumped: boolean) => void;
}

// One for the whole page: a document may hold hundreds of blocks, and the ones that come near
// together arrive in one callback, so React mounts them in one commit.
let shared: IntersectionObserver | undefined;
const waiting = new WeakMap<Element, Waiting>();

function observer(): IntersectionObserver {
  shared ??= new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        const block = waiting.get(target);
        if (block === undefined) continue;
        const { top, bottom } = boundingClientRect;
        const onScreen = bottom > 0 && top < window.innerHeight;
        if (isIntersecting) block.arrive(block.placed && onScreen);
        block.placed = true;
      }
    },
    {
      rootMargin: `${NEAR_MARGIN}px`,
      // `rootMargin` widens the window alone, and a pane that scrolls clips what is outside it
      // before that. A browser without this one draws such a block as it comes into view.
      scrollMargin: `${NEAR_MARGIN}px`,
    } as IntersectionObserverInit,
  );
  return shared;
}

export interface Near {
  /** For the element to watch. */
  ref: (node: Element | null) => void;
  /**
   * Whether it has come near the window: false on a server and in the render that hydrates it,
   * true for good once it has, and at once where there is no `IntersectionObserver`.
   */
  near: boolean;
  /**
   * Runs `then` once nothing the reader is doing needs the text `ref`'s element shows now, which
   * `then` replaces: a selection in it, or the browser's find bar standing on a match in it. A
   * replaced node takes both with it, and find then stops at every match twice.
   */
  onceFree: (then: () => void) => void;
}

/**
 * When a block is near enough to the window to draw, and when what it showed may go. An `eager`
 * one is near wherever it is.
 */
export function useNear(eager: boolean): Near {
  const [arrived, setArrived] = useState(false);
  const near = eager || arrived;
  const element = useRef<Element | null>(null);
  const jumped = useRef(false);
  const release = useRef<(() => void) | undefined>(undefined);
  const ref = useCallback((node: Element | null) => {
    element.current = node;
  }, []);
  useEffect(() => {
    const node = element.current;
    if (near || node === null) return;
    if (typeof IntersectionObserver === "undefined") {
      setArrived(true);
      return;
    }
    waiting.set(node, {
      placed: false,
      arrive: (byJump) => {
        jumped.current = byJump;
        setArrived(true);
      },
    });
    observer().observe(node);
    return () => {
      waiting.delete(node);
      observer().unobserve(node);
    };
  }, [near]);
  useEffect(() => () => release.current?.(), []);
  const onceFree = useCallback((then: () => void) => {
    release.current?.();
    const inUse = () =>
      element.current !== null &&
      (isSelected(element.current) || (jumped.current && inFindBar()));
    if (!inUse()) {
      then();
      return;
    }
    const check = () => {
      if (inUse()) return;
      release.current?.();
      then();
    };
    // A find bar that closes gives the page its focus back, then the match as a selection.
    let handover: ReturnType<typeof setTimeout> | undefined;
    const back = () => {
      clearTimeout(handover);
      handover = setTimeout(check, 100);
    };
    document.addEventListener("selectionchange", check);
    window.addEventListener("focus", back);
    release.current = () => {
      release.current = undefined;
      clearTimeout(handover);
      document.removeEventListener("selectionchange", check);
      window.removeEventListener("focus", back);
    };
  }, []);
  return { ref, near, onceFree };
}

function isSelected(element: Element): boolean {
  const selection = document.getSelection();
  return (
    selection !== null &&
    !selection.isCollapsed &&
    selection.rangeCount > 0 &&
    selection.getRangeAt(0).intersectsNode(element)
  );
}

/**
 * Whether the reader is, as far as a page can tell, in the browser's find bar: it takes the
 * focus from the page, and says nothing else of itself. Read only for a block the page jumped
 * to, which without the focus little else does. A framed page lacks the focus whenever the
 * reader is in the page around it, so there it says nothing.
 */
function inFindBar(): boolean {
  return window.parent === window && !document.hasFocus();
}
