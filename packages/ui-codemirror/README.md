# @orz/ui-codemirror

CodeMirror 6 editors themed by `@orz/ui`: a prose-first `CodeEditor` shell, a GFM `MarkdownEditor`,
the completion extensions they are assembled from, and the slash-command panel and highlight over
`@orz/query`'s command grammar.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-codemirror @orz/query @orz/themes @orz/ui @codemirror/autocomplete \
  @codemirror/commands @codemirror/language @codemirror/search @codemirror/state @codemirror/view \
  @lezer/highlight lucide-react radix-ui react react-dom sonner
```
<!-- /generated -->

These are peer dependencies, so the app and the editors share one copy of each:

- `@orz/ui`: every editor registers itself with `useDirtySource` from `@orz/ui/lib/unsaved-guard`,
  a module-level registry. A second copy of `@orz/ui` would hold a second registry, and the app's
  navigation guard would never see an edited editor.
- CodeMirror and `@lezer/highlight`: you pass your own extensions into these editors, and
  CodeMirror checks extensions, facets and state fields by identity. A second `@codemirror/state`
  raises "Unrecognized extension value", a second `@codemirror/language` gives your `syntaxTree()`
  a different language facet, and a second `@lezer/highlight` gives your `tags` a different
  identity, so your `HighlightStyle` would silently colour nothing.

The markdown and JSON parsers (`@lezer/markdown`, `@lezer/json`) are ordinary dependencies. The
package does not use `@codemirror/lang-markdown`, which pulls in the HTML, JS and CSS parsers for
about 170 KB gzip. Neither is the HTML-to-Markdown converter a paste uses (`hast-util-from-dom`,
`hast-util-to-mdast`, `mdast-util-to-markdown`, `mdast-util-gfm`): it is a dynamic import, so a
bundler splits it into a chunk of its own, fetched once an editor is idle. `sonner` carries the
one message a paste can raise, through `@orz/ui`'s `Toaster`.

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

Each component and extension brings its own look with it, so there is no stylesheet of this
package's to import. A page
that loads its stylesheets itself imports `styles.css`. The looks are `code-editor`, the shell round every
editor and the type of code in one; `markdown-editor`, the textarea `plain` mounts;
`editor-shortcuts-help`; `staged-token`, a staged file's chip; and `editor-toolbar`, what a finger
needs of the toolbars at the caret. `orz({ unstyled: ["staged-token"] })` from `@orz/ui/vite` turns
one off. The parts they draw are in `contract.json`, and `@orz/ui-codemirror/names` gives their
classes to a selector written in JS.

What CodeMirror draws inside the editor is styled with `EditorView.theme` against `@orz/ui`'s CSS
variables, in no cascade layer: it stays as it is with a look turned off, and no rule in a layer
wins over it. Three custom properties reach through it: `--orz-cm-font`, `--orz-cm-size` and
`--orz-cm-leading` are the face, the size and the line height of the text, which the `code-editor`
look sets on `.cm-code`, the class `jsonSupport` marks an editor of code with. Every editor starts
the three afresh, so that one inside another's text keeps its own type: set them on the editor, by
its `className`, or on `.cm-code` in it, not on something round it.

Two things come from `CodeEditor`'s shell, so an `EditorView` of your own goes without them.
`jsonSupport` colours the text there and leaves its face and size to the view. The completion list
keeps a mouse's rows on touch, as one sent out of the editor with CodeMirror's
`tooltips({ parent })` does, unless you set `--orz-completion-row` round it.

## Usage

### A markdown editor

```tsx
import {
  MarkdownEditor,
  type MarkdownEditorHandle,
} from "@orz/ui-codemirror/components/markdown-editor";

const editor = useRef<MarkdownEditorHandle>(null);

<MarkdownEditor
  ref={editor}
  ariaLabel="Comment"
  placeholder="Write a comment…"
  onSubmit={(value) => send(value)}
  onCancel={() => close()}
  className="min-h-24 max-h-96"
