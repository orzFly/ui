// An iPhone's keyboard told to go while a word of its input method is open: pinyin with no word picked for
// it. Safari takes the focus off the field and comes back for the word 4 to 41 ms later. It sets a selection
// round it, which gives the field the focus again, writes it in, and scrolls the page until the caret shows
// over the keyboard, which is on its way out but still counts (iOS 26.4 and 27.3, UI-769). It is the caret
// that Safari looks for, so `preventScroll` has no part in it: a bar that has gone down with the keyboard by
// then has the caret behind the keys, and the page goes by just that much, for good.
//
// So the bar waits for the word, and the field is let go of once more after it, as it is where no word was
// open. It would keep a focus that brings no keyboard, and the next tap on it no `focus` event.

import { hasFocus } from "./keyboard.ts";

/** How long after the focus moves a keyboard is given to be there, or gone. */
export const KEYBOARD_MS = 1000;

/** How long after it has the word Safari may still be scrolling to the caret: 118 ms were seen. */
const SCROLL_MS = 150;

type Word = {
  field: HTMLElement;
  /** When the focus left the field with the word open, and whether for no other. */
  left: number | null;
  isLetGo: boolean;
  /** When Safari had it. */
  taken: number | null;
};

/** The word that is open in each document that is followed, or that was as its field was left. */
const words = new WeakMap<Document, Word>();

/** The events `noteWord` is to be told of, once they are through the field's own listeners. */
export const WORD_EVENTS = [
  "compositionstart",
  "compositionend",
  "focusout",
] as const;

/** Keeps note of the word that is open in `doc`, from its `WORD_EVENTS`. */
export function noteWord(doc: Document, event: Event): void {
  const field = event.composedPath()[0] as HTMLElement;
  if (event.type === "compositionstart") {
    words.set(doc, { field, left: null, isLetGo: false, taken: null });
    return;
  }
  const word = words.get(doc);
  if (word === undefined || word.field !== field || word.taken !== null) return;
  if (event.type === "focusout") {
    word.left = performance.now();
    word.isLetGo = (event as FocusEvent).relatedTarget === null;
    return;
  }
  if (word.left === null) {
    words.delete(doc);
    return;
  }
  word.taken = performance.now();
  // Not for a reader who went on to another field, from which Safari took the focus back.
  if (word.isLetGo)
    queueMicrotask(() => {
      if (hasFocus(field)) field.blur();
    });
}

/** Whether Safari is about to come back for a word in `doc`, or to scroll to it: for a second at most. */
export function isTakingWord(doc: Document): boolean {
  const word = words.get(doc);
  if (word === undefined || word.left === null) return false;
  const now = performance.now();
  return word.taken === null
    ? now - word.left < KEYBOARD_MS
    : now - word.taken < SCROLL_MS;
}
