import { EditorView } from "@codemirror/view";
import { usableViewport } from "@orz/ui/hooks/scroll-insets";
import {
  followViewport,
  scrollPageBy,
  viewportStrips,
} from "@orz/ui/hooks/viewport-chrome";
import { pinnedRound } from "@orz/ui/lib/focus-in-place";
import { isTouchWebKit } from "@orz/ui/lib/platform";

/** What is kept between the caret's line and the edge of what is in sight. */
const CARET_ROOM = 8;

/** Whether `el` stands where it is in the window however the page is scrolled, as in a box an app fixes over it. */
function isFixed(el: Element): boolean {
  for (let at: Element | null = el; at !== null; ) {
    if (getComputedStyle(at).position === "fixed") return true;
    const root = at.getRootNode();
    at = at.parentElement ?? ("host" in root ? (root.host as Element) : null);
  }
  return false;
}

/** How far the page has to go for `view` to stand clear of the keyboard and the page's own bars. */
function wayInto(view: EditorView): number {
  const { top, height } = usableViewport(view.dom.ownerDocument);
  const foot = top + height;
  const box = view.dom.getBoundingClientRect();
  if (box.top >= top && box.bottom <= foot) return 0;
  // To the middle, as Safari has a field.
  if (box.height <= height) return box.top - top - (height - box.height) / 2;
  const { head } = view.state.selection.main;
  // A line far down a long text is not drawn, and has no box but the one it is reckoned to have.
  const block = view.lineBlockAt(head);
  const line = view.coordsAtPos(head) ?? {
    top: view.documentTop + block.top,
    bottom: view.documentTop + block.bottom,
  };
  if (line.top >= top + CARET_ROOM && line.bottom <= foot - CARET_ROOM)
    return 0;
  const toStart = box.top - top;
  return line.bottom - toStart <= foot - CARET_ROOM
    ? toStart
    : (line.top + line.bottom) / 2 - (top + foot) / 2;
}

/**
 * An `EditorView` that shows over an iPhone's keyboard once `focus()` has brought it, wherever in the page it
 * stands.
 *
 * Safari scrolls the page to a field by itself then, and to an editor it does not always: CodeMirror gives a
 * plain focus in Safari from 26 on, and puts the page back where that has moved it by the few pixels to the
 * caret, which ends the other scroll. With nothing put back Safari still left the page as it was 6 times in
 * 16 on 26.4 and now and then on 27.3, for no reason a page can see (UI-767). Told to leave it, as it is for a
 * field in a pinned bar (lib/focus-in-place.ts), it did each time, and a scroll of our own came each time.
 *
 * What scrolls round the editor within the page is left alone, and so is what keeps its field in sight by
 * itself, a bar that rides the keyboard, a dialog or a sheet. In an app's own box over the page it is Safari's
 * as before: only the page behind would go.
 */
export class ScrolledToView extends EditorView {
  #letGo = () => {};

  override focus() {
    const isOurs =
      isTouchWebKit() &&
      !this.hasFocus &&
      pinnedRound(this.contentDOM) === null &&
      !isFixed(this.dom);
    // The first focus Safari 26 is told of.
    if (isOurs) this.contentDOM.focus({ preventScroll: true });
    super.focus();
    if (isOurs) this.#scrollOverKeyboard();
  }

  override destroy() {
    this.#letGo();
    super.destroy();
  }

  #scrollOverKeyboard() {
    this.#letGo();
    const content = this.contentDOM;
    // And the last that 27 is: CodeMirror has set a selection since, which counts as one without the option.
    queueMicrotask(() => {
      if (this.hasFocus) content.focus({ preventScroll: true });
    });
    const page = content.ownerDocument.defaultView ?? window;
    const from = page.scrollY;
    const over = new AbortController();
    const { signal } = over;
    this.#letGo = () => over.abort();
    const read = () => {
      if (signal.aborted) return;
      const { layout, shown } = viewportStrips(page);
      const isUp = shown.foot - shown.top < layout.foot - layout.top - 1;
      // Scrolled since, the page is where the reader has it.
      const isLeft = Math.abs(page.scrollY - from) > 1;
      if (!isUp && !isLeft) return;
      over.abort();
      const way = isLeft ? 0 : wayInto(this);
      if (Math.abs(way) >= 1) scrollPageBy(way, page);
    };
    signal.addEventListener("abort", followViewport(page, read));
    // A finger on it asks Safari, which scrolls for that.
    for (const type of ["focusout", "touchstart"])
      content.addEventListener(type, this.#letGo, { signal, passive: true });
    // The keyboard may be up already, for the field before.
    read();
  }
}
