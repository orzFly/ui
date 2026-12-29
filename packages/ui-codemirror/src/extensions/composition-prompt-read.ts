import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { isIOS } from "../lib/platform.ts";

/** The slice of @codemirror/view's private DOMObserver this module touches. */
type Observed = { observer?: { forceFlush?: () => void } };

function read(view: EditorView) {
  if (!isIOS()) return;
  // Fail open: a CodeMirror that has moved this method reads in its own time,
  // which only costs the bug below.
  (view as unknown as Observed).observer?.forceFlush?.();
}

/**
 * Take what an input method writes into the document as soon as it is
 * written, on iOS.
 *
 * CodeMirror reads a composition that got shorter only in the next frame
 * there, and pinyin makes one shorter on its way to most words, as `ti an`
 * becomes `tian`. A dispatch inside that frame, whoever makes it and whatever
 * it is for (a completion's answer, a prop reconfigured, an effect), throws
 * the unread text away and draws the document's old text back. The input
 * method goes on from its own, so stray letters stay in the document, or the
 * picked word is lost; and a dispatch that finds the composition's node gone
 * from the page throws, which takes the React tree with it.
 *
 * Read at once, nothing is ever left for a dispatch to throw away, so no
 * writer has to ask whether a composition is open: that would not be enough,
 * as the word just picked is still unread when the composition has ended, nor
 * right on Android, where every English word is composed.
 *
 * The frame is there for the end of a composition: iOS takes the text out and
 * puts the final word in, and to read between the two would lose the word. So
 * a deletion is left alone until the composition ends, right after it.
 */
export const compositionPromptRead: Extension = EditorView.domEventObservers({
  input: (event, view) => {
    // What puts text in says which; what only takes it out has none.
    if ((event as InputEvent).data) read(view);
  },
  compositionend: (_event, view) => read(view),
});
