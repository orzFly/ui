import {
  type EditorView,
  getTooltip,
  type Rect,
  type Tooltip,
  tooltips,
} from "@codemirror/view";
import { type CoveredEdges, coveredFor } from "@orz/ui/hooks/scroll-insets";
import { viewportStrips } from "@orz/ui/hooks/viewport-chrome";

function clips(style: CSSStyleDeclaration): boolean {
  return style.overflowX !== "visible" || style.overflowY !== "visible";
}

/**
 * Where a `fixed` element can show: the window, less its scroll bars and
 * the gutters `scrollbar-gutter` keeps for them. Across, that is the root's
 * box, read in page coordinates so a page scrolled sideways keeps it.
 * `clientWidth` will not do on its own: Chromium counts a kept gutter in it
 * while the gutter is empty, and under `both-edges` Firefox's starts at the
 * left gutter, so it only caps, from the box's left, a root sized wider
 * than the window. Top to bottom no gutter is kept, and `clientHeight`
 * already leaves out a scroll bar that is drawn.
 */
function windowSpace(root: HTMLElement) {
  const box = root.getBoundingClientRect();
  const scrollX = root.ownerDocument.defaultView?.scrollX ?? 0;
  const left = Math.max(0, box.left + scrollX);
  return {
    top: 0,
    left,
    bottom: root.clientHeight,
    right: Math.min(box.right + scrollX, left + root.clientWidth),
  };
}

/**
 * The area a tooltip can be seen in: the window, less the bars pinned over it
 * and a keyboard. A `fixed` tooltip escapes every overflow box. An `absolute`
 * one — inside a transformed dialog, or on iOS, which always uses it — is cut
 * by each clipping ancestor up to the first fixed one, so the space shrinks to
 * those, and CodeMirror flips and shortens the popup to stay inside.
 */
export function visibleSpace(view: EditorView): Rect {
  const space = windowSpace(view.dom.ownerDocument.documentElement);
  const tooltip = view.dom.querySelector<HTMLElement>(":scope > .cm-tooltip");
  if (tooltip !== null && tooltip.style.position !== "fixed")
    for (let el = view.dom.parentElement; el !== null; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (clips(style)) {
        // The padding box: the border is not where content can show.
        const rect = el.getBoundingClientRect();
        const top = rect.top + el.clientTop;
        const left = rect.left + el.clientLeft;
        space.top = Math.max(space.top, top);
        space.left = Math.max(space.left, left);
        space.bottom = Math.min(space.bottom, top + el.clientHeight);
        space.right = Math.min(space.right, left + el.clientWidth);
      }
      if (style.position === "fixed") break;
    }
  return clearOfBars(view, space);
}

/** A row of the completion list on touch, inside the list's lips: the least of it worth showing. */
const ROW = 44;

/**
 * `space` less what is pinned over the window.
 *
 * The bars give way where they leave no room for a row on either side of the
 * caret, as a phone on its side does with its keyboard up: a list over a bar
 * is seen, as it stands over the page. One in a panel behind the bars is not,
 * so there the last sliver counts, down to the line's height under which
 * CodeMirror shows no popup at all, though Enter still takes its picked row.
 */
function clearOfBars(view: EditorView, space: Rect): Rect {
  const { port, shown } = viewportStrips(
    view.dom.ownerDocument.defaultView ?? window,
  );
  const within = ({ top, bottom }: CoveredEdges): Rect => ({
    ...space,
    top: Math.max(space.top, port.top + top),
    bottom: Math.min(space.bottom, port.foot - bottom),
  });
  const { behind, ...covered } = coveredFor(view.dom);
  const clear = within(covered);
  if (clear.top === space.top && clear.bottom === space.bottom) return space;
  const room = roomAt(view, view.state.selection.main.head, clear);
  if (room >= (behind ? view.defaultLineHeight : ROW)) return clear;
  return within({
    top: shown.top - port.top,
    bottom: port.foot - shown.foot,
  });
}

/** The more of what `space` leaves over the line at `pos` and under it. */
function roomAt(view: EditorView, pos: number, space: Rect): number {
  const line = view.coordsAtPos(pos);
  if (line === null) return space.bottom - space.top;
  return Math.max(line.top - space.top, space.bottom - line.bottom);
}

