import { type RefObject, useLayoutEffect } from "react";

const ROWS = '[role^="menuitem"], [role="option"]';
const MODIFIERS = ["Shift", "Control", "Alt", "Meta"];

/**
 * Marks the row of a menu the keys brought the focus to with
 * `data-from-keyboard`, until a pointer moves or presses. A look rings that
 * row, as its fill alone is faint. `:focus-visible` cannot say it: a menu's
 * trigger keeps a press from taking the focus, so the script that then moves
 * it onto a row is, to the browser, moving it for a keyboard, and every row
 * the mouse crosses matches.
 *
 * `opened` says whether a key opened `surface`, for one that puts the focus
 * on a row whatever opened it (a `Select`). Without it, a row that has the
 * focus before anything else happens has it from a key: opened with a
 * pointer, a menu keeps the focus itself.
 *
 * Written on the element rather than rendered: the focus moves without a
 * render, and a row is the caller's to render. Where the focus stays in a
 * filter box, the row takes the attribute from what moves its highlight.
 */
export function useFromKeyboard(
  surface: HTMLElement | null,
  opened?: RefObject<boolean>,
): void {
  useLayoutEffect(() => {
    if (surface === null) return;
    const owner = surface.ownerDocument;
    let keys = opened?.current ?? true;
    let marked: Element | null = null;
    const mark = () => {
      const at = owner.activeElement;
      const menu = at?.closest("[data-radix-menu-content]") ?? surface;
      const row =
        keys && at?.matches(ROWS) && menu === surface && surface.contains(at)
          ? at
          : null;
      if (row === marked) return;
      marked?.removeAttribute("data-from-keyboard");
      row?.setAttribute("data-from-keyboard", "");
      marked = row;
    };
    const onKey = (event: KeyboardEvent) => {
      if (MODIFIERS.includes(event.key)) return;
      keys = true;
      mark();
    };
    const onPointer = () => {
      keys = false;
      mark();
    };
    const over = new AbortController();
    const options = { capture: true, signal: over.signal };
    owner.addEventListener("keydown", onKey, options);
    owner.addEventListener("pointerdown", onPointer, options);
    owner.addEventListener("pointermove", onPointer, options);
    surface.addEventListener("focusin", mark, options);
    surface.addEventListener("focusout", mark, options);
    mark();
    return () => {
      over.abort();
      marked?.removeAttribute("data-from-keyboard");
    };
  }, [surface, opened]);
}