/>;
```

The document lives in the EditorView, not in React state: read it through the handle or from
`onSubmit`, and keep `onChange` for cheap derived flags. Mod-Enter submits, Escape cancels, and
Alt-Enter inserts a blank line.

`plain` mounts `PlainMarkdownEditor` instead, a native `Textarea` with the same handle, keys,
dirty tracking and paste and drop callbacks, and none of the CodeMirror extensions below. It is
read once, at mount, so a reader's choice of editor can be offered as a setting without an open
draft switching under them.

In a bar that rides an iPhone's keyboard, marked `data-vv-follow` for `useVisualViewportInsets` of
`@orz/ui`, an editor takes the focus without Safari scrolling the page behind it, by a finger, `autoFocus`
or `focus()` alike. While the keyboard is up it is no taller than the bar has room for, and scrolls its own
text to keep the caret's line in sight.

In the page itself it scrolls the page as the keyboard comes, so that the whole of it, or the caret's line
where it is taller, stands clear of the keyboard and of the bars `useScrollInsets` was told of. That is for
`autoFocus` and `focus()`; to a finger's tap Safari scrolls by itself.

### Paste and quote

`MarkdownEditor` turns a formatted paste into Markdown, GitHub style: links, emphasis, lists,
tables and code survive, and a paste that is one line keeps only its inline formatting, so a copied
heading dropped into a sentence stays in it. Code copied out of an editor (VS Code's clipboard
type, or HTML that is all preformatted) goes in as plain text, with a fenced block on offer. After
a multi-line or formatted paste a toolbar above its last line switches the pasted range between
Plain text, Escaped and Markdown and toggles Quote, one undo step per switch. Escaped is the plain
text with a backslash before each character Markdown would read as syntax, so it is drawn as it was
written, and it brings the toolbar to a single line too where it changes it. Where the editor has
slash commands (`commandDecoration`), a line that would run as one is escaped as well.

| Key | Does |
|---|---|
| Mod-V | Paste; formatting becomes Markdown |
| Mod-Shift-V | Paste as plain text |
| Mod-Alt-V | Paste as a quote |
| Mod-Alt-Shift-V | Paste plain text as a quote |
| Mod-. | Into the paste toolbar, right after a paste |
| Mod-Shift-. | Quote or unquote the selected lines, under every cursor |

No browser raises a paste event for Mod-Alt-V, so those keys read the clipboard themselves, and
say so in a toast when the browser refuses. A paste that beats the converter's chunk goes in as
plain text. `onPaste` sees every paste first; one it takes as files (`preventDefault`) is left
alone.

`EditorShortcutsHelp` is a keyboard button listing these keys, for a toolbar beside the editor,
with Apple's ⌘ ⌥ ⇧ on Apple platforms. Mod-Enter and Escape are the editor's only where the app
passes `onSubmit` and `onCancel`, and do what the app makes them do, so the list takes their words
from the app: `submit` lists Mod-Enter, and Alt-Enter for the blank line, and `cancel` lists
Escape. `shortcuts` adds the keys the app binds itself through `extensions`, each written as a
CodeMirror keymap writes it.

```tsx
<EditorShortcutsHelp
  submit="Send"
  cancel="Discard the draft"
  shortcuts={[{ key: "Mod-k", text: "Insert a link" }]}
