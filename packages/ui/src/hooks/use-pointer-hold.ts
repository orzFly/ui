import { useEffect, useRef, useState } from "react";
import { windowOf } from "../lib/other-window.ts";

/**
 * How far, in CSS pixels, the pointer may stray from the regions before a
 * hold lets go: past a row's height, so overshooting a row's edge on the way
 * to the next one is no leave, and short of anywhere else worth reaching.
 */
export const POINTER_HOLD_DISTANCE = 48;

/**
 * The pointer's last place in each window, by any pointer, a touch's
 * included, in that window's own coordinates: a place in this window says
 * nothing of where it is over a Picture-in-Picture window's regions.
 */
const lasts = new WeakMap<Window, { x: number; y: number }>();

// Kept from the first hold on, so a hold that starts with the pointer
// already inside a region (a menu opening under it) knows so.
function track(view: Window) {
  if (lasts.has(view)) return;
  const note = (event: PointerEvent) => {
    lasts.set(view, { x: event.clientX, y: event.clientY });
  };
  const options = { capture: true, passive: true };
  view.addEventListener("pointermove", note, options);
  view.addEventListener("pointerdown", note, options);
  // Tracked from now on, the place unknown until the pointer moves there.
  lasts.set(view, { x: Number.NaN, y: Number.NaN });
}

const lastIn = (view: Window) => {
  const at = lasts.get(view);
  return at && !Number.isNaN(at.x) ? at : null;
};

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
 * from all of them or a mouse leaves the window, or until, outside them, a
 * key, a press or a wheel says it is no longer on its way back. A part that
 * would move as its content changes (a menu whose trigger the bar moves, a
 * dialog whose height follows a zoom) keeps still while held, so it does not
 * slide out from under the pointer.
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
 *
 * The pointer is followed in the regions' own window: a part drawn in a
 * Picture-in-Picture window or a frame hears its pointer there, never in
 * this one. Which window that is is read as the hold starts, from `anchor`,
 * an element already mounted in it (a menu's trigger, for a menu whose
 * content mounts a commit after it opens), else from the first region
 * mounted, else this window.
 */
export function usePointerHold(
  regions: () => readonly (Element | null | undefined)[],
  enabled = true,
  anchor?: () => Element | null | undefined,
): boolean {
  const [held, setHeld] = useState(false);
  const regionsRef = useRef(regions);
  regionsRef.current = regions;
  const anchorRef = useRef(anchor);
  anchorRef.current = anchor;
  useEffect(() => {
    if (typeof window === "undefined") return;
    const view = windowOf(
      anchorRef.current?.() ?? regionsRef.current().find((r) => r != null),
    );
    track(view);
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
        const last = lastIn(view);
        if (last && away(last.x, last.y).near > 0) set(false);
      });
    };
    const first = lastIn(view);
    if (first) set(away(first.x, first.y).near === 0);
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
      const last = lastIn(view);
      if (!last) return;
      const { fromOwn, near } = away(last.x, last.y);
      if (near > 0) set(false);
      else if (fromOwn > 0) later();
    };
    // Off the menus a region has open, a click comes after the press that
    // has already decided.
    const choose = () => {
      const last = lastIn(view);
      if (!last) return;
      const { fromOwn, near } = away(last.x, last.y);
      if (fromOwn > 0 && near === 0) later();
    };
    // A mouse gone out of the window, or into a frame, moves on where none of
    // this window's events say where it is: it has gone. Not a finger, which
    // leaves as it lifts, still on the region.
    const leave = (event: PointerEvent) => {
      if (event.relatedTarget === null && event.pointerType === "mouse")
        set(false);
    };
    const passive = { capture: true, passive: true };
    view.addEventListener("pointermove", move, passive);
    view.addEventListener("pointerdown", press, passive);
    view.addEventListener("pointerout", leave, passive);
    view.addEventListener("click", choose, passive);
    view.addEventListener("keydown", settle, true);
    view.addEventListener("wheel", settle, passive);
    return () => {
      clearTimeout(timer);
      view.removeEventListener("pointermove", move, passive);
      view.removeEventListener("pointerdown", press, passive);
      view.removeEventListener("pointerout", leave, passive);
      view.removeEventListener("click", choose, passive);
      view.removeEventListener("keydown", settle, true);
      view.removeEventListener("wheel", settle, passive);
      setHeld(false);
    };
  }, [enabled]);
  return enabled && held;
}
