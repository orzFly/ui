import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { isNode } from "../../lib/other-window.ts";
import { inToastRegion } from "../../lib/toast-region.ts";
import type { PointerDownOutsideEvent } from "./tap-outside.ts";

interface Layer {
  /** Another window's document, which the layer stands in; null in this one, where Radix does it all. */
  owner: Document | null;
  open: boolean;
  content: RefObject<HTMLElement | null>;
  /** What opens it, and closes it by its own click. */
  trigger: RefObject<HTMLElement | null>;
  /** The caller's, each of which may `preventDefault()` to keep it open. */
  onPointerDownOutside?: (event: PointerDownOutsideEvent) => void;
  onInteractOutside?: (event: PointerDownOutsideEvent) => void;
  close: () => void;
}

/**
 * Closes a popover, or a dialog or a sheet that is not modal, on a press outside it in another window.
 * Radix judges one by `instanceof Node` against this realm's `Node`, which no node of another window
 * is, so there none ever did (UI-649). One of this realm is still Radix's to judge, and the rest is as
 * Radix has it: a finger's press counts with the click that ends the tap.
 *
 * What the layer opened itself, a menu, a list, is not outside it, wherever it is portalled: that is
 * asked of React, whose events come up through a portal. The function returned is for the content's
 * `onPointerDownCapture`.
 */
export function usePressOutside(layer: Layer): () => void {
  const { owner, open, content, trigger } = layer;
  const latest = useRef(layer);
  useLayoutEffect(() => {
    latest.current = layer;
  });
  const inside = useRef(false);
  useEffect(() => {
    const view = owner?.defaultView;
    if (!owner || !view || !open) return;
    let covered = false;
    let tapped: PointerEvent | null = null;
    const judge = (press: PointerEvent) => {
      const outside: PointerDownOutsideEvent = new view.CustomEvent(
        "dismissableLayer.pointerDownOutside",
        { cancelable: true, detail: { originalEvent: press } },
      );
      latest.current.onPointerDownOutside?.(outside);
      latest.current.onInteractOutside?.(outside);
      if (!outside.defaultPrevented) latest.current.close();
    };
    // Under a menu or a list that is open over it, the press is theirs. Asked as it sets out, as they
    // close on its way.
    const onSetOut = () => {
      inside.current = false;
      tapped = null;
      covered = content.current?.style.pointerEvents === "none";
    };
    const onPress = (event: PointerEvent) => {
      const { target } = event;
      if (
        target instanceof Node ||
        !isNode(target) ||
        covered ||
        inside.current ||
        inToastRegion(target) ||
        trigger.current?.contains(target)
      )
        return;
      if (event.pointerType === "touch") tapped = event;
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
      owner.addEventListener("click", onClick);
    });
    return () => {
      view.clearTimeout(timer);
      view.removeEventListener("pointerdown", onSetOut, true);
      owner.removeEventListener("pointerdown", onPress);
      owner.removeEventListener("click", onClick);
    };
  }, [owner, open, content, trigger]);
  return () => {
    inside.current = true;
  };
}
