import { EditorState } from "@codemirror/state";
import { gutterLineClass } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { configExtensions } from "../src/demos/config-editor/editor.ts";

/** The lines whose number carries `name`, 1-based. */
function linesMarked(state: EditorState, name: string): number[] {
  const lines: number[] = [];
  for (const set of state.facet(gutterLineClass)) {
    set.between(0, state.doc.length, (from, _to, marker) => {
      if (marker.elementClass.split(" ").includes(name)) {
        lines.push(state.doc.lineAt(from).number);
      }
    });
  }
  return lines;
}

describe("the config editor's problem line", () => {
  it("marks the number of the line the problem is on, until it is fixed", () => {
    const broken = '{\n  "a": 1\n  "b": 2\n}';
    let state = EditorState.create({
      doc: broken,
      extensions: configExtensions,
    });
    expect(linesMarked(state, "cm-json-problem-line")).toEqual([3]);

    const comma = broken.indexOf("1") + 1;
    state = state.update({ changes: { from: comma, insert: "," } }).state;
    expect(linesMarked(state, "cm-json-problem-line")).toEqual([]);
  });
});