/** On a popup: how wide the space is, and how tall the roomier side of its line, for its theme to cap it by. */
export const SPACE_WIDTH = "--orz-cm-space-width";
export const SPACE_HEIGHT = "--orz-cm-space-height";

/** As tall as a list gets where there is room for it, for its theme. */
export const FULL_HEIGHT = "16rem";

/** What the parked tooltip read for the measure under way. */
const spaces = new WeakMap<EditorView, Rect>();

/** For an editor with no popup up: the parked tooltip, which stands nowhere, has no use for a space. */
const NONE: Rect = { top: 0, left: 0, bottom: 0, right: 0 };

/**
 * Reads the space for `popups` and hands it to them, ahead of CodeMirror,
 * which comes to the space only after it has read how large each is.
 *
 * A list sets its own cap by the window, and a panel that cuts what stands out
 * of it is narrower. And one CodeMirror has to shorten itself keeps that
 * height as the reader types on and its rows get fewer, so a list caps itself
 * before it comes to that.
 */
export function readSpace(view: EditorView, popups: readonly Tooltip[]): void {
  const space = popups.length > 0 ? visibleSpace(view) : NONE;
  spaces.set(view, space);
  for (const popup of popups) {
    const dom = getTooltip(view, popup)?.dom;
    if (dom === undefined) continue;
    // Whole pixels, rounded down: a fraction over the space would have CodeMirror shorten it after all.
    const height = Math.floor(
      Math.max(0, roomAt(view, popup.pos, space) / view.scaleY),
    );
    put(dom, SPACE_WIDTH, Math.floor((space.right - space.left) / view.scaleX));
    put(dom, SPACE_HEIGHT, height);
    const list = dom.querySelector<HTMLElement>(":scope > ul");
    if (list !== null) holdWidth(view, dom, list, height);
  }
}

function put(dom: HTMLElement, name: string, px: number) {
  const value = `${px}px`;
  if (dom.style.getPropertyValue(name) !== value)
    dom.style.setProperty(name, value);
}

type Size = { width: number; height: number };

/** The size a list the space shortens has without that, and the list and the space it was read for. */
const fullSizes = new WeakMap<
  HTMLElement,
  Size & { list: HTMLElement; within: string }
>();

/**
 * Holds a list the space shortens at the width it has at its whole height.
 *
 * Chromium adds a scroll bar to a width worked out from the rows, so a list
 * near the window's edge was a bar wider, and near its side a bar further
 * from it, each time the page scrolled under it took some of its height, and
 * back as it had it again (UI-772).
 *
 * By its own `width`, not one more property for its theme: that would be
 * inherited, and each row styled again as it changes.
 */
function holdWidth(
  view: EditorView,
  dom: HTMLElement,
  list: HTMLElement,
  room: number,
) {
  let width = "";
  if (dom.offsetHeight < room) fullSizes.delete(dom);
  else {
    const full = fullSize(view, dom, list);
    if (full.height > room) width = `${full.width}px`;
  }
  if (dom.style.width !== width) dom.style.width = width;
}

/** Read once for the rows a list shows: CodeMirror makes a new list for new ones. */
function fullSize(view: EditorView, dom: HTMLElement, list: HTMLElement): Size {
  const within = dom.style.getPropertyValue(SPACE_WIDTH);
  const known = fullSizes.get(dom);
  if (known?.list === list && known.within === within) return known;
  const { scrollTop } = list;
  dom.style.width = "";
  list.style.maxHeight = FULL_HEIGHT;
  const box = dom.getBoundingClientRect();
  list.style.maxHeight = "";
  // At its whole height it may have had nothing to scroll.
  if (scrollTop > 0) list.scrollTop = scrollTop;
  const full = {
    // Up to a hundredth, which a style gives back as it was written: a little less would cut the widest row.
    width: Math.ceil((box.width / view.scaleX) * 100) / 100,
    height: box.height / view.scaleY,
    list,
    within,
  };
  fullSizes.set(dom, full);
  return full;
}

export const tooltipSpace = tooltips({
  tooltipSpace: (view) => {
    const space = spaces.get(view);
    spaces.delete(view);
    return space ?? visibleSpace(view);
  },
});
