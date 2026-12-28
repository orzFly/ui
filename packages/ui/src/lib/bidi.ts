// Hebrew, Arabic and the scripts beside them, their forms and the two blocks past U+FFFF, by their
// leading halves; and the marks that set a direction by themselves.
const FROM_THE_RIGHT =
  /[\u0590-\u08ff\u200f\u202a-\u202e\u2066-\u2069\ufb1d-\ufdff\ufe70-\ufeff\ud802\ud803\ud83a\ud83b]/;

/**
 * Whether a text among other words, a name in a sentence, a key before its colon, needs an element of
 * its own, `<bdi dir="auto">`, to read right in a line read from the left. Loose in it, Arabic ending
 * in a full stop has the stop on the wrong side, and takes the quotes and the brackets beside it
 * along. Any other text reads the same without, and a list of a thousand rows of it scrolls faster
 * for that.
 */
export const isolates = (text: string): boolean => FROM_THE_RIGHT.test(text);
