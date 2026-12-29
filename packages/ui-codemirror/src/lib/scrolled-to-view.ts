import { EditorView } from "@codemirror/view";
import { pinnedRound } from "@orz/ui/lib/focus-in-place";
import { isTouchWebKit } from "@orz/ui/lib/platform";

/**
 * An `EditorView` that an iPhone scrolls the page to as `focus()` brings its keyboard, as it does for a
 * text field.
 *
 * CodeMirror keeps a focus from scrolling anything: in Safari from 26 on it gives a plain one, and puts back
 * where the page was if that has moved it. In an editor near the foot of the window it has, by the few
 * pixels to the caret, and the page put back is the end of Safari's own scroll, which comes with the
 * keyboard: the editor stayed behind the keys (UI-767, some 10 of 30 times on 26.4 and 27.3).
 *
 * A selection set in the editor gives it the focus as well, and moves nothing (WebKit's
 * FrameSelection::setFocusedElementIfNeeded, DOMSelection::collapse). So the caret goes in first, and
 * CodeMirror finds the editor in focus and the page where it was. What scrolls round the editor within the
 * page is left alone, as before, and so is a bar that keeps its field in sight itself.
 */
export class ScrolledToView extends EditorView {
  override focus() {
    if (
      isTouchWebKit() &&
      !this.hasFocus &&
      pinnedRound(this.contentDOM) === null
    ) {
      const { node, offset } = this.domAtPos(this.state.selection.main.head);
      this.contentDOM.ownerDocument.getSelection()?.collapse(node, offset);
    }
    super.focus();
  }
}
