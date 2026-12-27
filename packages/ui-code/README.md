# @orz/ui-code

Read-only code and diff blocks, syntax-highlighted by [pierre](https://www.npmjs.com/package/@pierre/diffs)
on shiki and themed by `@orz/ui`, plus a word differ that segments CJK as well as English. The
package contributes two renderers to `@orz/ui-content`'s registry: `codeContent` for code and
`patchContent` for unified diffs.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-code @orz/query @orz/themes @orz/ui @orz/ui-content @pierre/diffs lucide-react \
  radix-ui react react-dom sonner
```
<!-- /generated -->

`@orz/ui-content` is a peer dependency so that the app and every content package share one registry.

`@pierre/diffs` is a peer dependency. pierre's highlighter is a module singleton, and its engine is
fixed by whichever surface creates it first. An app that renders pierre surfaces of its own has to
share that one copy with these blocks: a second copy would bring its own singleton, its own shiki
and its own wasm, and two highlighters that disagree about the engine.

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

Each component brings its own look with it, in cascade layers under the app's own utilities, so
there is no stylesheet of this package's to import. A page
that loads its stylesheets itself imports `styles.css`.

- `code-block` draws every code view. Code lies on a block, the card's own colour: in a `Frame`, the
  frame's; on its own, a block with a groove round it, Copy inside. It pins each `diffs-container` to the app theme's
  `color-scheme` and paints pierre's background and foreground from `--orz-background` and
  `--orz-foreground`, so a view matches what it lies on under every theme, including themes with no
  syntax counterpart. An app's own pierre surface gets that with `useSyntaxTheme` or
  `usePierreSyntaxTheme`, or, using neither, by importing `@orz/ui-code/css/code-block.base.css`
  and `@orz/ui-code/css/code-block.css`. It also draws what stands in for a view, or for a diff, until
  pierre has drawn it.
- `fence-frame` draws the strip of a block whose one command is Copy, on `@orz/ui`'s `Frame`: a chip
  that hover or focus brings up, or a header where nothing hovers. With it off, the strip is a plain
  row above the block.
- `patch-view` draws the rows above a patch's diffs, its files menu, and its counts, in the ink of the
  theme's diff colours (`--orz-diff-addition-ink`, `--orz-diff-deletion-ink`). What stands in for the
  diffs has its rows from `code-block`.

A diff takes its two colours from the palette, `--orz-diff-addition` and `--orz-diff-deletion`,
whatever its syntax theme says. A changed line lies on a tint of one and a word changed inside it on
a stronger one. Both tints go away from the words on them, paler on a light theme and deeper on a
dark one (`--orz-diff-line-l`, `--orz-diff-word-l`, `--orz-share-diff-word`).

`orz({ unstyled: ["patch-view"] })` from `@orz/ui/vite` turns one off. A view then keeps the box it
scrolls in, its `color-scheme`, and text as tall as what pierre draws in its place. The parts they
draw are in `contract.json`, and `@orz/ui-code/names` gives their classes to a selector written in
JS. What is inside pierre's shadow root is pierre's: it reads the `--diffs-*` custom properties, set
on `diffs-container`, and no part of ours is in it.

## Theme

Blocks follow `@orz/ui`'s `ThemeProvider`. A palette's `syntax` (or its variant's) names the shiki
theme for its token colors, or is a theme object of its own, which is registered with pierre under
its `name` the first time it is picked; a palette without one uses that slot of pierre's own
light/dark pair. A theme given by name was drawn for a page of its own, so its colours are stepped,
their hue kept, until each reads at 4.5:1 on the palette's blocks, its page and its fields, and on a
diff's changed lines and words (`syntaxInk` of `@orz/themes`), and it is registered under a name of
its own; what already reads is left as published. The icon pierre puts before a changed file's name
is held to 3:1 the same way. Under `system` each slot comes from its own palette, so Solarized highlights as
solarized-light by day and solarized-dark at night. A pinned mode or a one-palette theme fills both
slots from the side on screen. Outside a provider, blocks follow the default theme, as the page
does.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-code` | `CodeBlock`, `CodeDiffBlock`, `CodeWorkerProvider`, `useCodeWorkerFactory`, `fenceFilename`, `codeContent`, `patchContent`, `PatchView`, `PatchCounts`, `FenceFrame`, `useInFenceFrame`, `FENCE_COLLAPSE_LINES`, `useSyntaxTheme`, `usePierreSyntaxTheme`, `redrawOnRemount`, `PIERRE_THEME`, `PIERRE_THEME_TYPE`, `PIERRE_HIGHLIGHTER`, `PIERRE_DIFF_CSS`, `LazyMultiFileDiff`, `type SyntaxTheme` |
| `@orz/ui-code/word-diff` | `wordDiff`, `coalescedWordDiff`, `wordBag`, `bagWith`, types |
| `@orz/ui-code/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-code/css/<name>` | `all.css`, `code-block.base.css`, `code-block.css`, `fence-frame.base.css`, `fence-frame.css`, `patch-view.base.css`, `patch-view.css`, `properties.css` |
| `@orz/ui-code/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-code/styles.css` | every look of the package, for a page that loads its stylesheets itself |

pierre is only reached through dynamic imports, so a bundler splits it and shiki into their own
chunks, fetched when the first block renders. Until the chunk lands a block draws its plain text
rather than suspending: on a page's first load React does not commit a retry of a boundary that
suspends again within 300 ms of its fallback, and would render the whole page again once the chunk
arrived. The plain text is laid out as pierre lays out the block (its font, line height, margins,
background and line numbers), so nothing moves when the highlighting arrives. A server draws the
same text, since pierre is never fetched there, so a prerendered block needs no stand-in of its own.

A `CodeBlock` keeps that plain text until it is about to scroll into view, and only then mounts
pierre: mounting has the browser lay the whole page out again, a few times a block, so a document
of a couple of hundred blocks stopped the tab for seconds as it opened. The text of every block is
on the page all along, as tall as the drawn one, so a page scrolls, jumps to an anchor and comes
back to its place without moving, and the reader selects, finds and prints code they have not been
to; it prints without its colours. Text the reader has selected, or that the browser's find bar has
jumped to, stays plain until they let it go. `eager` draws a block as it mounts, for a page that is
captured or printed whole in its colours; a page of hundreds pays for it as it opens. Without an
`IntersectionObserver` every block is drawn as it mounts. A test environment may have one that never
reports (happy-dom's), which leaves every block plain: delete it in the setup file, or read the
plain text.

Ctrl+F (⌘F) with the focus in a block is the browser's find in page, as anywhere else, except in a
box that scrolls, a long file or a patch shown in place. That one draws only the lines near its
window, which is all the browser can find, so there it opens pierre's panel, which searches the
whole of the view; pressed again it goes to the browser.

### `@orz/ui-code`

`CodeBlock` takes a filename and infers the language from its extension. `fenceFilename` turns a
markdown fence's language tag into such a filename, falling back to plain text for a tag pierre
does not know:

```tsx
import { CodeBlock, CodeDiffBlock, fenceFilename } from "@orz/ui-code";

<CodeBlock filename={fenceFilename(lang)} contents={code} />
<CodeBlock filename="main.ts" contents={file} lineNumbers />
<CodeDiffBlock filename="main.ts" before={previous} after={current} />
```

Finding what changed costs the square of it, so a comparison stops looking past 2,000 lines removed
and added. `CodeDiffBlock` and `LazyMultiFileDiff` then show the old text whole above the new,
between the lines both open and close with, under a line that says so. A few changes in a file of
any length are found as ever.

The comparison is made as the page is first drawn, on a server too. Until pierre arrives a diff is
its own rows, uncoloured: every line removed or added, numbered, as tall as pierre will draw it, so
nothing on the page moves when it does. Where pierre fails, that stays.

`CodeBlock` takes `plain` to skip highlighting, and a `className` that caps a long file's height:
the code view virtualizes against its own box. Cap it with Tailwind's `max-h-*` or `h-*`: seeing
one, the plain text before the view draws the file's start alone, and any other class leaves it
the whole file.

### Highlighting off the main thread

pierre tokenizes a whole file even when it draws a screenful: 1 MiB of log held the tab for 9.3 s
on the main thread, 0.2 s in pierre's worker. `CodeWorkerProvider` lends that worker to every
`CodeBlock` below it that sets `offThread`, which `codeContent` does for files and fences: the
first fence in a language compiles that grammar, 520 ms for TypeScript at 4x CPU throttling. The
lines show as
plain text at once and their colours follow. The worker script has to come from the app's bundler,
so the app starts it:

```tsx
import { CodeWorkerProvider } from "@orz/ui-code";
import PierreWorker from "@pierre/diffs/worker/worker.js?worker"; // Vite

<CodeWorkerProvider workerFactory={() => new PierreWorker()}>{app}</CodeWorkerProvider>
```

Without a provider those blocks tokenize on the main thread, as every other block does. The pool
is a page-wide singleton of two workers, created from the first factory and terminated when the
last block using it unmounts. `offThread` only pays off with a height cap in `className`:
uncapped, laying out every line of 1 MiB still held the main thread for 2.2 s.

`CodeDiffBlock` is a unified line diff of one block; with identical sides it renders a `CodeBlock`.

### `FenceFrame`

A code block's frame, which `codeContent`, `patchContent` and `@orz/ui-mermaid` put a fence in:
an edge, and a strip with the block's marker, its name and its commands, built from
`@orz/ui-content`'s `ContentFrame`, `ContentHeader` and the commands every block draws from.

- A block whose one command is **Copy** (no `title`, `icon`, `actions` or `onOpen`) draws one
  element in two forms, picked by CSS alone, so the server and the client draw the same thing.
  Where the pointer can hover (`can-hover:`) it is a chip with the block's tag and Copy, floating
  over the top-right corner and shown on hover or once focus is inside, so at rest it covers no
  code and takes no room. Where nothing would bring it up (`no-hover:`) it is the header band,
  with the marker, the tag and Copy. A block with no `text` draws neither, and no Copy.
- Anything more draws the header, the band every block in a document takes. It holds the marker
  (`icon`, else the one the tag or the `title`'s extension calls for), the name (the `title` in
  monospace, else the tag as written, muted, `text` for a block with none), a short muted `meta`
  after it (a file's size, a one-file patch's counts), then the commands in one order:
  `actions` (the view's own, such as a patch's files menu and **Source**), **Download**, **⤢**,
  **Copy**. The header is a toolbar: short of room its commands go into a `⋯` from the end, Copy
  last.
- The name never downloads. **Download** is a command of its own, shown with a `title`: it saves
  `text` under that name, or, given `downloadUrl`, the file there. Given `href`, the block's own
  address (`useViewHref`), the name and ⤢ are links to it whose plain click runs `onOpen`, so a
  modified or middle click opens the file as any link does.
- **Copy** copies `text`, the block as written, and answers on the button, a check for a moment
  and "Copied" for a screen reader; in the `⋯` it toasts. It is `@orz/ui`'s `CopyButton`.
- `collapsible` cuts the content at 20 lines (or half the screen), fading out above a **Show
  all** bar, as every long block in a document is cut (`ContentCollapse`). `true` cuts from the
  first frame and names `text`'s line count; `"measure"` cuts once the content proves taller than
  one and a half times the cut. Every line stays in the DOM, so find in page still reaches them,
  and expands the block (Chromium from 102, Firefox from 139, Safari).
- `onOpen` adds **⤢**, *Open in the viewer*, before Copy; the bar still shows the rest in place,
  as text that reads in place should. `openOnCut` sends the bar to the viewer instead, *Show all
  in the viewer*, for a block the viewer draws better than the page does: a patch passes both.
  Inside the viewer the bar always shows the rest in place.

The content is the children's alone, with no padding or fill of its own. A code view inside reads
`useInFenceFrame()` and leaves the frame and Copy to it.

```tsx
import { CodeBlock, FenceFrame } from "@orz/ui-code";

<FenceFrame text={code} lang="yaml" title="compose.yaml" collapsible>
  <CodeBlock filename="compose.yaml" contents={code} copy={false} />
</FenceFrame>
```

### `codeContent`

The renderer this package contributes to `@orz/ui-content`'s registry. It
accepts every inline source, whatever its `lang`, every file `isTextFile` calls text and every mail
message, in either placement. It is the source view the renderers before it switch to (markdown, a
diagram, a page, a message, a tree, a log): a message is drawn as it was sent, headers and encoded
parts as they are.

- An inline source, such as a markdown fence, is a `CodeBlock` named `fenceFilename(lang)`, in a
  `FenceFrame` (above) that carries its language or `title`, and cuts it past
  `FENCE_COLLAPSE_LINES` unless the source's `collapse` is false.
- A file is loaded through `useSourceText` and drawn as a `CodeBlock` under its own name, with
  line numbers and without its final newline, highlighted in the language its name, its declared
  type or its kind says (`payload` declared `application/json` is JSON, a `Pipfile` TOML), tokenized off the main thread when a
  `CodeWorkerProvider` is mounted. It is capped to the viewer's pane; in a card, to one screen
  while the card is cut, a long line still scrolling sideways, and to 70vh once the card shows it
  all, with Copy in the card's header. While it loads, it is `ContentLoading`. A failed load shows
  the registry's fallback (a download link, or the bare name when there is nothing to download),
  the error and a Retry button.

It takes everything a narrower renderer would, so it goes after them in the list:

```tsx
import { codeContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import { markdownContent } from "@orz/ui-markdown";
import { mermaidContent } from "@orz/ui-mermaid";

const RENDERERS = [mermaidContent, markdownContent(), codeContent];

<ContentRenderers renderers={RENDERERS}>{app}</ContentRenderers>;
```

It highlights at most `TEXT_PREVIEW_MAX_BYTES` (1 MiB, from `@orz/ui-content`), so a path that
reaches it with a large file cannot freeze the tab:

- A file whose `size` is over `TEXT_PREVIEW_HARD_MAX_BYTES` (10 MiB) is not loaded: it draws the
  registry's fallback and "This file is too large to preview."
- Text over 1 MiB, declared or found once loaded, is drawn plain: still a virtualized code view
  with line numbers for a file, but with no highlighting, which is what costs. A file's plain view
  is capped as above. The viewer and `attachmentCard` ask before they draw a file that large.

### `patchContent`

Draws a unified diff as one diff per file, each commit's subject, author, date and hash in a row
above its message and files. Its commands are a files menu while the diffs show (each file with
its `+`/`−` counts, jumping to it), **Source**, held down while the text as written shows in place
of the diffs, and **Copy**, which copies that text in either view. It accepts a source tagged
`diff` or `patch` (a fenced block) and a file `isPatchFile` calls a patch, in either placement, so
it goes before `codeContent`:

```tsx
const RENDERERS = [attachmentCard(), markdownContent(), patchContent, codeContent];
```

- `format-patch` mail, `show` / `log -p` output and a plain `diff -u` all read. The mail headers
  and the `--stat` are left to Source; a `diff` command line or an `Index:` banner above a plain
  diff names no commit.
- Parsing is strict: a hunk whose line counts do not add up, or text with no file in it, shows the
  text instead, rather than a patch with a change silently missing. A fence that is not a patch,
  such as a bare `+`/`-` snippet, stays highlighted text; a file that is not one says so above it.
- The files menu, Source and Copy go into the title bar a surrounding surface lends
  (`useContentTitleBar`; `attachmentCard` lends its card's header, the viewer its title bar), as
  parts of its toolbar, Copy lent through `ContentTitleBarCopy` so the bar draws one, last. Short
  of room their words hide first, then they go into the bar's `⋯`, where Source is a check item
  and the files menu a submenu. The menu and Source join once the text is parsed, and the files
  menu leaves while Source is held. The surface's ⤢ opens the viewer on what the card shows, the
  diffs or the text, and so do a fence's ⤢ and the bar that shows it all there.
- With no bar lent, the patch draws a `FenceFrame` of its own, so a fence inside a markdown card
  never takes over the card's bar. A fence is named by its `title`, with a Download of its text,
  else by its tag. A file is named by its name, never a tag: the name is a link to the file, its
  size follows it, and Download saves the file itself. A one-file patch's counts follow the name.
- In a document a patch is cut as every long block is (`ContentCollapse`), once it proves taller
  than one and a half times the cut, and its bar, *Show all in the viewer*, opens it in the
  attachment viewer, as the frame's ⤢ does: a fence as its text, a file as that file, with its
  type, size and Download. Choosing a file from the files menu lifts the cut in place and scrolls
  to it. Where there is no viewer, or inside the viewer, the bar shows the rest in place.
  `collapsible={false}` (a fence whose `collapse` is false) keeps it whole, in a scroller of its
  own.
- The diffs are drawn in a height-capped box, which is what lets pierre virtualize them. While
  the patch is cut, or short, the box is one screen and does not scroll; shown in place, it is a
  70vh scroller, and in the viewer the 75vh pane less its bar (maximized too, for now). Outside a
  collapse, `fit` picks it; a box its caller clipped, with no cut to lift, lists its files in the
  menu without jumping to them, since nothing would scroll back.
- Until it is about to scroll into view a patch is its own plain form: the same headers, line
  numbers and rows, tinted as they will be, at the same height, with none of the syntax's colours.
  It is read off the text at once, so the form is there from the first frame and in what a server
  writes, and nothing moves when pierre has parsed and drawn it. As with a `CodeBlock`, that keeps
  a page of many patches from stopping as it opens; what the reader selects, finds and prints is
  there all along, and `PatchView` takes `eager` too.
- Each file's header row stays pinned to the top of the box while the file scrolls under it.
- With more than one file, a chevron at the start of each header folds that file down to its row
  and back. Jumping to a folded file from the files menu unfolds it, and folding a file whose top
  has scrolled out of the box scrolls back to its header, so the next file follows it.
- A file diff over `LARGE_DIFF_LINES` (2,000) changed lines starts folded, with a *Load diff*
  button, unless it is the patch's only file: not for speed (a 40,000-line file drew in 0.1 s) but
  so a generated file does not bury the files around it.
- A file is loaded and capped as `codeContent` caps it, except that a patch up to 10 MiB is never
  asked about: its view is virtualized per file, and a 20 MiB one held the tab for 0.6 s at most.
- The view is fetched the first time it draws, so registering `patchContent` puts only its
  description in an app's entry chunk (`@orz/ui-content`'s "Loading a renderer's component").
  `codeContent` is in the entry chunk, so a document's code blocks wait for nothing.

`PatchCounts` draws a patch's `+24 −5` where its diffs are not: a list of changes, a page's header.

`PatchView` is the same view on its own, for a surface outside the registry. Given `titleBar`, it
lends that bar its commands; without one it frames itself, named by `title` or `lang` for text
written into a document, or by `file`, the file the text was read from:

```tsx
// `slot`: the surface's title-bar slot (`useContentTitleBarSlot` from @orz/ui-content).
<PatchView filename="fix.patch" text={text} lineNumbers invalidNote titleBar={slot} />
<PatchView filename={file.name} text={text} lineNumbers invalidNote file={file} />
```

### `@orz/ui-code/word-diff`

Importing it pulls in neither React nor pierre.

```ts
import { coalescedWordDiff, wordDiff } from "@orz/ui-code/word-diff";

const { ins, del } = coalescedWordDiff(oldText, newText);
// ins: [start, end) ranges in newText
// del: { at, from, to }, a caret in newText and the deleted range in oldText
```

`wordDiff` is the bare word-level diff, for measuring how much changed. `coalescedWordDiff` folds
anchors lighter than the changes around them into those changes, which is what a reader should see
for a heavily rewritten line.

Mark an insertion with the class `diff-word-addition` and a deletion with `diff-word-deletion`,
utilities of `@orz/ui`'s `tailwind.css`, on an `ins` and a `del`: they are the ground a code diff
lays under a changed word, and the words on them keep their own colour.

Both stop looking at as many words removed and added as a code comparison does lines, about
a thousand words all rewritten. The result then has `coarse: true`, and everything between what
the two texts open and close with is one deletion and one insertion; an app that draws it can say
that it was not compared word by word. The bound is for one call: an app that compares hundreds of
paragraphs as a page opens spreads or bounds those itself.

## Your own pierre surfaces

To render a pierre surface of your own that matches these blocks, build its options from the same
pieces. Naming the same `preferredHighlighter` is what keeps it on the shared singleton:

```tsx
import {
  LazyMultiFileDiff,
  PIERRE_HIGHLIGHTER,
  PIERRE_THEME_TYPE,
  useSyntaxTheme,
} from "@orz/ui-code";

const theme = useSyntaxTheme();
const options = useMemo(
  () => ({
    theme,
    themeType: PIERRE_THEME_TYPE,
    preferredHighlighter: PIERRE_HIGHLIGHTER,
  }),
  [theme],
);

<LazyMultiFileDiff
  oldFile={oldFile}
  newFile={newFile}
  options={options}
/>;
```

`LazyMultiFileDiff` never suspends, like every surface in this package: a page whose first render
suspended for pierre's chunk would be rendered again from scratch once it arrived. Until pierre has
drawn, it shows the diff uncoloured, laid out by the same `options` (`diffStyle`, `overflow`,
`disableLineNumbers`, `disableFileHeader`, `expandUnchanged`, `collapsed`, and `context` of
`parseDiffOptions`), so the drawn one takes its place at the same height. A diff an app adds to, with
a header of its own or other `hunkSeparators`, can give a `fallback` instead, as tall as it will be.

A pierre component imported straight from `@pierre/diffs/react` (to take annotations, say, which
`LazyMultiFileDiff` does not type) needs three more pieces:

- `usePierreSyntaxTheme` in place of `useSyntaxTheme`. A palette's own theme object reaches pierre
  only through this package's loader, and pierre handed the name of a theme it does not know draws
  nothing, so this hook is null until pierre has loaded and the theme is registered with it.
- `redrawOnRemount` as `onPostRender`, or called from a handler of your own. A ref detached and
  reattached (StrictMode in dev, a Suspense boundary above re-suspending) hands the same container
  to a new pierre instance, which takes what the old one left there for its own drawing: before
  the highlighter loads, an empty `<pre>` when there is no file header, so nothing is ever drawn.
- `PIERRE_DIFF_CSS` in `unsafeCSS`, before any of your own: what no stylesheet outside pierre's
  shadow root can draw: dashes in the bar beside a deleted line, where an added one's is whole, and
  "Added" or "Deleted" at the head of the line for a screen reader, so neither is told by its colour
  alone; a changed word's underline under a contrast theme, what pierre fades past
  reading, a renamed file's old name among it, in an ink that reads, and "No newline at end of file"
  wrapped where the code is. `LazyMultiFileDiff` adds it by itself.

```tsx
import {
  PIERRE_DIFF_CSS,
  PIERRE_HIGHLIGHTER,
  PIERRE_THEME_TYPE,
  redrawOnRemount,
  usePierreSyntaxTheme,
} from "@orz/ui-code";
import { MultiFileDiff } from "@pierre/diffs/react";

const theme = usePierreSyntaxTheme();
const options = useMemo(
  () =>
    theme && {
      theme,
      themeType: PIERRE_THEME_TYPE,
      preferredHighlighter: PIERRE_HIGHLIGHTER,
      onPostRender: redrawOnRemount,
      unsafeCSS: PIERRE_DIFF_CSS,
    },
  [theme],
);

options === null ? null : (
  <MultiFileDiff oldFile={oldFile} newFile={newFile} options={options} />
);
```

## Failures

- While pierre's chunk loads and until it renders its first line, the block shows its text as a
  plain `<pre>`.
- When highlighting fails, the block falls back to the same plain text and logs one `console.warn`
  naming the file.
- A highlight that fails in the background leaves the plain text up, with no warning: pierre 1.6
  only logs those itself.

## Licence

BSD-3-Clause, but for a function adapted from `@pierre/diffs`, which is Apache-2.0: `NOTICE` names it
and says what was changed, and `LICENSE-Apache-2.0` is its licence.