/>
```

In a `Toolbar` it is one of the bar's commands, at the bar's size and in its arrow-key order, and
stays on the bar. Its list portals into the button's own subtree, so a box that folds when focus
leaves it stays open while the list is.

Two images with `→` or `->` between them, alone in a paragraph, are an image pair, which a
renderer that knows the convention shows as one comparison; the editor colours the arrow green.
After a paste or a drop that lands one image beside another lone image, a toolbar above the caret
offers to join them with an arrow (Mod-. reaches it). A paste that brings the paste toolbar, as a
line of image Markdown does, has the offer as that toolbar's last button.
`imagePairOffers` narrows which of the images just put in count, every one by default: `"staged"`
for only the files `staging` took, or a function that is handed each image's position and address.
The arrow marks every pair whichever count.
Markdown writes any embedded file as an image, so an app that draws other files than images that
way passes `isImage(url)`, and a pair with one of those in it gets no arrow and no offer:
`pairableImage` from `@orz/ui-markdown`, given the app's resolver, is the reader's own test. Left
out, every address is an image; a staged file goes by its own type.
`imagePairs({ offers, isImage })` from `extensions/image-pairs` is all of that, for an editor of your own;
its `"staged"` counts the keys `stagedTokenAtoms` knows, and its toolbar wears
`extensions/editor-toolbar`, as the paste toolbar does.

For an editor of your own, `pasteAs()` from `extensions/paste-as` is the toolbar and keys;
call its `handlePaste(view, event)` from your paste handler, and `prefetchPasteConverter()` once
the editor is up. `toggleQuote` and `blockquote` are in `extensions/quote-toggle`, and
`escapeMarkdown`, for text an app puts into Markdown itself, is in `extensions/escape-markdown`.

### Staged files

```tsx
import { MarkdownEditor } from "@orz/ui-codemirror/components/markdown-editor";
import { stagedFileDrag, useStagedFiles } from "@orz/ui-codemirror/hooks/use-staged-files";

const staging = useStagedFiles({
  upload: (file) => uploadFile(file), // resolves to { url, filename? }
  withdraw: (uploaded) => deleteDraft(uploaded), // optional
});

<MarkdownEditor
  staging={staging.editor}
  onSubmit={async (text) => {
    send(await staging.resolve(text));
    staging.clear();
  }}
/>;
// staging.staged lists the files the text places; staging.stage(files) takes a file picker's.
```

A pasted, dropped or picked file goes into the text as `![name](staged:<key>)` (`[name](…)` for
a file that is not an image) where the reader put it, never inside code, a link, HTML, a table's
delimiter row or a line's quote, list or heading marks. The editor draws the placeholder as a chip:
an image's thumbnail or another file's icon, then its link text. The caret steps over the chip and
the space on each side of it, and Backspace takes them whole. Pressing a chip puts the caret after
it and opens a toolbar above it: **Edit text** opens the placeholder as Markdown with its link text
selected until the caret leaves it, and **Remove** takes it out as Backspace would. The text is the
record: deleting a placeholder unstages its file and undo brings it back, and `remove(key)` takes
every placeholder of a file out. Nothing is uploaded until `resolve`, which calls your `upload` for
each file the text places, once each, and returns the text pointing at the uploads; a failure names
its file, and a retry uploads only what has not gone up. While it runs, each file's `status` in
`staged` is `uploading`, then `failed` with its `error` if its upload fails, and the chip shows the
same. `withdraw` hears an upload the text no longer links. `stagedFileDrag(key)` makes a thumbnail
draggable into the text again, or into another editor on the page. A pasted screenshot's
`image.png` is renamed after the time it was pasted, and marked `renamed`: its chip shows the
thumbnail alone until its link text is changed. What a chip is drawn from passes between the hook
and the editor on its own (`EditorFileStaging.entry`, `StagingSurface.refresh`), so an app only
passes `staging.editor`. With `plain`, the placeholder is plain text.

### Completion

```tsx
import type { CompletionSource } from "@codemirror/autocomplete";
import { completionWith } from "@orz/ui-codemirror/extensions/completion";
import { applyWithSpace } from "@orz/ui-codemirror/extensions/completion-space";

const mentions: CompletionSource = (context) => {
  const match = context.matchBefore(/@\w*$/);
  if (match === null) return null;
  return {
    from: match.from,
    options: [{ label: "@alice", type: "mention", apply: applyWithSpace("@alice") }],
  };
};

// Build this once (module scope or useMemo): a new identity reconfigures the editor and closes
// the open panel.
const extensions = [completionWith([mentions])];

