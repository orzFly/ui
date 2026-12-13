import { closeCompletion, completionStatus } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { type HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import {
  Compartment,
  EditorState,
  type Extension,
  Prec,
  RangeSetBuilder,
} from "@codemirror/state";
import type { KeyBinding } from "@codemirror/view";
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  keymap,
  lineNumbers as lineNumbersExt,
  placeholder as placeholderExt,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { cn } from "@orz/ui";
import { useDirtySource } from "@orz/ui/lib/unsaved-guard";
import { syntaxSlots, useTheme } from "@orz/ui/theme";
import {
  type CSSProperties,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { compositionSafeMeasure } from "../extensions/composition-safe-measure.ts";
import { parkedTooltip } from "../extensions/parked-tooltip.ts";
import { tooltipSpace } from "../extensions/tooltip-space.ts";
import { syntaxTheme } from "../lib/syntax-theme.ts";

/**
 * The user event that marks a write as the program's rather than the
 * reader's. Tag a dispatch with
 * `Transaction.userEvent.of(PROGRAMMATIC_USER_EVENT)` (or
 * `userEvent: PROGRAMMATIC_USER_EVENT`) and it leaves `userChanged()` alone.
 */
export const PROGRAMMATIC_USER_EVENT = "orz.programmatic";

export type CodeEditorHandle = {
  getValue: () => string;
  /**
   * CAUTION: this dispatch is NOT annotated with `PROGRAMMATIC_USER_EVENT`,
   * so it counts as a user change. An owner that judges provenance through
   * `userChanged()` would read a `setValue` as the reader's edit; annotate
   * the write before using it under such an owner.
   */
  setValue: (value: string) => void;
  /**
   * Add to the end of the document, caret after it and scrolled into view.
   *
   * Unmarked, like `setValue`, but here on purpose: the text arrives because
   * the reader asked for it, so `userChanged()` reading true afterwards is
   * the right answer.
   */
  append: (text: string) => void;
  focus: () => void;
  /**
   * True when the document changed through a CM user event (typing, paste,
   * drop) since mount — provenance, not byte-equality: writes tagged
   * `PROGRAMMATIC_USER_EVENT` do not count.
   */
  userChanged: () => boolean;
  /**
   * Close an open completion panel, reporting whether there was one. An
   * editor inside a dismissable layer needs this because that layer listens
   * for Escape on the document in the capture phase and calls
   * `preventDefault` — after which CodeMirror's own handlers decline the
   * event, so the layer's owner has to do the closing.
   */
  dismissCompletion: () => boolean;
};

export type CodeEditorPurpose = "field" | "document";

export type CodeEditorProps = {
  /** Read once, at mount: the editor owns its document from then on. */
  initialValue?: string;
  placeholder?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
  readOnly?: boolean;
  /**
   * The caller owns both the live value and its dirty baseline. This editor
   * then acts only as a view and does not register a duplicate dirty source.
   */
  ownerManagedDirty?: boolean;
  /**
   * Caller's own key bindings, placed ahead of the base keymap. The order is
   * load-bearing: defaultKeymap binds Mod-Enter to insertBlankLine, so a
   * submit binding listed after it never fires.
   */
  keymap?: KeyBinding[];
  /** Language support, e.g. a markdown Language or a StreamLanguage. */
  language?: Extension;
  /** Token-level colouring to pair with `language`. */
  highlightStyle?: HighlightStyle;
  /**
   * Fires on every document change. Only for cheap derived state (an empty
   * draft disabling its submit button) — the document itself lives in the
   * editor, not in React.
   */
  onChange?: (value: string) => void;
  /**
   * Extra CodeMirror extensions, appended last. A facet whose earliest value
   * wins, as `contentAttributes` does, takes an override from here only
   * under `Prec.high`.
   */
  extensions?: Extension;
  /**
   * data-slot of the host element. Tests reach a specific editor kind
   * through it; the default names the generic shell.
   */
  slot?: string;
  /**
   * What the editor is for. `field` is an input among others on a form or
   * under a message, framed as one; `document` is the file or text the
   * surrounding pane exists to edit, filling it with no frame of its own.
   * Default `field`.
   */
  purpose?: CodeEditorPurpose;
  /** Height is the caller's business: pass the min-height/max-height here. */
  className?: string;
  /** The underlying EditorView, once mounted — for callers that drive the
   * cursor or the document programmatically. */
  onView?: (view: EditorView | null) => void;
  /**
   * Numbers the lines, as `CodeBlock`'s `lineNumbers` does, drawn as it draws
   * them: the same gutter, the same space around the lines, so a file shown
   * one way and then the other stays where it was.
   */
  lineNumbers?: boolean;
  ref?: React.Ref<CodeEditorHandle>;
};

// The content's box, which the themes below give `.cm-content` and the
// stand-in takes before there is a view: the two stand as tall only while
// they read the same values.
const CONTENT_PADDING = "0.5rem 0.625rem";
const CONTENT_LEADING = "var(--orz-cm-leading, 1.5)";
// With line numbers: the content's padding above and below, a line's on
// either side, and the gutter's room before a number and after it.
const NUMBERED_BLOCK = "16px";
const NUMBERED_LINE_PAD = "1ch";
const GUTTER_BEFORE = "2ch";
const GUTTER_AFTER = "1ch";
const GUTTER_RULE = "2px";

/** Mirrors `@orz/ui`'s `Textarea` look, with every colour coming from a variable. */
const editorTheme = EditorView.theme({
  "&": {
    color: "var(--foreground)",
    backgroundColor: "transparent",
    fontFamily: "var(--font-ui)",
    // style-mod cannot express a media query against the generated theme
    // class, so the breakpoint lives in the wrapper's Tailwind classes and
    // the editor simply inherits it.
    fontSize: "inherit",
    // Lets the wrapper's max-height clamp the editor so .cm-scroller,
    // not the page, does the scrolling.
    flex: "1 1 auto",
    minHeight: "0",
    borderRadius: "inherit",
  },
  "&.cm-focused": { outline: "none" },
  /**
   * alignSelf and minHeight here, with flexGrow on .cm-scroller below, are what
   * makes the blank area under a short document part of the editor rather than
   * a dead shell. The base theme already means to do that, with
   * `.cm-scroller { height: 100% }` and `.cm-content { min-height: 100% }` —
   * but callers give this component a min-height, never a height, so the
   * containing block is never definite, both percentages silently resolve to
   * `auto`, and the contenteditable stays as short as its text. None of the
   * three below depends on percentage resolution: the scroller takes the
   * leftover height through flex, align-self overrides the base theme's
   * `align-items: flex-start !important` so the content stretches down the
   * cross axis, and min-content floors that stretch — a stretched box is
   * clamped to the flex line, which costs a document taller than the caller's
   * max-height its bottom padding, with no way to scroll to it.
   */
  ".cm-content": {
    padding: CONTENT_PADDING,
    // A code language's type sets its own (styles.css), which the gutter
    // reads too.
    lineHeight: CONTENT_LEADING,
    caretColor: "var(--foreground)",
    alignSelf: "stretch",
    minHeight: "min-content",
  },
  // CodeMirror's own base theme puts monospace here; this shell is for prose
  // first, so it inherits the host's font instead.
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: "inherit",
    fontSize: "inherit",
    lineHeight: "inherit",
    // Not `flex: 1`, which would zero the basis; the other two components of
    // the shorthand are already at their defaults.
    flexGrow: "1",
    // The wrapper cannot clip to its rounded corners — that would clip an
    // absolute completion popup too — so the scroller clips itself.
    borderRadius: "inherit",
  },
  ".cm-line": { padding: "0" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
  // The page's selection fill, on selectors as specific as CodeMirror's base
  // theme's, which otherwise keeps its own lavender. The text colour reaches
  // the lines through the native selection, which drawSelection keeps under
  // its own layer.
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
    { backgroundColor: "var(--selection)" },
  // The selected text while the editor has no focus, when the native
  // selection that colours it otherwise is gone.
  ".cm-selection-text": { color: "var(--selection-foreground)" },
  ".cm-placeholder": { color: "var(--muted-foreground)" },
  ".cm-gutters": { display: "none" },
});

/**
 * CodeBlock's file, with its line numbers: no fill behind them, 2ch before a
 * number as wide as its digits, 1ch and a 2px rule after; 16px above the
 * first line and below the last, 1ch either side of a line.
 */
const lineNumbersTheme = EditorView.theme({
  ".cm-gutters": {
    display: "flex",
    backgroundColor: "transparent",
    color: "var(--muted-foreground)",
    // The content's, so each number sits on its line's baseline.
    lineHeight: CONTENT_LEADING,
  },
  // As specific as CodeMirror's own rule, which draws a 1px edge here.
  ".cm-gutters.cm-gutters-before": {
    border: "none",
    borderRight: `${GUTTER_RULE} solid transparent`,
  },
  ".cm-lineNumbers .cm-gutterElement": {
    padding: `0 ${GUTTER_AFTER} 0 ${GUTTER_BEFORE}`,
  },
  ".cm-content": {
    padding: `${NUMBERED_BLOCK} 0`,
    "--orz-cm-line-pad": NUMBERED_LINE_PAD,
  },
  ".cm-line": { paddingInline: "var(--orz-cm-line-pad)" },
});

const numbered = (on: boolean): Extension =>
  on ? [lineNumbersExt(), lineNumbersTheme] : [];

// Where CodeMirror breaks a document into lines.
const LINE_BREAK = /\r\n?|\n/;

/**
 * What the caller's extensions give the view's root and content, read off a
 * state of their own, as there is no view yet: the root's classes, which a
 * code language sets its type by (styles.css), and the tab size.
 */
function rootOf(extensions: Extension): { className: string; tabSize: number } {
  const state = EditorState.create({ extensions });
  const classes = state
    .facet(EditorView.editorAttributes)
    .flatMap((attrs) =>
      typeof attrs === "function" || attrs.class === undefined
        ? []
        : [attrs.class],
    );
  return { className: classes.join(" "), tabSize: state.tabSize };
}

/**
 * The content's box, wrapping as `EditorView.lineWrapping` wraps its lines.
 * With line numbers, the gutter is room before the lines, its numbers as
 * wide as the last line's.
 */
function standInStyle(
  doc: string,
  lineNumbers: boolean,
  tabSize: number,
): CSSProperties {
  let padding = CONTENT_PADDING;
  if (lineNumbers) {
    const digits = String(doc.split(LINE_BREAK).length).length;
    const gutter = `${GUTTER_BEFORE} + ${digits}ch + ${GUTTER_AFTER} + ${GUTTER_RULE}`;
    padding = `${NUMBERED_BLOCK} ${NUMBERED_LINE_PAD} ${NUMBERED_BLOCK} calc(${gutter} + ${NUMBERED_LINE_PAD})`;
  }
  return {
    padding,
    lineHeight: CONTENT_LEADING,
    whiteSpace: "break-spaces",
    wordBreak: "break-word",
    overflowWrap: "anywhere",
    tabSize,
  };
}

const selectionText = Decoration.mark({ class: "cm-selection-text" });

function unfocusedSelection(view: EditorView): DecorationSet {
  if (view.hasFocus) return Decoration.none;
  const builder = new RangeSetBuilder<Decoration>();
  for (const range of view.state.selection.ranges) {
    if (!range.empty) builder.add(range.from, range.to, selectionText);
  }
  return builder.finish();
}

/**
 * The selected text keeps the selection's text colour once the editor loses
 * the focus: the browser's own selection, which colours it while focused,
 * goes with the focus, and the text would sit in its syntax colours on the
 * selection fill CodeMirror still draws. Highest, so the mark is the
 * innermost element and its colour wins over any token's.
 */
const blurredSelection = Prec.highest(
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = unfocusedSelection(view);
      }

      update(update: ViewUpdate) {
        if (update.focusChanged || update.selectionSet || update.docChanged) {
          this.decorations = unfocusedSelection(update.view);
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  ),
);

/**
 * The common CodeMirror shell for every editor built on it: mounting, the
 * placeholder/readOnly/extensions compartments, the theme, dirty tracking,
 * and the base key bindings. Callers bring their own language and, ahead of
 * the base keymap, their own semantics — submit keys, line editing, snippets.
 *
 * The view mounts in an effect; served from a server and on its first render
 * alike, the editor already stands as tall as the view will, so what a page
 * places below it stays put when the view comes.
 */
export function CodeEditor({
  initialValue = "",
  placeholder = "",
  ariaLabel,
  autoFocus = false,
  readOnly = false,
  ownerManagedDirty = false,
  keymap: callerKeymap,
  language,
  highlightStyle,
  onChange,
  extensions,
  slot,
  onView,
  purpose = "field",
  className,
  lineNumbers = false,
  ref,
}: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Compared against, never written: a ref outlives the mount effect below,
  // so the box stays "edited from what it was opened with" even after
  // Suspense rebuilds the document — which is also why the baseline cannot
  // come from the EditorView, whose doc may already be the rebuilt one.
  const baseline = useRef(initialValue);
  const latestInitialValue = useRef(initialValue);
  latestInitialValue.current = initialValue;
  // Keymap and DOM handlers are built once but must always call today's
  // props, not the ones captured at mount.
  const handlers = useRef({ onChange, ownerManagedDirty });
  handlers.current = { onChange, ownerManagedDirty };
  // One compartment per mutable extension, so a prop change reconfigures
  // that slice instead of rebuilding the view (and losing undo history).
  const placeholderSlot = useRef(new Compartment()).current;
  const readOnlySlot = useRef(new Compartment()).current;
  const extensionsSlot = useRef(new Compartment()).current;
  // CodeMirror's base theme picks its light or dark colours (snippet fields,
  // the search panel) by this facet, and nothing else tells it the page is
  // dark. Outside a ThemeProvider the scheme reads light.
  const shown = useTheme();
  const dark = shown.colorScheme === "dark";
  const darkSlot = useRef(new Compartment()).current;
  // The side on screen's syntax theme, for a language to colour its tokens
  // as the Code view does. A name, or an object from the theme data: either
  // keeps its identity while the theme does.
  const syntax = syntaxSlots(shown)[shown.colorScheme];
  const syntaxSlot = useRef(new Compartment()).current;
  const lineNumbersSlot = useRef(new Compartment()).current;
  // Read once, as the extensions the view mounts with are.
  const [root] = useState(() => rootOf([language ?? [], extensions ?? []]));
  const standIn = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  // Read through the ref rather than the closure: the EditorView is a
  // different instance after a rebuild, and only the baseline has to survive
  // that. Whitespace-only differences are not worth a confirmation.
  useDirtySource(
    () =>
      !handlers.current.ownerManagedDirty &&
      !readOnly &&
      (view.current?.state.doc.toString() ?? baseline.current).trim() !==
        baseline.current.trim(),
  );

  const userChangedRef = useRef(false);
  // Every method reads only refs, so an empty list costs nothing and keeps
  // the handle's identity stable across renders, which callers rely on.
  useImperativeHandle(
    ref,
    () => ({
      getValue: () => view.current?.state.doc.toString() ?? "",
      // CAUTION (mirrors CodeEditorHandle.setValue): unannotated, so it counts
      // as a user change.
      setValue: (value: string) => {
        const current = view.current;
        if (!current) return;
        current.dispatch({
          changes: { from: 0, to: current.state.doc.length, insert: value },
        });
      },
      append: (text: string) => {
        const current = view.current;
        if (!current) return;
        const at = current.state.doc.length;
        current.dispatch({
          changes: { from: at, insert: text },
          selection: { anchor: at + text.length },
          scrollIntoView: true,
        });
      },
      focus: () => view.current?.focus(),
      // Provenance as in the handle type: user-event transactions mark the
      // document as reader-touched; tagged programmatic writes never do.
      userChanged: () => userChangedRef.current,
      dismissCompletion: () => {
        const current = view.current;
        // "pending" is a query in flight with nothing on screen yet, which is
        // not something the reader can have meant to dismiss.
        if (current === null || completionStatus(current.state) !== "active") {
          return false;
        }
        closeCompletion(current);
        return true;
      },
    }),
    [],
  );

  // Mount once. initialValue/ariaLabel changes do not rebuild the view —
  // remount with a new `key` if a caller ever needs that.
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount-only by design; every mutable prop is reconfigured through the compartments below.
  useEffect(() => {
    const parent = host.current;
    if (parent === null) return;
    const instance = new EditorView({
      parent,
      state: EditorState.create({
        doc: latestInitialValue.current,
        extensions: [
          history(),
          drawSelection(),
          compositionSafeMeasure,
          // Without this CM silently collapses every extra range, which is
          // what makes Mod-D look like a no-op.
          EditorState.allowMultipleSelections.of(true),
          EditorView.lineWrapping,
          keymap.of([
            ...(callerKeymap ?? []),
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          ...(language ? [language] : []),
          ...(highlightStyle ? [syntaxHighlighting(highlightStyle)] : []),
          // Ahead of editorTheme, whose gutter and padding its theme redraws.
          lineNumbersSlot.of(numbered(lineNumbers)),
          editorTheme,
          blurredSelection,
          parkedTooltip,
          tooltipSpace,
          EditorView.contentAttributes.of({
            // CodeMirror's contenteditable opts out of the niceties a
            // <textarea> gets for free. A code language such as
            // `jsonSupport` turns them back off: `language` sits before
            // this, and an attribute's earliest source wins.
            spellcheck: "true",
            autocapitalize: "sentences",
            autocorrect: "on",
            ...(ariaLabel === undefined ? {} : { "aria-label": ariaLabel }),
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              // Default to "the reader did this": every UI path to a doc
              // change (typing, paste, drop, delete, and the whole move.*
              // family — defaultKeymap's line moves and transposes annotate
              // their transactions) arrives as a user event, and a whitelist
              // loses a family every time CM adds one. The exception is a
              // write the caller marked with PROGRAMMATIC_USER_EVENT.
              // Mount-time \r\n normalization rides in EditorState.create —
              // no transaction, never judged.
              const ours = update.transactions.every((t) =>
                t.isUserEvent(PROGRAMMATIC_USER_EVENT),
              );
              if (!ours) userChangedRef.current = true;
              handlers.current.onChange?.(update.state.doc.toString());
            }
          }),
          placeholderSlot.of(placeholderExt(placeholder)),
          readOnlySlot.of(EditorState.readOnly.of(readOnly)),
          darkSlot.of(EditorView.darkTheme.of(dark)),
          syntaxSlot.of(syntaxTheme.of(syntax)),
          extensionsSlot.of(extensions ?? []),
        ],
      }),
    });
    view.current = instance;
    // Hidden in the task the view went in, so no frame draws both; the
    // render this asks for takes it out.
    standIn.current?.setAttribute("hidden", "");
    setMounted(true);
    onView?.(instance);
    if (autoFocus) instance.focus();
    return () => {
      instance.destroy();
      view.current = null;
      onView?.(null);
    };
  }, []);

  useEffect(() => {
    view.current?.dispatch({
      effects: placeholderSlot.reconfigure(placeholderExt(placeholder)),
    });
  }, [placeholder, placeholderSlot]);

  useEffect(() => {
    view.current?.dispatch({
      effects: readOnlySlot.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly, readOnlySlot]);

  useEffect(() => {
    view.current?.dispatch({
      effects: darkSlot.reconfigure(EditorView.darkTheme.of(dark)),
    });
  }, [dark, darkSlot]);

  useEffect(() => {
    view.current?.dispatch({
      effects: syntaxSlot.reconfigure(syntaxTheme.of(syntax)),
    });
  }, [syntax, syntaxSlot]);

  useEffect(() => {
    view.current?.dispatch({
      effects: lineNumbersSlot.reconfigure(numbered(lineNumbers)),
    });
  }, [lineNumbers, lineNumbersSlot]);

  useEffect(() => {
    view.current?.dispatch({
      effects: extensionsSlot.reconfigure(extensions ?? []),
    });
  }, [extensions, extensionsSlot]);

  return (
    <div
      ref={host}
      data-slot={slot ?? "code-editor"}
      data-read-only={readOnly ? "true" : undefined}
      data-purpose={purpose}
      className={cn(
        // text-base below md and under a finger is not cosmetic: iOS
        // auto-zooms a focused field under 16px, a tablet's at md and up
        // too, and a read-only editor still takes the focus and the
        // keyboard. Same rule `@orz/ui`'s Textarea follows. Under raymond
        // both purposes are sunken wells on the window colour, as an edit
        // control and Notepad's page are; a field draws its focus rectangle
        // inside the bevel, and a document, like Notepad, shows the caret
        // alone.
        "flex w-full flex-col bg-transparent text-base transition-colors md:text-ui touch:text-base raymond:bg-(--window) raymond:bg-clip-padding raymond:shadow-sunken",
        purpose === "field" &&
          "rounded-frame border border-input bg-field shadow-sunken focus-within:focus-ring raymond:border-transparent raymond:[--focus-offset:-4px]",
        // A document set in a document pane leaves the well to the pane.
        // One that draws its own keeps its scroller 2px inside it, as
        // CodeBlock's does: the well frames the scroller, and text against
        // the bevel reads as cut off. A margin on CodeMirror's root rather
        // than padding here, which would take the place of a caller's.
        purpose === "document" &&
          "raymond:in-data-[purpose=document]:shadow-none raymond:not-in-data-[purpose=document]:*:m-0.5",
        // Under raymond a read-only editor keeps its bevel, on the face.
        readOnly && "opacity-50 raymond:bg-(--3d-face) raymond:opacity-100",
        className,
      )}
    >
      {/* The view mounts in an effect, after the page around it is laid out
          and, served from a server, drawn. Until then this holds the host as
          tall as the view will be: the document, or the placeholder that an
          empty one shows, set in the content's box, unseen. */}
      {mounted ? null : (
        <div
          ref={standIn}
          aria-hidden
          data-slot="code-editor-stand-in"
          className={cn(
            "invisible min-h-0 flex-auto overflow-hidden font-ui",
            root.className,
          )}
          style={standInStyle(initialValue, lineNumbers, root.tabSize)}
        >
          {initialValue === ""
            ? placeholder
            : initialValue.split(LINE_BREAK).join("\n")}
          {/* Ends the last line, so one the document leaves empty still
              stands a line tall, as the view's own does. */}
          <br />
        </div>
      )}
    </div>
  );
}
