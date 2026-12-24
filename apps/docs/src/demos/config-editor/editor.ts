import { Prec, RangeSet, StateField } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutterLineClass,
} from "@codemirror/view";
import { checkJson, type JsonProblem } from "./json-check.ts";

/** Names the message under the editor, which reads the same problem. */
export const PROBLEM_ID = "config-problem";

const problemMark = Decoration.mark({ class: "cm-json-problem" });

// The problem's line number turns red and bold too, a cue that needs no hue: the
// wavy line, often under one character, can fall under a key of much the same red.
class ProblemLine extends GutterMarker {
  elementClass = "cm-json-problem-line";
}
const problemLine = new ProblemLine();

/** The first problem in the document, the one named under the editor. */
const problemField = StateField.define<JsonProblem | null>({
  create: (state) => checkJson(state.doc.toString()),
  update: (problem, transaction) =>
    transaction.docChanged
      ? checkJson(transaction.state.doc.toString())
      : problem,
  provide: (field) => [
    EditorView.decorations.compute([field], (state) => {
      const problem = state.field(field);
      // At the end of the file there is no character left to underline.
      if (problem === null || problem.from === problem.to) {
        return Decoration.none;
      }
      return Decoration.set(problemMark.range(problem.from, problem.to));
    }),
    gutterLineClass.compute([field], (state) => {
      const problem = state.field(field);
      if (problem === null) return RangeSet.empty;
      return RangeSet.of(problemLine.range(state.doc.line(problem.line).from));
    }),
    EditorView.contentAttributes.of((view) =>
      view.state.field(field) === null
        ? null
        : { "aria-invalid": "true", "aria-describedby": PROBLEM_ID },
    ),
  ],
});

const configTheme = Prec.highest(
  EditorView.theme({
    ".cm-json-problem": {
      textDecoration: "underline wavy var(--orz-destructive)",
      textUnderlineOffset: "3px",
    },
    ".cm-json-problem-line": {
      color: "var(--orz-destructive-ink)",
      fontWeight: "600",
    },
  }),
);

/** What a config file adds to the CodeEditor shell; built once, as CodeEditor reconfigures on a new one. */
export const configExtensions = [problemField, configTheme];
