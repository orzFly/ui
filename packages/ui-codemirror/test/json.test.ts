import { highlightingFor, syntaxTree } from "@codemirror/language";
import { EditorState, type Extension } from "@codemirror/state";
import { type DecorationSet, EditorView } from "@codemirror/view";
import { getStyleTags } from "@lezer/highlight";
import {
  defaultTheme,
  nord,
  resolvePalette,
  syntaxInk,
  type TextMateTheme,
  type Tokens,
} from "@orz/themes";
import { afterEach, describe, expect, it } from "vitest";
import { type PartLooks, partCascaded } from "../../ui/test/part-css.ts";
import {
  jsonColourStyle,
  jsonMarks,
  jsonSupport,
} from "../src/extensions/json.ts";
import { JSON_COLOURS, JSON_SCOPES } from "../src/lib/json-colour-table.ts";
import {
  syntaxInk as syntaxInkFacet,
  syntaxTheme,
} from "../src/lib/syntax-theme.ts";
import { tokenColour } from "../src/lib/text-mate.ts";
import { partClass } from "../src/names.ts";

const stateOf = (doc: string, extensions: Extension = []) =>
  EditorState.create({ doc, extensions: [jsonSupport, extensions] });

/** The marks over the whole document, as `[text, class]`. */
function marked(doc: string): [string, string][] {
  const state = stateOf(doc);
  const set: DecorationSet = jsonMarks(state, [{ from: 0, to: doc.length }]);
  const out: [string, string][] = [];
  set.between(0, doc.length, (from, to, mark) => {
    out.push([doc.slice(from, to), String(mark.spec.class)]);
  });
  return out;
}

/** The highlighter's class for the token at `at`. */
function highlightAt(state: EditorState, at: number) {
  const node = syntaxTree(state).resolveInner(at, 1);
  return highlightingFor(state, getStyleTags(node)?.tags ?? []);
}

/** The style the editor element takes from jsonSupport, as an object. */
function editorStyle(extensions: Extension): Record<string, string> {
  const state = stateOf("{}", extensions);
  const attrs = state
    .facet(EditorView.editorAttributes)
    .filter((source) => typeof source === "object")
    .find((source) => source.class === "cm-code");
  return Object.fromEntries(
    (attrs?.style ?? "")
      .split(";")
      .filter((part) => part.trim() !== "")
      .map((part) => part.split(":").map((side) => side.trim())),
  );
}

const views: EditorView[] = [];
afterEach(() => {
  for (const view of views.splice(0)) view.destroy();
});

describe("jsonSupport", () => {
  it("parses JSON and colours a property name", () => {
    const state = EditorState.create({
      doc: '{"a": 1}',
      extensions: jsonSupport,
    });
    const node = syntaxTree(state).resolveInner(2, 1);
    expect(node.name).toBe("PropertyName");
    // The node's own tags, so a parser and a HighlightStyle that stop
    // agreeing on what a property name is fail here.
    const styleTags = getStyleTags(node)?.tags ?? [];
    expect(highlightingFor(state, styleTags)).toMatch(/\S/);
  });

  it("colours the colon and the comma apart", () => {
    const doc = '{"a": 1, "b": 2}';
    const state = stateOf(doc);
    const colon = highlightAt(state, doc.indexOf(":"));
    const comma = highlightAt(state, doc.indexOf(","));
    expect(colon).toMatch(/\S/);
    expect(comma).toMatch(/\S/);
    expect(colon).not.toBe(comma);
  });

  it("sets the editor in code's type", () => {
    const view = new EditorView({ state: stateOf("{}") });
    views.push(view);
    expect(view.dom.classList.contains("cm-code")).toBe(true);
  });
});

describe("jsonMarks", () => {
  it("marks the quotes of keys and strings, and a key's text by its depth", () => {
    expect(marked('{"a": "x"}')).toEqual([
      ['"', "cm-json-key-quote"],
      ["a", "cm-json-key-1"],
      ['"', "cm-json-key-quote"],
      ['"', "cm-json-string-quote"],
      ['"', "cm-json-string-quote"],
    ]);
  });

  it("counts the objects around a key, not the arrays", () => {
    const keys = marked('{"a": {"b": [{"c": 1}]}}').filter(([, name]) =>
      /key-\d/.test(name),
    );
    expect(keys).toEqual([
      ["a", "cm-json-key-1"],
      ["b", "cm-json-key-2"],
      ["c", "cm-json-key-3"],
    ]);
  });

  it("marks a key deeper than nine objects as the ninth", () => {
    let doc = "1";
    for (let depth = 12; depth >= 1; depth--) doc = `{"k${depth}": ${doc}}`;
    const keys = marked(doc).filter(([, name]) => /key-\d/.test(name));
    expect(keys).toHaveLength(12);
    expect(keys.at(-1)).toEqual(["k12", "cm-json-key-9"]);
    expect(keys[8]).toEqual(["k9", "cm-json-key-9"]);
    expect(keys[7]).toEqual(["k8", "cm-json-key-8"]);
  });

  it("marks nothing in a string still being typed", () => {
    expect(marked('{"a": "unfinished')).toEqual([
      ['"', "cm-json-key-quote"],
      ["a", "cm-json-key-1"],
      ['"', "cm-json-key-quote"],
    ]);
  });

  it("marks an empty key's quotes and nothing between them", () => {
    expect(marked('{"": 1}')).toEqual([
      ['"', "cm-json-key-quote"],
      ['"', "cm-json-key-quote"],
    ]);
  });
});

