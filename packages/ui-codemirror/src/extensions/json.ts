import {
  HighlightStyle,
  LRLanguage,
  syntaxHighlighting,
  syntaxTree,
} from "@codemirror/language";
import {
  type EditorState,
  type Extension,
  Prec,
  RangeSetBuilder,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { styleTags, Tag, tags } from "@lezer/highlight";
import { parser as jsonParser } from "@lezer/json";
import type { SyntaxInk, TextMateTheme } from "@orz/ui/theme";
import { codeHang } from "../lib/code-hang.ts";
import { JSON_COLOURS, JSON_SCOPES } from "../lib/json-colour-table.ts";
import {
  JSON_ROLES,
  type JsonColours,
  type JsonRole,
  KEY_DEPTHS,
  keyDepthVar,
  roleVar,
} from "../lib/json-roles.ts";
import { syntaxInk, syntaxTheme } from "../lib/syntax-theme.ts";
import { tokenColour } from "../lib/text-mate.ts";

// The colon apart from the comma: a theme may colour the two differently.
const colon = Tag.define(tags.separator);

const language = LRLanguage.define({
  parser: jsonParser.configure({ props: [styleTags({ ":": colon })] }),
});

// Each kind in its theme colour, which the editor element carries as a
// custom property, or today's where no theme does.
const colour = (role: JsonRole, fallback: string) =>
  `var(${roleVar(role)}, var(${fallback}))`;
const KEY = colour("key", "--orz-primary");
const STRING = colour("string", "--orz-foreground");

const jsonHighlighting = HighlightStyle.define([
  { tag: tags.propertyName, color: KEY },
  { tag: tags.string, color: STRING },
  { tag: tags.number, color: colour("number", "--orz-foreground") },
  { tag: tags.bool, color: colour("bool", "--orz-muted-foreground") },
  { tag: tags.null, color: colour("null", "--orz-muted-foreground") },
  { tag: colon, color: colour("colon", "--orz-muted-foreground") },
  { tag: tags.separator, color: colour("comma", "--orz-muted-foreground") },
  { tag: tags.bracket, color: colour("bracket", "--orz-muted-foreground") },
]);

// A key's text by how many objects hold it, and the quotes of a key and of a
// string, which a theme may colour apart from what they enclose. Each falls
// back to its token's colour.
const markTheme = EditorView.theme({
  ".cm-json-key-quote": {
    color: `var(${roleVar("key-quote")}, ${KEY})`,
  },
  ".cm-json-string-quote": {
    color: `var(${roleVar("string-quote")}, ${STRING})`,
  },
  ...Object.fromEntries(
    Array.from({ length: KEY_DEPTHS }, (_, index) => [
      `.cm-json-key-${index + 1}`,
      {
        color: index === 0 ? KEY : `var(${keyDepthVar(index + 1)}, ${KEY})`,
      },
    ]),
  ),
});

const keyQuote = Decoration.mark({ class: "cm-json-key-quote" });
const stringQuote = Decoration.mark({ class: "cm-json-string-quote" });
const keyAt = Array.from({ length: KEY_DEPTHS }, (_, index) =>
  Decoration.mark({ class: `cm-json-key-${index + 1}` }),
);

/**
 * The quotes of each key and string in `ranges`, and each key's text by its
 * depth: the objects around it, an array not counting, `KEY_DEPTHS` at most.
 * A quote is marked only where one is: a string still being typed has no
 * closing one yet.
 */
export function jsonMarks(
  state: EditorState,
  ranges: readonly { from: number; to: number }[],
): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = state.doc;
  const quoted = (at: number) => doc.sliceString(at, at + 1) === '"';
  // Ranges may meet inside one string; it is marked once.
  let last = -1;
  for (const { from, to } of ranges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        if (node.name !== "String" && node.name !== "PropertyName") return;
        if (node.from < last) return false;
        last = node.to;
        const key = node.name === "PropertyName";
        const quote = key ? keyQuote : stringQuote;
        const open = quoted(node.from) ? node.from + 1 : node.from;
        const close =
          node.to - 1 >= open && quoted(node.to - 1) ? node.to - 1 : node.to;
        if (open > node.from) builder.add(node.from, open, quote);
        if (key && close > open) {
          let depth = 0;
          for (let up = node.node.parent; up !== null; up = up.parent) {
            if (up.name === "Object") depth++;
          }
          const at = Math.min(Math.max(depth, 1), KEY_DEPTHS);
          builder.add(open, close, keyAt[at - 1]);
        }
        if (close < node.to) builder.add(close, node.to, quote);
        return false;
      },
    });
  }
  return builder.finish();
}

