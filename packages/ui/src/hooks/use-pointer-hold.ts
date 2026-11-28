import { useEffect, useRef, useState } from "react";

/**
 * How far, in CSS pixels, the pointer may stray from the regions before a
 * hold lets go: past a row's height, so overshooting a row's edge on the way
 * to the next one is no leave, and short of anywhere else worth reaching.
 */
export const POINTER_HOLD_DISTANCE = 48;

/** The pointer's last place in the window, by any pointer, a touch's included. */
let last: { x: number; y: number } | null = null;
let tracking = false;

// Kept from the first hold on, so a hold that starts with the pointer
// already inside a region (a menu opening under it) knows so.
function track() {
  if (tracking || typeof window === "undefined") return;
  tracking = true;
  const note = (event: PointerEvent) => {
    last = { x: event.clientX, y: event.clientY };
  };
  const options = { capture: true, passive: true };
  window.addEventListener("pointermove", note, options);
  window.addEventListener("pointerdown", note, options);
}

/**
 * What the regions have open: the element a control in them names in
 * `aria-controls` while `aria-expanded`, and in turn what that has open.
 * Wherever it sits in the DOM, since that says nothing of where it is drawn:
 * a menu is portalled to the body, and Radix lays a submenu out beside its
 * menu from inside it.
 */
function openedFrom(regions: readonly (Element | null | undefined)[]) {
  const scan = regions.filter((r): r is Element => r != null);
  const seen = new Set(scan);
  const opened: Element[] = [];
  for (let i = 0; i < scan.length; i++) {
    for (const control of scan[i].querySelectorAll(
      '[aria-expanded="true"][aria-controls]',
    )) {
      for (const id of control.getAttribute("aria-controls")?.split(/\s+/) ??
        []) {
        const el = id ? control.ownerDocument.getElementById(id) : null;
        if (el === null || seen.has(el)) continue;
        seen.add(el);
        scan.push(el);
        opened.push(el);
      }
    }
  }
  return opened;
}

/** From the point to the nearest region, 0 inside one; Infinity without any drawn. */
function distanceTo(
  regions: readonly (Element | null | undefined)[],
  x: number,
  y: number,
): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (const region of regions) {
    if (!region) continue;
    const r = region.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    const dx = Math.max(r.left - x, 0, x - r.right);
    const dy = Math.max(r.top - y, 0, y - r.bottom);
    nearest = Math.min(nearest, Math.hypot(dx, dy));
  }
  return nearest;
}

/**
 * Whether the pointer is on `regions`, or was and has not gone far: true from
 * the moment it is over one, until it is more than `POINTER_HOLD_DISTANCE`
 * from all of them, or until, outside them, a key, a press or a wheel says it
 * is no longer on its way back. A part that would move as its content changes
 * (a menu whose trigger the bar moves, a dialog whose height follows a zoom)
 * keeps still while held, so it does not slide out from under the pointer.
 *
 * A menu a region has open, drawn elsewhere and named by its trigger's
 * `aria-controls` (as a Radix trigger names its menu), counts with the
 * region while open, so the pointer can go into it. A press, a click, a key
 * or a wheel there is decided once it has been handled: one that closed the
 * menu, a choice, lets go with the pointer off the regions, and one that left
 * it open holds.
 *
 * `regions` is read at each event, so it may name elements that mount later.
 * Disabled, it is false.
 */
export function usePointerHold(
  regions: () => readonly (Element | null | undefined)[],
  enabled = true,
): boolean {
  const [held, setHeld] = useState(false);
  const regionsRef = useRef(regions);
  regionsRef.current = regions;
  useEffect(() => {
    track();
    if (!enabled) {
      setHeld(false);
      return;
    }
    let on = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const set = (next: boolean) => {
      if (on === next) return;
      on = next;
      setHeld(next);
    };
    /** From the regions, and from them or what they have open. */
    const away = (x: number, y: number) => {
      const own = regionsRef.current();
      const fromOwn = distanceTo(own, x, y);
      const near =
        fromOwn === 0
          ? 0
          : Math.min(fromOwn, distanceTo(openedFrom(own), x, y));
      return { fromOwn, near };
    };
    // Only once handled is it known whether the menu closed; and letting go as
    // a press comes would move the menu before its click lands, on another
    // item or on nothing.
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (last && away(last.x, last.y).near > 0) set(false);
      });
    };
    if (last) set(away(last.x, last.y).near === 0);
    const move = (event: PointerEvent) => {
      const d = away(event.clientX, event.clientY).near;
      if (d === 0) set(true);
      else if (d > POINTER_HOLD_DISTANCE) set(false);
    };
    const press = (event: PointerEvent) => {
      const { fromOwn, near } = away(event.clientX, event.clientY);
      set(near === 0);
      if (fromOwn > 0 && near === 0) later();
    };
    const settle = () => {
      if (!last) return;
      const { fromOwn, near } = away(last.x, last.y);
      if (near > 0) set(false);
      else if (fromOwn > 0) later();
    };
    // Off the menus a region has open, a click comes after the press that
    // has already decided.
    const choose = () => {
      if (!last) return;
      const { fromOwn, near } = away(last.x, last.y);
      if (fromOwn > 0 && near === 0) later();
    };
    const passive = { capture: true, passive: true };
    window.addEventListener("pointermove", move, passive);
    window.addEventListener("pointerdown", press, passive);
    window.addEventListener("click", choose, passive);
    window.addEventListener("keydown", settle, true);
    window.addEventListener("wheel", settle, passive);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", move, passive);
      window.removeEventListener("pointerdown", press, passive);
      window.removeEventListener("click", choose, passive);
      window.removeEventListener("keydown", settle, true);
      window.removeEventListener("wheel", settle, passive);
      setHeld(false);
    };
  }, [enabled]);
  return enabled && held;
}
