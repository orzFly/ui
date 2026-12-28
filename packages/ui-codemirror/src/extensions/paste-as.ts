import { isolateHistory } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import {
  type EditorState,
  type Extension,
  Facet,
  Prec,
  StateEffect,
  StateField,
  type Text,
} from "@codemirror/state";
import {
  EditorView,
  keymap,
  showTooltip,
  type Tooltip,
  type TooltipView,
  ViewPlugin,
} from "@codemirror/view";
import { toast } from "sonner";

import type { PasteSource } from "../lib/html-to-markdown.ts";
import {
  pasteConverter,
  prefetchPasteConverter,
} from "../lib/paste-converter.ts";
import { modKeyLabels } from "../lib/platform.ts";
import { inCodeContext } from "./code-context.ts";
import {
  caretToolbar,
  createToolbarDom,
  toolbarButton,
  toolbarTheme,
  visibleButtons,
  wireToolbar,
} from "./editor-toolbar.ts";
import { commandLineTest, escapeMarkdown } from "./escape-markdown.ts";
import { blockquote } from "./quote-toggle.ts";

export { prefetchPasteConverter };

type Form = "plain" | "escaped" | "markdown";

/** One paste, in every form the toolbar can turn it into. */
type Pasted = {
  plain: string;
  /** The plain text escaped, where that changes it and Markdown is read. */
  escaped: string | null;
  markdown: string | null;
  inline: boolean;
  form: Form;
  quote: boolean;
};

/** The last paste, while its toolbar can still rewrite it. */
type Live = Pasted & {
  /** The whole insertion, block spacing included. */
  from: number;
  to: number;
  /** Where the pasted text itself ends: the caret, and the toolbar's anchor. */
  end: number;
};

type Intent = { plain: boolean; quote: boolean; at: number };

/**
 * A key that announces the paste after it (Mod-Shift-V) only counts for the
 * paste event that follows straight away; one the browser never fired must
 * not leak into a later, ordinary paste.
 */
const INTENT_TTL_MS = 1000;

const setLive = StateEffect.define<Live | null>();

const liveField = StateField.define<Live | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setLive)) return effect.value;
    }
    if (value === null) return null;
    // Typing, undo, a remote rewrite: the range no longer holds what the
    // toolbar would replace.
    if (tr.docChanged) return null;
    if (tr.selection) {
      const { from, to } = tr.selection.main;
      if (from < value.from || to > value.to) return null;
    }
    return value;
  },
  provide: (field) =>
    showTooltip.from(field, (live) =>
      live === null ? null : toolbarTooltip(live),
    ),
});

/** Whether the paste toolbar is up, for another toolbar to stand aside. */
export function pasteOptionsShown(state: EditorState): boolean {
  return (state.field(liveField, false) ?? null) !== null;
}

/** What another extension offers to do with a paste, as a button at the end of the paste toolbar. */
export type PasteOffer = { label: string; run: (view: EditorView) => void };

/**
 * Asked while the paste toolbar is up, for an extension with an offer of its
 * own about the same paste: two toolbars at one caret would cover each other.
 */
export const pasteOffer =
  Facet.define<(state: EditorState) => PasteOffer | null>();

function offerIn(state: EditorState): PasteOffer | null {
  for (const read of state.facet(pasteOffer)) {
    const offer = read(state);
    if (offer !== null) return offer;
  }
  return null;
}

function hasOptions(pasted: Pasted): boolean {
  return (
    pasted.markdown !== null ||
    pasted.escaped !== null ||
    pasted.plain.includes("\n")
  );
}

/** The text a form inserts, and whether it is a block that needs air. */
function render(pasted: Pasted): { text: string; block: boolean } {
  const markdown = pasted.form === "markdown" ? pasted.markdown : null;
  const escaped = pasted.form === "escaped" ? pasted.escaped : null;
  const base = markdown ?? escaped ?? pasted.plain;
  if (pasted.quote) return { text: blockquote(base), block: true };
  return { text: base, block: markdown !== null && !pasted.inline };
}

/**
 * Blank lines around a block, so it neither runs on from the paragraph before
 * it nor swallows the one after: a line straight after a quote or a list
 * item is a lazy continuation of it.
 */
