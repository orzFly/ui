import { syntaxTree } from "@codemirror/language";
import {
  type EditorState,
  type Extension,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type Text,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  Direction,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { directionOf, isolates } from "@orz/ui/lib/bidi";

const LTR = Decoration.line({ attributes: { dir: "ltr" } });
const RTL = Decoration.line({ attributes: { dir: "rtl" } });

/** How much of a line is read for its first letter. */
const LEAD = 500;
/** What is no word of the text: code in the line, an address written out. */
const SOURCE = /`[^`]*`|https?:\/\/\S+/g;

/** The editor stands on a page read from the right. */
const fromRight = StateEffect.define<null>();

function hasRightToLeft(doc: Text): boolean {
  for (const chunk of doc.iter()) if (isolates(chunk)) return true;
  return false;
}

/**
 * Whether any line may read another way than the editor: a text in a script read from the right has
 * been in it, or the page is read from there. Asked for each line's direction, CodeMirror reads the
 * line's computed style wherever it places the caret, and an editor of English on an English page has
 * no need of it.
 */
const mixed = StateField.define<boolean>({
  create: (state) => hasRightToLeft(state.doc),
  update(value, transaction) {
    if (value || transaction.effects.some((effect) => effect.is(fromRight)))
      return true;
    if (!transaction.docChanged) return false;
    let found = false;
    transaction.changes.iterChanges((_fromA, _toA, _fromB, _toB, inserted) => {
      found ||= hasRightToLeft(inserted);
    });
    return found;
  },
  provide: (field) => EditorView.perLineTextDirection.from(field),
});

/** The lines of code blocks in `from`…`to`, which read from the left whatever is in them. */
function codeIn(state: EditorState, from: number, to: number) {
  const found: { from: number; to: number }[] = [];
  syntaxTree(state).iterate({
    from,
    to,
    enter: (node) => {
      if (node.name !== "FencedCode" && node.name !== "CodeBlock") return;
      found.push({ from: node.from, to: node.to });
      return false;
    },
  });
  return found;
}

function build(view: EditorView, base: Direction): DecorationSet {
  const { state } = view;
  const builder = new RangeSetBuilder<Decoration>();
  let last = -1;
  for (const { from, to } of view.visibleRanges) {
    const code = codeIn(state, from, to);
    for (let pos = from; pos <= to; ) {
      const line = state.doc.lineAt(pos);
      pos = line.to + 1;
      if (line.from <= last) continue;
      last = line.from;
      const way = code.some((at) => line.from <= at.to && line.to >= at.from)
        ? "ltr"
        : directionOf(line.text.slice(0, LEAD).replace(SOURCE, ""));
      if (way === undefined || (way === "rtl") === (base === Direction.RTL))
        continue;
      builder.add(line.from, line.from, way === "rtl" ? RTL : LTR);
    }
  }
  return builder.finish();
}

const lines = ViewPlugin.fromClass(
  class {
    base: Direction;
    decorations: DecorationSet = Decoration.none;

    constructor(view: EditorView) {
      this.base = view.textDirection;
      if (view.state.field(mixed)) this.decorations = build(view, this.base);
    }

    update(update: ViewUpdate) {
      const { view, state, startState } = update;
      const turned = view.textDirection !== this.base;
      this.base = view.textDirection;
      if (!state.field(mixed)) {
        // A view takes no transaction while it is being updated.
        if (this.base === Direction.RTL)
          queueMicrotask(() => {
            if (view.dom.isConnected && !view.state.field(mixed))
              view.dispatch({ effects: fromRight.of(null) });
          });
        return;
      }
      if (
        turned ||
        update.docChanged ||
        update.viewportChanged ||
        !startState.field(mixed) ||
        syntaxTree(startState) !== syntaxTree(state)
      )
        this.decorations = build(view, this.base);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

/**
 * Each line of a Markdown document by itself: from the right where its first word is Arabic or Hebrew,
 * from the left where it is not, and as the editor does with no word in it. Code reads from the left.
 * The caret, a drawn selection and the arrow keys follow the line they are in.
 */
export const lineDirection: Extension = [mixed, lines];
