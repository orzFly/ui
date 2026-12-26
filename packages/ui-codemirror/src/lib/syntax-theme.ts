import { Facet } from "@codemirror/state";
import type { SyntaxInk, TextMateTheme } from "@orz/ui/theme";

/**
 * The syntax theme the page shows code in: a name pierre resolves, or a
 * palette's own theme. `CodeEditor` provides it for the side on screen, so a
 * language colours its tokens as the Code view would; undefined outside one.
 */
export const syntaxTheme = Facet.define<
  string | TextMateTheme,
  string | TextMateTheme | undefined
>({
  combine: (values) => values[0],
});

/** What steps the colours of a theme given by name to read on the page's grounds. */
export const syntaxInk = Facet.define<SyntaxInk, SyntaxInk | undefined>({
  combine: (values) => values[0],
});