function spacing(doc: Text, from: number, to: number) {
  const startLine = doc.lineAt(from);
  const before = doc.sliceString(startLine.from, from);
  let prefix = "";
  if (before.trim() !== "") prefix = "\n\n";
  else if (
    from === startLine.from &&
    startLine.number > 1 &&
    doc.line(startLine.number - 1).text.trim() !== ""
  ) {
    prefix = "\n";
  }
  const endLine = doc.lineAt(to);
  const after = doc.sliceString(to, endLine.to);
  let suffix = "";
  if (after.trim() !== "") suffix = "\n\n";
  else if (
    endLine.number < doc.lines &&
    doc.line(endLine.number + 1).text.trim() !== ""
  ) {
    suffix = "\n";
  }
  return { prefix, suffix };
}

/** Replace [from, to) with `pasted` in its current form, toolbar and all. */
function write(state: EditorState, from: number, to: number, pasted: Pasted) {
  const { text, block } = render(pasted);
  const { prefix, suffix } = block
    ? spacing(state.doc, from, to)
    : { prefix: "", suffix: "" };
  const insert = prefix + text + suffix;
  const length = state.toText(insert).length;
  const end = from + length - suffix.length;
  const live: Live | null = hasOptions(pasted)
    ? { ...pasted, from, to: from + length, end }
    : null;
  return state.update({
    changes: { from, to, insert },
    selection: { anchor: end },
    scrollIntoView: true,
    userEvent: "input.paste",
    // Each form the reader tries is its own undo step, and so is the paste
    // that came before them.
    annotations: isolateHistory.of("full"),
    effects: setLive.of(live),
  });
}

class PasteState {
  intent: Intent | null = null;
  /** The clipboard read a Mod-Alt-V started, until something settles it. */
  reading: object | null = null;

  takeIntent(): Intent | null {
    const intent = this.intent;
    this.intent = null;
    if (intent === null || Date.now() - intent.at > INTENT_TTL_MS) return null;
    return intent;
  }
}

const pasteState = ViewPlugin.define(() => new PasteState());

function textOf(html: string): string {
  return (
    new DOMParser().parseFromString(html, "text/html").body.textContent ?? ""
  );
}

/**
 * Text through the editor's `clipboardInputFilter`s, as CodeMirror's own
 * paste, which this one stands in for, would put it.
 */
function inputFiltered(state: EditorState, text: string): string {
  return state
    .facet(EditorView.clipboardInputFilter)
    .reduce((acc, filter) => filter(acc, state), text);
}

/**
 * `plain` escaped, or null where escaping would change nothing or where the
 * paste lands in code, which shows a backslash as one.
 */
function escapedForm(state: EditorState, plain: string): string | null {
  const { from } = state.selection.main;
  if (inCodeContext(syntaxTree(state), from)) return null;
  const escaped = escapeMarkdown(plain, {
    command: state.facet(commandLineTest),
  });
  return escaped === plain ? null : escaped;
}

function insertPaste(
  view: EditorView,
  source: PasteSource,
  intent: Intent | null,
): boolean {
  const converter = pasteConverter();
  const conversion =
    converter === null || source.html === ""
      ? null
      : converter.htmlToMarkdown(source);
  const original =
    source.plain === "" && source.html !== ""
      ? textOf(source.html)
      : source.plain;
  const converted = conversion?.markdown ?? null;
  if (original === "" && converted === null) return false;
  const { state } = view;
  const plain = inputFiltered(state, original);
  const markdown = converted === null ? null : inputFiltered(state, converted);
  const pasted: Pasted = {
    plain,
    escaped: escapedForm(state, plain),
    markdown,
    inline: conversion?.inline ?? !plain.trim().includes("\n"),
    form:
      intent?.plain || markdown === null || conversion?.codeLike
        ? "plain"
        : "markdown",
    quote: intent?.quote ?? false,
  };
  if (state.selection.ranges.length > 1) {
    // Several cursors get the same text each, without spacing or toolbar —
    // there is no single range for either to be about.
    view.dispatch(
      state.update(state.replaceSelection(render(pasted).text), {
        scrollIntoView: true,
        userEvent: "input.paste",
      }),
    );
    return true;
  }
  const { from, to } = state.selection.main;
  view.dispatch(write(state, from, to, pasted));
  return true;
}

/**
 * The editor's paste, for an editor's one paste handler to call once its
 * file-staging handler has had its turn (`MarkdownEditor` does). A paste
 * that handler took as files is already default-prevented, and is left
 * alone. Both live in one handler because the order of two separate handlers
 * is decided by extension precedence, not by position.
 */
