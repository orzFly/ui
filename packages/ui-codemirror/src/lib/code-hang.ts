import {
  type EditorState,
  type Extension,
  RangeSetBuilder,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import {
  hangLength,
  leadingIndent,
  WRAP_MARKER,
  WRAP_MARKER_FORCED,
} from "@orz/ui/lib/wrap-hang";

// A long line's continuation rows hang past its indentation behind a faint
// ↳, by the rule CodeBlock's wrapped lines follow, so a file reads the same
// being edited as being read.

/** Set on a line that starts with whitespace: how far its rows hang. */
const HANG = "--orz-wrap-hang";

/** A line's own padding at its start, before the hang: 1ch beside line numbers. */
const LINE_PAD = "var(--orz-cm-line-pad, 0px)";

/**
 * The decorations for the lines in `ranges` that start with whitespace, each
 * hanging no further than `cap` pixels: half the text's width, past which the
 * ↳ alone says what a row is.
 */
export function hangDecorations(
  state: EditorState,
  ranges: readonly { from: number; to: number }[],
  cap: number,
): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const tab = `${state.tabSize}ch`;
  const most = `${Math.round(cap * 100) / 100}px`;
  let last = -1;
  for (const { from, to } of ranges) {
    for (let pos = from; pos <= to; ) {
      const line = state.doc.lineAt(pos);
      pos = line.to + 1;
      if (line.from <= last) continue;
      last = line.from;
      const indent = leadingIndent(line.text, tab);
      if (indent === null) continue;
      builder.add(
        line.from,
        line.from,
        Decoration.line({
          attributes: { style: `${HANG}: ${hangLength(indent, most)}` },
        }),
      );
    }
  }
  return builder.finish();
}

/** Half the width a line's text runs in, its padding at each end left out. */
function capOf(view: EditorView): number | null {
  const line = view.contentDOM.querySelector<HTMLElement>(".cm-line");
  if (line === null) return null;
  // The end padding is the line's own; the start's has the hang added to it.
  const pad = Number.parseFloat(getComputedStyle(line).paddingRight) || 0;
  const width = line.clientWidth - 2 * pad;
  return width > 0 ? width / 2 : null;
}

const hangPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet = Decoration.none;
    cap: number | null = null;

    update(update: ViewUpdate) {
      let changed =
        update.docChanged ||
        update.viewportChanged ||
        update.startState.tabSize !== update.state.tabSize;
      // Read only once CodeMirror has measured: the layout is fresh then, and
      // reading it costs no extra pass.
      if (update.geometryChanged) {
        const cap = capOf(update.view);
        if (cap !== this.cap) {
          this.cap = cap;
          changed = true;
        }
      }
      if (changed) {
        this.decorations =
          this.cap === null
            ? Decoration.none
            : hangDecorations(
                update.state,
                update.view.visibleRanges,
                this.cap,
              );
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

// Padding and a negative indent rather than `text-indent: … hanging`, under
// which CodeMirror finds a row's start wrong and draws a drag's selection
// over the first row alone. Written under .cm-content to outweigh the line
// padding the editor's own themes set, whichever comes first.
const hangTheme = EditorView.theme({
  ".cm-content .cm-line": {
    position: "relative",
    paddingLeft: `calc(${LINE_PAD} + var(${HANG}, 2ch))`,
    textIndent: `calc(-1 * var(${HANG}, 2ch))`,
  },
  ".cm-content .cm-line::after": {
    content: '""',
    ...WRAP_MARKER,
    left: `calc(${LINE_PAD} + var(${HANG}, 2ch) - 2ch)`,
  },
  "@media (forced-colors: active)": {
    ".cm-content .cm-line::after": WRAP_MARKER_FORCED,
  },
});

/** Hangs a code editor's wrapped lines as CodeBlock's. */
export const codeHang: Extension = [hangPlugin, hangTheme];
