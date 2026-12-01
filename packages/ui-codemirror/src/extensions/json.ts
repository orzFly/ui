import {
  HighlightStyle,
  LRLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { type Extension, Prec } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { parser as jsonParser } from "@lezer/json";

const jsonHighlighting = HighlightStyle.define([
  { tag: tags.propertyName, color: "var(--primary)" },
  { tag: tags.string, color: "var(--foreground)" },
  { tag: tags.number, color: "var(--foreground)" },
  { tag: [tags.bool, tags.null], color: "var(--muted-foreground)" },
  { tag: tags.punctuation, color: "var(--muted-foreground)" },
]);

// The earliest source of an attribute wins, and a caller may pass this
// through CodeEditor's `extensions`, which come after the shell's prose
// attributes; `high` beats them from there too.
const codeInput = Prec.high(
  EditorView.contentAttributes.of({
    spellcheck: "false",
    autocapitalize: "off",
    autocorrect: "off",
  }),
);

/**
 * JSON language support. `@lezer/json` rather than `@codemirror/lang-json`:
 * the lang- package is a thin wrapper whose only extra dependency is this
 * same parser, and hand-rolling a highlighter would be rewriting a worse
 * version of exactly the thing this does.
 *
 * It also turns off `CodeEditor`'s spell check, autocapitalize and
 * autocorrect: JSON is not prose, and they would underline every key and
 * capitalise one typed on a phone.
 */
export const jsonSupport: Extension = [
  LRLanguage.define({ parser: jsonParser }),
  syntaxHighlighting(jsonHighlighting),
  codeInput,
];