export function handlePaste(view: EditorView, event: ClipboardEvent): boolean {
  const state = view.plugin(pasteState);
  const intent = state?.takeIntent() ?? null;
  if (event.defaultPrevented || view.state.readOnly) return false;
  const data = event.clipboardData;
  if (data === null) return false;
  const types = [...data.types];
  const source: PasteSource = {
    plain: data.getData("text/plain"),
    html: data.getData("text/html"),
    types,
    ...(types.includes("vscode-editor-data")
      ? { vscodeEditorData: data.getData("vscode-editor-data") }
      : {}),
  };
  if (source.plain === "" && source.html === "") return false;
  // A native paste that beat Mod-Alt-V's own clipboard read wins: macOS
  // also binds ⌥⇧⌘V to its Paste and Match Style menu item.
  if (state !== null) state.reading = null;
  if (!insertPaste(view, source, intent)) return false;
  event.preventDefault();
  return true;
}

async function readClipboard(): Promise<PasteSource> {
  const clipboard = navigator.clipboard;
  if (typeof clipboard?.read !== "function") {
    return { plain: await clipboard.readText(), html: "", types: [] };
  }
  const items = await clipboard.read();
  let plain = "";
  let html = "";
  const types: string[] = [];
  for (const item of items) {
    types.push(...item.types);
    if (plain === "" && item.types.includes("text/plain")) {
      plain = await (await item.getType("text/plain")).text();
    }
    if (html === "" && item.types.includes("text/html")) {
      html = await (await item.getType("text/html")).text();
    }
  }
  return { plain, html, types };
}

/**
 * Mod-Alt-V never raises a paste event (no browser maps it to one), so the
 * clipboard has to be read by hand — which the browser may refuse.
 */
function pasteAsQuote(plain: boolean) {
  return (view: EditorView): boolean => {
    const state = view.plugin(pasteState);
    if (state === null || view.state.readOnly) return false;
    const intent: Intent = { plain, quote: true, at: Date.now() };
    state.intent = intent;
    const token = {};
    state.reading = token;
    readClipboard().then(
      (source) => {
        if (state.reading !== token) return;
        state.reading = null;
        state.intent = null;
        insertPaste(view, source, intent);
      },
      () => {
        if (state.reading !== token) return;
        state.reading = null;
        state.intent = null;
        toast.error(
          `Can't read the clipboard here — paste with ${modKeyLabels().mod}+V, then pick Quote`,
        );
      },
    );
    return true;
  };
}

function rewrite(view: EditorView, change: Partial<Pasted>) {
  const live = view.state.field(liveField, false);
  if (live === null || live === undefined) return;
  view.dispatch(write(view.state, live.from, live.to, { ...live, ...change }));
}

function dismiss(view: EditorView) {
  // Focus moves arrive in the middle of DOM work CodeMirror may itself be
  // doing; dispatching from inside it would throw.
  queueMicrotask(() => {
    if (view.state.field(liveField, false)) {
      view.dispatch({ effects: setLive.of(null) });
    }
  });
}

function toolbarOf(view: EditorView): HTMLElement | null {
  return view.dom.querySelector<HTMLElement>(".cm-paste-options");
}

function returnToEditor(view: EditorView) {
  const live = view.state.field(liveField, false);
  view.focus();
  if (live) view.dispatch({ selection: { anchor: live.end } });
}

/** Mod-. — into the toolbar, onto the button that is currently on. */
function focusToolbar(view: EditorView): boolean {
  const toolbar = toolbarOf(view);
  if (toolbar === null) return false;
  const current =
    toolbar.querySelector<HTMLElement>('[data-form][aria-pressed="true"]') ??
    toolbar.querySelector<HTMLElement>("button");
  current?.focus();
  return true;
}

function toolbarTooltip(live: Live): Tooltip {
  return caretToolbar(live.end, createToolbar);
}

