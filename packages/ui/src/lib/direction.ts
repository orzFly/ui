import { isShadowRoot, windowOf } from "./other-window.ts";

/** Whether `el` is laid out from right to left: the direction it stands in, not the page's. */
export function isRtl(el: Element | null | undefined): boolean {
  return el != null && windowOf(el).getComputedStyle(el).direction === "rtl";
}

/**
 * Which way ← or → points along a line laid out as `el` is: `"on"` to what comes next, `"back"`
 * to what came before; undefined for any other key. Where the line starts at the right, ← goes on.
 */
export function arrowAlong(
  key: string,
  el: Element | null | undefined,
): "on" | "back" | undefined {
  if (key !== "ArrowLeft" && key !== "ArrowRight") return undefined;
  return (key === "ArrowRight") === isRtl(el) ? "back" : "on";
}

export type Direction = "ltr" | "rtl";

/**
 * The direction inside `el`, from the nearest `dir` around it, a shadow root's host included. Asked
 * of the DOM: unlike the computed one, it has the browser work no style out, so a page may ask as
 * its parts come to it.
 */
export function directionIn(el: Element): Direction {
  return el.matches(":dir(rtl)") ? "rtl" : "ltr";
}

/** The direction `el` stands in, whatever `dir` it has itself: a field's may follow what is typed. */
export function directionAround(el: Element): Direction {
  return directionIn(el.parentElement ?? el);
}

const watched = new WeakMap<
  Node,
  { heard: Set<() => void>; observer: MutationObserver }
>();

/** Calls `then` when a `dir` changes anywhere in the tree `root` is the root of; returns what stops it. */
function watchRoot(root: Node, then: () => void): () => void {
  let watch = watched.get(root);
  if (watch === undefined) {
    const heard = new Set<() => void>();
    const observer = new (windowOf(root).MutationObserver)(() => {
      for (const each of [...heard]) each();
    });
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["dir"],
      subtree: true,
    });
    watch = { heard, observer };
    watched.set(root, watch);
  }
  const { heard, observer } = watch;
  heard.add(then);
  return () => {
    heard.delete(then);
    if (heard.size > 0) return;
    observer.disconnect();
    watched.delete(root);
  };
}

/** Calls `then` when a `dir` that may be `el`'s changes; returns what stops it. */
export function watchDirection(el: Element, then: () => void): () => void {
  const stops: (() => void)[] = [];
  for (let at: Element | null = el; at !== null; ) {
    const root: Node = at.getRootNode();
    stops.push(watchRoot(root, then));
    at = isShadowRoot(root) ? root.host : null;
  }
  return () => {
    for (const stop of stops) stop();
  };
}