// Above the highlighter, so the marks are the inner elements and their
// colours win over the token's. The highlighter is `high` itself, so the
// marks come before it in jsonSupport, the earlier of two at one level
// ranking higher.
const marks = Prec.high(
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = jsonMarks(view.state, view.visibleRanges);
      }

      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        ) {
          this.decorations = jsonMarks(update.state, update.view.visibleRanges);
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  ),
);

type Role = Exclude<JsonRole, "key">;
const ROLES = JSON_ROLES.filter((role): role is Role => role !== "key");

/** A palette's own theme, read as shiki would colour each kind of token. */
function coloursOf(theme: TextMateTheme): JsonColours {
  const keys = JSON_SCOPES.key.map((scopes) => tokenColour(theme, scopes));
  return {
    key: new Set(keys).size === 1 ? keys[0] : keys,
    ...(Object.fromEntries(
      ROLES.map((role) => [role, tokenColour(theme, JSON_SCOPES[role])]),
    ) as Record<Role, string>),
  };
}

const byObject = new WeakMap<TextMateTheme, string>();

/** A theme's colours as `ink` steps them, which leaves one that is no plain hex as it is. */
function held(colours: JsonColours, ink: SyntaxInk | undefined): JsonColours {
  if (ink === undefined) return colours;
  const of = (colour: string) =>
    /^#[\da-f]{6}$/i.test(colour) ? ink.of(colour) : colour;
  const { key, ...roles } = colours;
  return {
    key: typeof key === "string" ? of(key) : key.map(of),
    ...(Object.fromEntries(
      Object.entries(roles).map(([role, colour]) => [role, of(colour)]),
    ) as Record<Role, string>),
  };
}

/**
 * The custom properties for `theme`'s colours, or "" for a name the table has not. A theme given by
 * name has them stepped by `ink`; a palette's own was held to its page when it was made.
 */
export function jsonColourStyle(
  theme: string | TextMateTheme | undefined,
  ink?: SyntaxInk,
): string {
  if (theme === undefined) return "";
  if (typeof theme === "string") {
    const colours = JSON_COLOURS[theme];
    return colours === undefined ? "" : declarations(held(colours, ink));
  }
  let style = byObject.get(theme);
  if (style === undefined) {
    style = declarations(coloursOf(theme));
    byObject.set(theme, style);
  }
  return style;
}

function declarations({ key, ...roles }: JsonColours): string {
  const keys = typeof key === "string" ? [key] : key;
  return [
    ...keys.map((value, index) => `${keyDepthVar(index + 1)}: ${value}`),
    ...Object.entries(roles).map(
      ([role, value]) => `${roleVar(role as Role)}: ${value}`,
    ),
  ].join("; ");
}

// The colours of the syntax theme on screen, which CodeEditor provides, and
// the class code-editor.css sets code's own type by.
const editorColours = EditorView.editorAttributes.compute(
  [syntaxTheme, syntaxInk],
  (state) => {
    const style = jsonColourStyle(
      state.facet(syntaxTheme),
      state.facet(syntaxInk),
    );
    const attrs: Record<string, string> = { class: "cm-code" };
    if (style !== "") attrs.style = style;
    return attrs;
  },
);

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
 * Inside `CodeEditor` it colours JSON in the syntax theme of the palette on
 * screen, as `CodeBlock` does, quotes, colons and a key's depth included;
 * elsewhere, in the page's own foreground, muted foreground and primary.
 * Inside `CodeEditor` it also sets the code's own type, `CodeBlock`'s, which
 * comes from that component's look: a bare `EditorView` keeps its own. It
 * hangs a long line's continuation rows as `CodeBlock` does.
 *
 * It also turns off `CodeEditor`'s spell check, autocapitalize and
 * autocorrect: JSON is not prose, and they would underline every key and
 * capitalise one typed on a phone.
 */
export const jsonSupport: Extension = [
  language,
  marks,
  syntaxHighlighting(jsonHighlighting),
  markTheme,
  editorColours,
  codeInput,
  codeHang,
];
