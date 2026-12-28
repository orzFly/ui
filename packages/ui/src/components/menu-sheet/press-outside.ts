import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { isElement, isNode } from "../../lib/other-window.ts";
import { inToastRegion } from "../../lib/toast-region.ts";
import { sel } from "../../names/index.ts";
import { isPassedOver, type OpenLayer } from "./open-layers.ts";
import type { PointerDownOutsideEvent } from "./tap-outside.ts";

interface Layer {
  layer: OpenLayer;
  open: boolean;
  /** What opens it, and closes it by its own click. */
  trigger?: RefObject<HTMLElement | null>;
  /** Whether it closes by the press itself, as a menu does, and not by the click that ends it. */
  atOnce?: boolean;
  /** The caller's, each of which may `preventDefault()` to keep it open. */
  onPointerDownOutside?: (event: PointerDownOutsideEvent) => void;
  onInteractOutside?: (event: PointerDownOutsideEvent) => void;
  close: () => void;
}

/**
 * Tells of a press outside as Radix does, on what was pressed, so `target` and `detail` read the same,
 * and one event for both handlers. Whether the layer is to close by it.
 */
export function tellOutside(
  press: PointerEvent,
  { onPointerDownOutside, onInteractOutside }: Partial<Layer>,
): boolean {
  const { target } = press;
  const view = (isNode(target) && target.ownerDocument?.defaultView) || window;
  const outside: PointerDownOutsideEvent = new view.CustomEvent(
    "dismissableLayer.pointerDownOutside",
    { cancelable: true, detail: { originalEvent: press } },
  );
  target?.addEventListener(
    outside.type,
    (event) => {
      onPointerDownOutside?.(event as PointerDownOutsideEvent);
      onInteractOutside?.(event as PointerDownOutsideEvent);
    },
    { once: true },
  );
  target?.dispatchEvent(outside);
  return !outside.defaultPrevented;
}

/** What a press goes on with, up to its click. */
const REST = [
  "pointerup",
  "mousedown",
  "mouseup",
  "touchstart",
  "touchend",
  "click",
];
const SCRIM = `${sel("orz-dialog-overlay")}, ${sel("orz-sheet-overlay")}`;

/**
 * Calls `then` once the click that `press` ends with has gone all the way up, unless what was pressed
 * kept some of the press to itself, as Radix has it: a list another library opened beside the layer.
 * A scrim is there to be pressed, whoever stops what. The function returned calls it off.
 */
function onceClicked(owner: Document, then: () => void): () => void {
  const over = new AbortController();
  const kept = new Set<string>();
  const { signal } = over;
  for (const type of REST) {
    owner.addEventListener(
      type,
      ({ target }) => {
        if (!isElement(target) || target.closest(SCRIM) === null)
          kept.add(type);
        if (type !== "click") return;
        setTimeout(() => {
          if (!signal.aborted && kept.size === 0) then();
          over.abort();
        });
      },
      { signal, capture: true, passive: true },
    );
    owner.addEventListener(type, () => kept.delete(type), {
      signal,
      passive: true,
    });
  }
  return () => over.abort();
}

/**
 * Closes a layer on the presses outside it that Radix takes no notice of.
 *
 * In another window that is every one: Radix judges a press by `instanceof Node` against this realm's
 * `Node`, which no node of that window is (UI-649). One of this realm is Radix's to judge there too.
 *
 * In this window it is
 * - those beside a layer that Radix has under one in another (UI-661);
 * - the next after a press inside that never came up to the document. Radix marks a press as inside on
 *   its way down, takes the mark off on the document, and goes by it: with the press stopped on the
 *   way, by a handle that is dragged say, the mark stood, and the next press outside was taken for
 *   one inside (UI-660).
 *
 * What the layer opened itself, a menu, a list, is not outside it, wherever it is portalled: that is
 * asked of React, whose events come up through a portal. The function returned is for the content's
 * `onPointerDownCapture`.
 */
export function usePressOutside(
  outside: Layer,
): (event: React.PointerEvent) => void {
  const { layer, open } = outside;
  const latest = useRef(outside);
  useLayoutEffect(() => {
    latest.current = outside;
  });
  const inside = useRef(false);
  /** Radix's mark, in this window. */
  const marked = useRef(false);
  useEffect(() => {
    if (!open) return;
    const { owner: elsewhere } = layer;
    const owner = elsewhere ?? document;
    const view = owner.defaultView;
    if (!view) return;
    let missed = false;
    let covered = false;
    let tapped: PointerEvent | null = null;
    let callOff = () => {};
    const judge = (press: PointerEvent) => {
      if (tellOutside(press, latest.current)) latest.current.close();
    };
    // Under a menu or a list that is open over it, the press is theirs. Asked as it sets out, as they
    // close on its way.
    const onSetOut = () => {
      inside.current = false;
      tapped = null;
      callOff();
      missed = marked.current || isPassedOver(layer);
      covered = layer.surface()?.style.pointerEvents === "none";
    };
    const onPress = (event: PointerEvent) => {
      marked.current = false;
      const { target } = event;
      const own = elsewhere === null ? missed : !(target instanceof Node);
      if (
        !own ||
        !isNode(target) ||
        covered ||
        inside.current ||
        inToastRegion(target) ||
        latest.current.trigger?.current?.contains(target)
      )
        return;
      if (elsewhere === null) {
        if (latest.current.atOnce || event.button !== 0) judge(event);
        else callOff = onceClicked(owner, () => judge(event));
      } else if (event.pointerType === "touch") tapped = event;
      else judge(event);
    };
    const onClick = () => {
      const press = tapped;
      tapped = null;
      if (press) judge(press);
    };
    // From the next task on: the press that opened it may still be on its way.
    const timer = view.setTimeout(() => {
      view.addEventListener("pointerdown", onSetOut, true);
      owner.addEventListener("pointerdown", onPress);
      if (elsewhere !== null) owner.addEventListener("click", onClick);
    });
    return () => {
      view.clearTimeout(timer);
      callOff();
      marked.current = false;
      view.removeEventListener("pointerdown", onSetOut, true);
      owner.removeEventListener("pointerdown", onPress);
      owner.removeEventListener("click", onClick);
    };
  }, [layer, open]);
  return (event) => {
    inside.current = true;
    // Radix makes no mark for a press whose own answer something has prevented by then.
    if (!event.defaultPrevented) marked.current = true;
  };
}