<MarkdownEditor extensions={extensions} />;
```

Pass every source through one `completionWith` call. It installs the only `autocompletion()` for
the editor, binds Tab only while a panel is open, adds the `<details>` tag template, and keeps the
space after an accepted row out of the way of punctuation typed next. A panel goes as the reader
leaves the editor, and one a source has yet to answer for does not come: back in the editor, the
next character asks again.

The panel opens on the side of the line with room for it, and where neither has, it takes the roomier
one and scrolls, with the picked row in sight. It keeps clear of the bars `useScrollInsets` of
`@orz/ui/hooks/scroll-insets` is told of, or of the `scroll-padding` your stylesheet gives the page,
and is no wider than a panel around the editor that would cut it. It is as wide as its rows, and
keeps that width while the page scrolls under it: the scroll bar a shorter panel gets takes its room
from the rows.

A row's label is what it completes, the character that opened the panel included (`@alice`,
`/close`, `<details>`), and the package's own rows draw no type icon, leaving the icon column empty. An
icon for a `type` of your own goes in an `EditorView.theme` passed beside `completionWith`; one of
the label's first character shows it twice.

A row can draw more than a label: `completionWith`'s second argument takes CodeMirror's
`optionClass` and `addToOptions`. `reactOption(position, className, draw)` is an `addToOptions`
entry that renders a part with React, an `Avatar` say, and unmounts it once its row is gone. Parts are
drawn by the time the panel shows, so give one a size from the start: an image without a width, or a
component still loading, widens a panel that is already up. Return
`completionRowClass.drawn` from `optionClass` for a row whose part takes the type icon's place,
`completionRowClass.icon` for one whose part is an icon of the app's own (a task's status) in that
place, or `completionRowClass.face` for one whose part (a pill, a chip) shows the label itself,
after the type icon. An `Avatar` in a drawn row is sized to the row's line, whatever size it was
given and however the app wrapped it, so the row is as tall as the rest, and centred on the icon
column, so its label starts where every row's does, as a face row's part does; the label is then
set as words. One wearing an `AvatarBadge`, an agent's bot say, stands a step larger, and its badge
holds its icon in the avatar's corner, short of the label. Put a badge on the avatar as
`AvatarBadge` rather than drawing one beside it: the row sizes the avatar, not what wraps it. An icon row is a
plain row with its icon drawn: the icon is sized to the column and centred on the row's line, the
label stays code, and a part after the detail (a status at the row's end) stands on the detail's
baseline. A value too long for the panel is cut at its end with an ellipsis, a label and a face's
part alike, the detail giving way first; a `Badge` in a face row is set as one line of text so its
words can be cut.

### Slash commands

The command grammar lives in `@orz/query`, a dependency of this package; these extensions are the
panel and the highlight on top of it.

```tsx
import type { EditorView } from "@codemirror/view";
import {
  createCommandRegistry,
  parseCommandLines,
  type ValueProviders,
} from "@orz/query";
import {
  commandCompletionSource,
  commandDecoration,
  revealBrokenCommands,
} from "@orz/ui-codemirror/extensions/slash-commands";

type Action =
  | { type: "close" }
  | { type: "label"; name: string }
  | { type: "move"; status: string; assignee?: string };

const registry = createCommandRegistry<Action>([
  {
    name: "close",
    detail: "→ Done",
    args: [],
    summarize: () => "close",
    compile: () => ({ type: "close" }),
  },
  {
    name: "label",
    detail: "add a label",
    args: [{ name: "label", value: { kind: "named", source: "label" }, rest: true }],
    // `/bug` offers `/label bug` too.
    foundByValue: true,
    summarize: ([name]) => `label ${name}`,
    compile: ([name]) => ({ type: "label", name: String(name) }),
  },
  {
    name: "move",
    detail: "change status",
    args: [
      { name: "status", value: { kind: "named", source: "status" } },
      { name: "assignee", value: { kind: "named", source: "member" }, optional: true },
    ],
    summarize: ([status]) => `move to ${status}`,
    compile: ([status, assignee]) => ({
      type: "move",
      status: String(status),
      ...(assignee === undefined ? {} : { assignee: String(assignee) }),
    }),
  },
]);