function createToolbar(view: EditorView): TooltipView {
  const dom = createToolbarDom("cm-paste-options", "Paste options");
  const button = toolbarButton;
  const plain = button("Plain text");
  plain.dataset.form = "plain";
  const escaped = button("Escaped");
  escaped.dataset.form = "escaped";
  const markdown = button("Markdown");
  markdown.dataset.form = "markdown";
  const forms = document.createElement("div");
  forms.className = "cm-paste-forms";
  forms.append(plain, escaped, markdown);
  const quote = button("Quote");
  quote.dataset.quote = "";
  const offered = button("");
  offered.dataset.offer = "";
  const offers = document.createElement("div");
  offers.className = "cm-paste-offer";
  offers.append(offered);
  dom.append(forms, quote);

  const sync = () => {
    const live = view.state.field(liveField, false);
    if (!live) return;
    escaped.hidden = live.escaped === null;
    markdown.hidden = live.markdown === null;
    // Plain text alone is no choice.
    forms.hidden = escaped.hidden && markdown.hidden;
    plain.hidden = forms.hidden;
    for (const form of [plain, escaped, markdown]) {
      form.setAttribute(
        "aria-pressed",
        String(live.form === form.dataset.form),
      );
    }
    quote.setAttribute("aria-pressed", String(live.quote));
    const offer = offerIn(view.state);
    if (offer === null) offers.remove();
    else {
      offered.textContent = offer.label;
      dom.append(offers);
    }
    // One tab stop for the whole toolbar, as a toolbar is meant to have.
    const visible = visibleButtons(dom);
    const active =
      visible.find((b) => b.dataset.form === live.form) ?? visible[0];
    for (const b of visible) b.tabIndex = b === active ? 0 : -1;
  };

  wireToolbar(view, dom, {
    onReturn: () => returnToEditor(view),
    onDismiss: () => dismiss(view),
  });
  dom.addEventListener("click", (event) => {
    const target = (event.target as HTMLElement).closest("button");
    if (target === null) return;
    const live = view.state.field(liveField, false);
    if (!live) return;
    if (target.dataset.form !== undefined) {
      rewrite(view, { form: target.dataset.form as Form });
    } else if (target.dataset.offer !== undefined) {
      offerIn(view.state)?.run(view);
    } else {
      rewrite(view, { quote: !live.quote });
    }
  });
  sync();
  return { dom, update: sync };
}

const formsTheme = EditorView.theme({
  ".cm-paste-forms": {
    display: "flex",
    paddingInlineEnd: "0.25rem",
    marginInlineEnd: "0.125rem",
    borderInlineEnd: "1px solid var(--orz-color-hairline)",
  },
  // The line before the offer stands in the gap, so a row of its own, on a
  // phone, starts with none: there it falls outside the toolbar.
  ".cm-paste-options": { overflowX: "clip" },
  ".cm-paste-options [data-quote]:not(:last-child)": {
    marginInlineEnd: "0.25rem",
  },
  ".cm-paste-offer": {
    display: "flex",
    marginInlineStart: "-0.25rem",
    paddingInlineStart: "calc(0.25rem - 1px)",
    borderInlineStart: "1px solid var(--orz-color-hairline)",
  },
  ".cm-paste-forms[hidden]": { display: "none" },
});

/**
 * Paste as Markdown, as plain text, as escaped text or as a quote, and the
 * toolbar that switches between them after the fact. Escaped is the plain
 * text through `escapeMarkdown`, with the lines `commandLineTest` reads as
 * commands kept from running. The paste itself goes through
 * `handlePaste`, which the editor's paste handler calls; the hast/mdast
 * converter loads with `prefetchPasteConverter`, and a paste that beats it
 * goes in as plain text. `MarkdownEditor` wires all three.
 */
export function pasteAs(): Extension {
  return [
    liveField,
    pasteState,
    toolbarTheme,
    formsTheme,
    Prec.highest(
      keymap.of([
        {
          // Only while the toolbar is up; otherwise Escape is still the
          // editor's cancel.
          key: "Escape",
          run: (view) => {
            if (!view.state.field(liveField, false)) return false;
            view.dispatch({ effects: setLive.of(null) });
            return true;
          },
        },
      ]),
    ),
    keymap.of([
      {
        key: "Mod-Shift-v",
        // Noted, not handled: the browser's own paste event follows and
        // carries the clipboard.
        run: (view) => {
          const state = view.plugin(pasteState);
          if (state !== null) {
            state.intent = { plain: true, quote: false, at: Date.now() };
          }
          return false;
        },
      },
      { key: "Mod-Alt-v", run: pasteAsQuote(false) },
      { key: "Mod-Alt-Shift-v", run: pasteAsQuote(true) },
      {
        key: "Mod-.",
        run: (view) =>
          view.state.field(liveField, false) ? focusToolbar(view) : false,
      },
    ]),
    EditorView.domEventHandlers({
      blur: (event, view) => {
        const next = event.relatedTarget as Node | null;
        const toolbar = toolbarOf(view);
        if (next !== null && toolbar?.contains(next)) return false;
        dismiss(view);
        return false;
      },
    }),
  ];
}
