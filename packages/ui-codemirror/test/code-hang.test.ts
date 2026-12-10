import { EditorState } from "@codemirror/state";
import { hangLength, leadingIndent } from "@orz/ui/lib/wrap-hang";
import { describe, expect, it } from "vitest";
import { hangDecorations } from "../src/lib/code-hang.ts";

/** Each decorated line's number and the hang it sets. */
function hangs(doc: string, cap: number, tabSize = 2) {
  const state = EditorState.create({
    doc,
    extensions: EditorState.tabSize.of(tabSize),
  });
  const out: [number, string][] = [];
  hangDecorations(state, [{ from: 0, to: doc.length }], cap).between(
    0,
    doc.length,
    (from, _to, line) => {
      out.push([
        state.doc.lineAt(from).number,
        String(line.spec.attributes?.style),
      ]);
    },
  );
  return out;
}

describe("hangDecorations", () => {
  it("hangs a line that starts with whitespace by CodeBlock's rule", () => {
    const line = '    "a": 1';
    const indent = leadingIndent(line, "2ch");
    if (indent === null) throw new Error("no indent");
    expect(hangs(`{\n${line}\n}`, 120)).toEqual([
      [2, `--orz-wrap-hang: ${hangLength(indent, "120px")}`],
    ]);
  });

  it("leaves a line with no indentation to the theme's 2ch", () => {
    expect(hangs('{"a": 1}', 120)).toEqual([]);
  });

  it("runs tabs to the editor's own tab stops", () => {
    expect(hangs("\tx", 80, 4)).toEqual([
      [1, "--orz-wrap-hang: min(calc(calc(1 * 4ch) + 2ch), 80px)"],
    ]);
  });

  it("caps the hang at the width it is given", () => {
    expect(hangs("  x", 33.333)).toEqual([
      [1, "--orz-wrap-hang: min(calc(calc(2ch) + 2ch), 33.33px)"],
    ]);
  });

  it("decorates a line once where two ranges meet in it", () => {
    const doc = "  ab";
    const state = EditorState.create({ doc });
    let count = 0;
    hangDecorations(
      state,
      [
        { from: 0, to: 2 },
        { from: 3, to: 4 },
      ],
      100,
    ).between(0, doc.length, () => {
      count++;
    });
    expect(count).toBe(1);
  });
});