describe("the editor's colours", () => {
  it("are the table's for a theme pierre names", () => {
    const style = editorStyle(syntaxTheme.of("dracula"));
    const dracula = JSON_COLOURS.dracula;
    expect(style["--orz-json-key"]).toBe(dracula.key);
    expect(style["--orz-json-string"]).toBe(dracula.string);
    expect(style["--orz-json-colon"]).toBe(dracula.colon);
    expect(style["--orz-json-comma"]).toBe(dracula.comma);
    // One colour for every key: no depth of its own.
    expect(style["--orz-json-key-2"]).toBeUndefined();
  });

  // As CodeBlock's are, by the same rule: a theme pierre names is drawn for a page of its own.
  it("are stepped to read on the page's grounds, a hue that reads kept as it is", () => {
    const tokens = resolvePalette(nord, "dark")?.tokens as Tokens;
    const ink = syntaxInk(tokens, "dark");
    const style = editorStyle([syntaxTheme.of("nord"), syntaxInkFacet.of(ink)]);
    const { "key-quote": quote, string } = JSON_COLOURS.nord;
    expect(style["--orz-json-string"]).toBe(ink.of(string));
    expect(style["--orz-json-key-quote"]).toBe(ink.of(quote));
    expect(Object.values(JSON_COLOURS.nord)).not.toEqual(Object.values(style));
    // A palette's own was held as it was made.
    const own = defaultTheme.dark?.syntax as TextMateTheme;
    expect(editorStyle([syntaxTheme.of(own), syntaxInkFacet.of(ink)])).toEqual(
      editorStyle(syntaxTheme.of(own)),
    );
  });

  it("give each depth its own in a theme that colours keys by depth", () => {
    const style = editorStyle(syntaxTheme.of("tokyo-night"));
    const keys = JSON_COLOURS["tokyo-night"].key;
    expect(Array.isArray(keys)).toBe(true);
    expect(style["--orz-json-key"]).toBe(keys[0]);
    for (let depth = 2; depth <= 9; depth++) {
      expect(style[`--orz-json-key-${depth}`], `${depth}`).toBe(
        keys[depth - 1],
      );
    }
  });

  it("are read off a palette's own theme", () => {
    const theme = defaultTheme.light?.syntax as TextMateTheme;
    const style = editorStyle(syntaxTheme.of(theme));
    expect(style["--orz-json-key"]).toBe(
      tokenColour(theme, JSON_SCOPES.key[0]),
    );
    expect(style["--orz-json-number"]).toBe(
      tokenColour(theme, JSON_SCOPES.number),
    );
    expect(style["--orz-json-bracket"]).toBe(
      tokenColour(theme, JSON_SCOPES.bracket),
    );
    expect(jsonColourStyle(theme)).toBe(jsonColourStyle(theme));
  });

  it("are none for a name the table has not, or outside a CodeEditor", () => {
    expect(editorStyle(syntaxTheme.of("no-such-theme"))).toEqual({});
    expect(editorStyle([])).toEqual({});
  });
});

// The look sets the type and CodeEditor's theme reads it (code-editor.test.tsx):
// iOS zooms into a focused field under 16px, so under a finger it keeps the
// shell's.
describe("code's type", () => {
  /** What the look gives `property` of the root this language marks, in a CodeEditor. */
  function given(property: string, looks: PartLooks) {
    const host = document.createElement("div");
    host.className = partClass("code-editor");
    const view = new EditorView({ parent: host, extensions: [jsonSupport] });
    const value = partCascaded(view.dom, property, looks);
    view.destroy();
    return value;
  }

  it("is 13px on 20px lines from md, and the shell's size under a finger", () => {
    const type = (looks: PartLooks) =>
      ["--orz-cm-font", "--orz-cm-size", "--orz-cm-leading"].map((property) =>
        given(property, looks),
      );
    const mono = "var(--orz-font-mono)";
    expect(type({})).toEqual([mono, undefined, undefined]);
    expect(type({ wide: true })).toEqual([
      mono,
      "var(--diffs-font-size, 13px)",
      "var(--diffs-line-height, 20px)",
    ]);
    // At md and up too, which the forced touch branch weighs no more than.
    for (const wide of [false, true])
      expect(type({ wide, touch: true })).toEqual([mono, "initial", "1.5"]);
  });
});