// Snapshot lists, or `{ search: (prefix, signal) => … }` for a list too long to load.
let providers: ValueProviders = {
  label: { options: [{ value: "bug" }, { value: "docs" }] },
  status: { options: [{ value: "Todo" }, { value: "In Progress" }] },
  member: { options: undefined }, // still loading
};

// Getters, so a registry or providers built from data that arrives later need no reconfigure.
const getRegistry = () => registry;
const getProviders = () => providers;
const extensions = [
  completionWith([commandCompletionSource(getRegistry, getProviders)]),
  commandDecoration(getRegistry, getProviders),
];

let view: EditorView | null = null;

<MarkdownEditor
  extensions={extensions}
  onView={(v) => (view = v)}
  onSubmit={(value) => {
    const { body, commands, invalid } = parseCommandLines(value, registry, providers);
    // body: the text with every command line removed; commands: Action[].
    // Judged as it stands: show the broken lines now, not when the draft settles.
    if (invalid.length > 0 && view !== null) revealBrokenCommands(view);
  }}
/>;
```

A command is a whole line of the document. Lines inside fenced code are never commands, an unknown
`/word` stays prose, and a recognized line whose argument names nothing lands in `invalid` with a
reason. Arguments are shell words (`/move 'In Progress' alice`); see `@orz/query` for rest and
`multiple` arguments.

A word after the slash finds the commands whose names it could start, then the whole lines of the
commands marked `foundByValue` whose value it begins, or begins a later word of (`/urg` →
`/label urgent`), as `@orz/query`'s `commandsForWord` finds them. A line shows its value as
`argumentOption` draws it, after its command, and taking it writes the whole line and a newline
over the word. The command before the value is drawn by `completionWith`: under an `autocompletion`
of the app's own the row is its value alone, and one with `filterStrict` set would drop every line.

The panel offers the current argument's values, inserts a space and reopens for the next argument,
and leads with an `↵ end of command` row while every remaining argument is optional. A `search`
provider is asked per keystroke and the request is aborted when the next key arrives. The highlight
sets a recognized line's name in semibold (`cm-command-name`) and tints each argument
(`cm-command-arg`, plus `-special`), in the colours `@orz/ui`'s `highlightQuery` gives a key and a
value, its `query-highlight` look, and redraws when the getters return a new registry or providers
object, so replace `providers` rather than mutating it. The line itself (`cm-command-line`) takes no
fill, which would read as the selection, and is kept from the browser's spell checker, which would
draw its wave under a login or a label.

A broken line (`cm-command-line-broken`) has one wave, under the part to blame: an argument that
names nothing (`cm-command-arg-invalid`), or else `cm-command-broken` over the arguments `compile`
turned down, or over the name of a command that takes none. A line being typed is not called broken
halfway through a word: `/label b` is on its way to `/label bug`. A line an edit touched is drawn
broken only once the draft has been still for `brokenAfter`, the third argument's option; a fix
shows at once, and so does a line no edit touched, a loaded draft or a value the providers have just
ruled out. An app that judges the draft without waiting, at send, calls `revealBrokenCommands` with
the view `onView` hands out, so the editor marks the lines the app reports.

An argument row is its value and its hint. To draw it as the app draws that value elsewhere, a
status as its pill or a person with their avatar, pass `argumentOption` in the third argument. It
gets each argument row once it is complete, with the option as its provider gave it (so whatever
else the app put on it is there), the command, which argument, and its spec; record the row for
`completionWith`'s `optionClass` and `addToOptions` to read and return it, or return a new row that
keeps its `label` and `apply`. A whole line's value is handed over the same way, as the command's
first argument:

```tsx
const statuses = new WeakMap<Completion, Status>();

