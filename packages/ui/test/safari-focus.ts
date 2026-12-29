import { fireEvent } from "@testing-library/react";
import { onTestFinished, vi } from "vitest";

/**
 * What Safari on an iPhone makes of each focus a field is given, as WebKit's sources have it (UI-762): it
 * notes once whether to scroll the page for the field, by the first focus it is told of in 26, and in 27 by
 * the last before it draws, unless the keyboard is up already. It is told of a focus once the field's `focus`
 * event is through, and before its `focusin` (Element::dispatchFocusEvent). A selection set in an element that can be edited gives that the focus
 * once more, and says nothing of the scroll, so an editor that sets its own after `focus({ preventScroll })`
 * is scrolled to in 27 (measured on 27.3). Undone by `vi.restoreAllMocks`.
 *
 * `reveal` is how far the engine itself scrolls the page at once for an element that can be edited, whose
 * caret `focus()` puts out of sight; a selection set in one gives it the focus and scrolls nothing. A script
 * that then puts the page back where it was has Safari give up the scroll that comes with the keyboard
 * (UI-767: 18 of 18 on 26.4 and 27.3).
 */
export function safariFocus(version: 26 | 27, { reveal = 0 } = {}) {
  let noted: { field: Element; still: boolean } | null = null;
  let isDrawn = false;
  let isUp = false;
  const tell = (field: Element, still: boolean) => {
    if (noted?.field !== field) {
      noted = { field, still };
      isDrawn = false;
    } else if (version === 27 && !isDrawn && !isUp) noted.still = still;
  };
  const page = document.documentElement;
  let at = page.scrollTop;
  let isPutBack = false;
  if (reveal > 0) {
    Object.defineProperty(page, "scrollTop", {
      configurable: true,
      get: () => at,
      set: (value: number) => {
        isPutBack = true;
        at = value;
      },
    });
    onTestFinished(() => {
      Reflect.deleteProperty(page, "scrollTop");
    });
  }
  const { focus } = HTMLElement.prototype;
  const { activeElement } = document;
  if (activeElement !== null && activeElement !== document.body)
    noted = { field: activeElement, still: false };
  /** Of the focus that is being given; the browser's own never says to stay. */
  let isStill = false;
  // The window's hears it before any of the page's.
  const told = ({ target }: Event) => tell(target as Element, isStill);
  window.addEventListener("focusin", told, { capture: true });
  onTestFinished(() => window.removeEventListener("focusin", told, true));
  const give = (field: HTMLElement, options?: FocusOptions) => {
    if (document.activeElement === field) {
      tell(field, options?.preventScroll === true);
      return;
    }
    const was = isStill;
    isStill = options?.preventScroll === true;
    focus.call(field, options);
    isStill = was;
    if (reveal > 0 && field.isContentEditable && !options?.preventScroll)
      at += reveal;
  };
  vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
    this: HTMLElement,
    options,
  ) {
    give(this, options);
  });
  for (const name of ["collapse", "extend", "addRange"] as const) {
    const set = Selection.prototype[name] as (...given: unknown[]) => void;
    vi.spyOn(Selection.prototype, name).mockImplementation(function (
      this: Selection,
      ...given: unknown[]
    ) {
      set.apply(this, given);
      const { focusNode } = this;
      const within =
        focusNode instanceof Element ? focusNode : focusNode?.parentElement;
      const root = within?.closest<HTMLElement>("[contenteditable=true]");
      if (reveal > 0 && root != null && document.activeElement !== root)
        focus.call(root);
      const field = document.activeElement as HTMLElement | null;
      if (field?.isContentEditable && field.contains(this.focusNode))
        tell(field, false);
    });
  }
  const settle = () => {
    isDrawn = true;
  };
  document.addEventListener("focusout", () => {
    noted = null;
  });
  return {
    /** A finger on `at`, at `clientY`, whose field the browser gives the focus between the press and the lift. */
    tap(at: Element, clientY = 0) {
      const field = at.closest<HTMLElement>(
        "input, textarea, [contenteditable]",
      );
      if (fireEvent.mouseDown(at, { clientY }) && field !== null) {
        give(field);
      }
      fireEvent.mouseUp(at, { clientY });
      fireEvent.click(at, { clientY });
      settle();
    },
    /** Draws a frame: 27 has made up its mind. */
    settle,
    /** The keyboard is up, and stays as the focus goes from one field to the next. */
    showKeyboard() {
      isUp = true;
    },
    /** As though Safari had not been told of the focus: the page came with it, or the field was taken away. */
    forget() {
      noted = null;
    },
    /** Whether the page is scrolled for the field that has the focus. */
    scrolls: () => noted !== null && !noted.still && !isPutBack,
  };
}
