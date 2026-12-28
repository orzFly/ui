import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useHydrated } from "../hydrated.tsx";

/** How far past the window a picture is drawn ahead, as a share of the window's height. */
const AHEAD = "33%";
/** The longest one on its way holds up the next, in milliseconds. */
const ON_ITS_WAY = 400;
/** One here sooner than this the browser had at hand, drawn: there is nothing to wait for. */
const AT_HAND = 20;

// A picture is a page of its own, an SVG the browser parses, styles and lays out on this page's
// thread: 40 to 230 ms each. So one is drawn at a time, the nearest to the window first, and only
// those the reader is about to come to.
const waiting = new Map<Element, () => void>();
const near = new Set<Element>();
let observer: IntersectionObserver | null = null;
let isDrawing = false;

/** How far an element is from the window; 0 for one in it. */
function distance(el: Element): number {
  const { top, bottom } = el.getBoundingClientRect();
  return Math.max(0, top - window.innerHeight, -bottom);
}

function drawNext() {
  if (isDrawing) return;
  // The page's order where several are as near.
  const [next] = [...waiting.keys()]
    .filter((el) => near.has(el))
    .sort((a, b) => distance(a) - distance(b));
  const draw = next && waiting.get(next);
  if (!draw) return;
  leave(next);
  isDrawing = true;
  draw();
}

/** Paper takes every picture, and there is no scrolling to one there. */
function drawAll() {
  const draws = [...waiting.values()];
  for (const el of waiting.keys()) leave(el);
  flushSync(() => {
    for (const draw of draws) draw();
  });
}

/** Once the last one is on screen and the page has had a moment for its reader. */
function afterPaint(then: () => void) {
  requestAnimationFrame(() => setTimeout(then));
}

function join(el: Element, draw: () => void) {
  if (observer === null) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) near.add(target);
          else near.delete(target);
        }
        drawNext();
      },
      { rootMargin: `${AHEAD} 0px` },
    );
    window.addEventListener("beforeprint", drawAll);
  }
  waiting.set(el, draw);
  observer.observe(el);
}

function leave(el: Element) {
  waiting.delete(el);
  near.delete(el);
  observer?.unobserve(el);
}

/**
 * A picture's turn to be drawn. `isDrawn` is when to give it its address; `onSettled` is for its
 * `load` and `error`. `inPage` is one the server's HTML has from the start, for a page opened at
 * its address; on one come to from another page it waits its turn as the rest do.
 */
export function usePictureTurn(inPage: boolean) {
  const ref = useRef<HTMLPictureElement>(null);
  const isHydrated = useHydrated();
  const [isDrawn, setDrawn] = useState(inPage && !isHydrated);
  const settle = useRef(() => {});

  useEffect(() => {
    const el = ref.current;
    if (isDrawn || el === null) return;
    let isOver = false;
    const over = () => {
      if (isOver) return;
      isOver = true;
      clearTimeout(late);
      isDrawing = false;
      drawNext();
    };
    let late: ReturnType<typeof setTimeout> | undefined;
    join(el, () => {
      const since = performance.now();
      settle.current = () => {
        if (performance.now() - since < AT_HAND) over();
        else afterPaint(over);
      };
      late = setTimeout(over, ON_ITS_WAY);
      setDrawn(true);
    });
    return () => leave(el);
  }, [isDrawn]);

  const onSettled = useCallback(() => settle.current(), []);
  return { ref, isDrawn, onSettled };
}