const extensions = [
  completionWith(
    [
      commandCompletionSource(getRegistry, getProviders, {
        argumentOption: (completion, { option, spec }) => {
          // The provider's own object: here, a status the app keeps its tone on.
          if (spec.kind === "named" && spec.source === "status") {
            statuses.set(completion, option as Status);
          }
          return completion;
        },
      }),
    ],
    {
      optionClass: (c) => (statuses.has(c) ? completionRowClass.face : ""),
      addToOptions: [
        reactOption(20, "cm-completionPill", (c) => {
          const status = statuses.get(c);
          return status === undefined ? null : <StatusPill status={status} />;
        }),
      ],
    },
  ),
  commandDecoration(getRegistry, getProviders),
];
```

### Input methods

Write to the editor whenever you have something to write, a word half composed in pinyin or kana
included: a dispatch, a completion's late answer or a changed prop leaves the word being typed as it
is. `CodeEditor` takes each step of a composition into the document as the input method writes it,
on iOS too, where CodeMirror alone would leave some of them for the next frame and lose them to a
dispatch in between. So do not wait for the composition to end: the picked word can still be on its
way then, and Android composes every English word. Only what redraws the composed text itself, a
mark around it, can cut it short, and waits for `view.composing` to be false. For a view of your
own, add `compositionPromptRead` from `extensions/composition-prompt-read`, and `compositionSafeMeasure` from
`extensions/composition-safe-measure` beside it.

Hold the props an editor is set up from to one identity: `extensions`, and `isImage` and an
`imagePairOffers` function of `MarkdownEditor`. A new one installs every extension again, at every
key where the host keeps the text in its own state.

### Provenance

`CodeEditorHandle.userChanged()` reports whether the reader changed the document since mount.
Mark your own writes so they do not count. `view` here is the `EditorView` that `CodeEditor`'s
`onView` hands out, or the one a command or `ViewPlugin` of yours receives:

```ts
import { PROGRAMMATIC_USER_EVENT } from "@orz/ui-codemirror/components/code-editor";

view.dispatch({ changes, userEvent: PROGRAMMATIC_USER_EVENT });
```

The handle's `setValue` and `append` are not marked, so they count as the reader's changes.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-codemirror/components/code-editor` | `CodeEditor`, `CodeEditorHandle`, `CodeEditorProps`, `PROGRAMMATIC_USER_EVENT` |
| `@orz/ui-codemirror/components/editor-shortcuts-help` | `EditorShortcutsHelp` |
| `@orz/ui-codemirror/components/plain-markdown-editor` | `PlainMarkdownEditor` |
| `@orz/ui-codemirror/components/markdown-editor` | `MarkdownEditor`, `MarkdownEditorHandle`, `MarkdownEditorProps`, `FileClipboardEvent`, `FileDragEvent`, `markdownLanguage`, `markdownHighlightStyle` |
| `@orz/ui-codemirror/extensions/<name>` | `code-context`, `completion`, `completion-space`, `composition-prompt-read`, `composition-safe-measure`, `editor-toolbar`, `escape-markdown`, `image-pairs`, `json`, `parked-tooltip`, `paste-as`, `popup-follow`, `quote-toggle`, `slash-commands`, `staged-token-atoms`, `staged-tokens`, `tag-completion`, `tooltip-space`, `trim-trailing-space` |
| `@orz/ui-codemirror/hooks/<name>` | `use-staged-files` |
| `@orz/ui-codemirror/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-codemirror/css/<name>` | `all.css`, `code-editor.base.css`, `code-editor.css`, `editor-shortcuts-help.base.css`, `editor-shortcuts-help.css`, `editor-toolbar.base.css`, `editor-toolbar.css`, `markdown-editor.base.css`, `markdown-editor.css`, `properties.css`, `staged-token.base.css`, `staged-token.css` |
| `@orz/ui-codemirror/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-codemirror/styles.css` | every look of the package, for a page that loads its stylesheets itself |

There is no root entry, so a markdown-only app never reaches `@lezer/json` through an index file.
