import {
  type EditorView,
  getTooltip,
  type Rect,
  type Tooltip,
  tooltips,
} from "@codemirror/view";
import { type CoveredEdges, coveredFor } from "@orz/ui/hooks/scroll-insets";
import { visualViewportInsets } from "@orz/ui/hooks/viewport-chrome";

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
  const { clientHeight } = view.dom.ownerDocument.documentElement;
  // Counted from the box the space starts as: with a keyboard up, iOS's
  // `innerHeight` is no longer as tall as that.
  const within = ({ top, bottom }: CoveredEdges): Rect => ({
    ...space,
    top: Math.max(space.top, top),
    bottom: Math.min(space.bottom, clientHeight - bottom),
  });
  const { behind, ...covered } = coveredFor(view.dom);
  const clear = within(covered);
  if (clear.top === space.top && clear.bottom === space.bottom) return space;
  const room = roomAt(view, view.state.selection.main.head, clear);
  if (room >= (behind ? view.defaultLineHeight : ROW)) return clear;
  return within(
    visualViewportInsets(view.dom.ownerDocument.defaultView ?? window),
  );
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
    const height = roomAt(view, popup.pos, space) / view.scaleY;
    put(dom, SPACE_WIDTH, (space.right - space.left) / view.scaleX);
    put(dom, SPACE_HEIGHT, Math.max(0, height));
  }
}

/** Whole pixels, rounded down: a fraction over the space would have CodeMirror shorten it after all. */
function put(dom: HTMLElement, name: string, px: number) {
  const value = `${Math.floor(px)}px`;
  if (dom.style.getPropertyValue(name) !== value)
    dom.style.setProperty(name, value);
}

export const tooltipSpace = tooltips({
  tooltipSpace: (view) => {
    const space = spaces.get(view);
    spaces.delete(view);
    return space ?? visibleSpace(view);
  },
});
