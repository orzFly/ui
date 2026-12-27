# @orz/ui-ansi

Text with ANSI escape sequences, such as CI logs, `ls --color` or `git diff --color`, in the
sixteen colours of `@orz/ui`'s theme, and plain logs, with each line coloured and filterable by its log
level. The package contributes two renderers to `@orz/ui-content`'s registry, so an
```` ```ansi ```` or ```` ```log ```` fence in `@orz/ui-markdown` and an `.ansi` or `.log` file in a
viewer are drawn without importing this package from either. Its parser and level detector have no
React and no DOM, and are usable on their own.

A log is the same view with levels turned on, not a second component: a `.log` file full of escapes
needs no routing decision, and plain text takes the parser's fast path at no extra cost.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-ansi @orz/query @orz/themes @orz/ui @orz/ui-content lucide-react radix-ui react \
  react-dom sonner
```
<!-- /generated -->

`@orz/ui-content` is a peer dependency so that the app and every
content package share one registry.

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

The view brings its own look, as `@orz/ui`'s components do, so there is no stylesheet of this package's
to import. A page
that loads its stylesheets itself imports `styles.css`. The look, `ansi-view`, is drawn in cascade layers that come before the
app's own classes, so a class passed through `className`, and any rule of the app's for a part
(`.orz-ansi-view-row`), wins over it in every state. `orz({ unstyled: ["ansi-view"] })` from
`@orz/ui/vite` turns it off and leaves the grid: the rows, the gutter and the scroller.

A log is drawn on a block in the page's inks, as code is, whatever terminal theme the user picked.
Each level's colour is a token of the look, `--orz-log-fatal` to `--orz-log-debug`, on the page's root
and on any root of its own. A colour a run brings is held between `--orz-log-ink-least` and
`--orz-log-ink-most` in lightness, so it reads on the block, its hue kept. One that brings a ground as
well keeps the pair, but a terminal's black or white on it is drawn as whichever of the two reads
there.

A run's own colours are handed to the look as `--orz-ansi-run-fg` and `--orz-ansi-run-bg` on its
`.orz-ansi-view-run`, not set, so a level's word and a search's match are drawn over them. A rule of
the app's own that reads either gives it a fallback: `var(--orz-ansi-run-fg, inherit)`.

## `ansiContent`

```tsx
import { ansiContent, logContent } from "@orz/ui-ansi";
import { codeContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";

const RENDERERS = [ansiContent, logContent, codeContent];

<ContentRenderers renderers={RENDERERS}>{app}</ContentRenderers>;
```

It accepts inline sources whose `lang` is `ansi` (any case), which is what a markdown fence becomes,
and files named `*.ansi` or typed `text/x-ansi`. `.log` files and `log` fences are `logContent`'s
(see [Logs](#logs)). Register it before any renderer that takes every inline source, such as a code renderer, since
the first renderer that accepts wins.

- A fence is a block (`ContentFrame` and `ContentHeader`): its header is named by the fence's
  `title`, or by its tag as written, and holds Wrap lines, Download when it has a title, and Copy.
  It reads in place, so it has no way to the viewer. In a document, past 30 lines, or once it is
  drawn clearly taller than the cut, it is cut, and its bar shows the rest in place unless the
  source's `collapse` is `false`. Lent a title bar (the viewer's), it hands Wrap lines and Copy to
  that bar and fills the surface.
- In a document, fences and files alike wrap a line that does not fit; in a viewer they wrap where
  80 cells of text do not fit (`wrap="narrow"`).
- A file draws the file chrome, 32rem at most in a document and the attachment pane's height in a
  viewer. Its final newline is dropped, so it does not end on an empty numbered line. While it loads
  `ContentLoading` shows; a file that fails to load shows the message and a Retry button. In a
  document under an `AttachmentViewerProvider`, its name links to the file's view address and opens
  the viewer, as ⤢ does. Lent a title bar (an embed card's header, the viewer's), it is drawn with
  `toolbar` and `frame={false}`: its search and Wrap lines in that bar, its Copy through the bar's
  copy channel, its line count in the surface's status line (the viewer's footer) or else in the
  bar's meta after the card's size (`ContentTitleBarMeta`), its name and Download left to the
  surface, and the view out to the surface's edges. **Source** follows its commands in that bar,
  and shows the file's text as the renderers after this one draw it (`codeContent`); a fence has
  none, its text being the document's own.
- A file declared or loaded over `ANSI_PREVIEW_MAX_BYTES` (64 MiB) is not drawn: it shows the
  download link and "Too large to preview — download to view."
- The view, for `ansiContent` and `logContent` alike, is fetched the first time it draws, so
  registering them puts only their descriptions in an app's entry chunk (`@orz/ui-content`'s "Loading a renderer's component").

## `AnsiView`

For a surface that draws ANSI text outside the registry:

```tsx
import { AnsiView } from "@orz/ui-ansi";

<AnsiView chrome="pane" text={output} />
<AnsiView chrome="file" text={log} filename="build.log" downloadUrl={url} maxHeight="40rem" levels />
```

| Prop | |
|---|---|
| `text` | The text, escapes included. |
| `chrome` | `"pane"`: the terminal pane alone, with no header; its Wrap lines and Copy go to a bar of the caller's through `toolbar`. `"file"`: a block of its own, whose header names the file and holds the line count, the search, Wrap lines, Download and Copy, with the level chips as its second row, and a line-number gutter. |
| `filename` | The file header's name, and the region's accessible name. Without one the header is named `log` with `levels`, else `ansi`. |
| `downloadUrl` | The header's Download link. |
| `onOpen` | File chrome: opens the file in the viewer, from ⤢ in the header and from a plain click on the name, which links to `href`. |
| `href` | With `onOpen`: the file's own address (`useViewHref`), which a modified or middle click on the name or ⤢ follows. |
| `boldIsBright` | Bold text in palette colours 0–7 is drawn in 8–15. Default `false`. |
| `wrap` | Whether a line too long for the view wraps: `true`, `false`, or `"narrow"`, where the text has no room for 80 cells. Once the reader presses Wrap lines, it is as they left it. A line breaks after a space, and its later rows stand two cells past its own indentation behind a ↳, as `@orz/ui-code`'s do. Default `false`. |
| `maxHeight` | How tall the view may grow before it scrolls. Default: it grows to fit. A view long enough to be virtualised is bounded anyway: a screen while a `ContentCollapse` around it is cut, 70vh once that is shown whole, 32rem elsewhere. While the block around is cut, the view shows its start and scrolls only sideways. |
| `levels` | `true` colours each line by its detected level and, in file chrome, adds the level filter; a function replaces the detector (see [Logs](#logs)). Default `false`. |
| `toolbar` | `(parts, lent) => node` hands the view's commands to a bar of the caller's (a fence's header, a card's header, the viewer's title bar), and the view draws no header. `parts` are toolbar parts: in file chrome the search, then Wrap lines. `lent.copy` reads what the bar's Copy copies, for `ContentCopy` or `ContentTitleBarCopy`; `lent.count` is the file's line count when there are no level chips. The level chips stay, a strip atop the view inset by `var(--orz-content-inset, 0.5rem)`, the line count at its end. Ctrl+F in the view focuses the handed search. |
| `frame` | The ring and rounded corners. Default `true`; `false` inside a surface that frames the view already. A file that draws its own header is always framed. |
| `className` | On the root. |

On paper the lines wrap to the paper's width, whatever the window's was and whether or not they wrap
on the screen, and a view with a `maxHeight` or in a `ContentCollapse` prints whole. A view that fills
a pane, or is virtualised, prints the part it shows.

Copy writes the whole text with its escapes stripped, not only the rows on screen; while a filter
hides lines, it writes only the shown ones. A selection copied from the view is rebuilt from the
parsed lines, so a wrapped line copies as one line and a hidden line is never pasted.

## Logs

`logContent` accepts inline sources whose `lang` is `log` (any case), and files named `*.log` or
typed `text/x-log`. A file whose name and type disagree, such as `build.log` typed `text/x-ansi`,
goes to whichever of `logContent` and `ansiContent` is registered first. Both go before
`codeContent`: it claims the same sources, draws them with a syntax grammar, and stops at 1 MiB.
Files get everything `ansiContent`'s files get, including the 64 MiB cap. A fence is drawn as
`ansiContent`'s is, coloured by level but with no level filter or search: up to 5,000 rows it
mounts every one, which keeps the browser's find. On a phone, where a line wraps onto three or
four rows, that is some 1,500 lines.

With `levels`, each line's level is read from its text, escapes stripped. A function in its place
replaces the detector for logs of a shape the rules below miss. Keep its identity across renders,
since a new function classifies the whole text again; a detector that throws is read as "no level"
for that line, and the first error is logged once.

```tsx
import type { LevelDetector } from "@orz/ui-ansi";

// At module level, so it keeps its identity.
const detect: LevelDetector = (text) => (text.startsWith("!!") ? { level: "error" } : null);

<AnsiView chrome="file" text={log} levels={detect} />;
```

`detectLevel` tries these rules over the first 256 characters, and the first that matches wins:

1. A JSON line with a `level`, `lvl`, `severity` or `loglevel` key, as a word or as a pino/bunyan
   number (≥60 fatal, ≥50 error, ≥40 warn, ≥30 info, ≥20 debug, below that trace).
2. logfmt: `level=`, `lvl=` or `severity=`.
3. A syslog priority, `<n>` at the start.
4. glog/klog: `E1023 09:14:11…`.
5. Android logcat, in the `brief` and `threadtime` forms.
6. `Traceback (most recent call last):`, as error.
7. A level word, whichever form comes first: UPPERCASE anywhere, any case inside `[…]`, `<…>` or
   `(…)`, any case before `:`, or any case as the line's first or second word.

| Words (any case) | Level |
|---|---|
| `fatal`, `critical`, `crit`, `emerg`, `emergency`, `alert`, `panic` | fatal |
| `error`, `err`, `severe` | error |
| `warning`, `warn` | warn |
| `info`, `information`, `notice` | info |
| `debug`, `dbg`, `fine` | debug |
| `trace`, `verbose`, `finer`, `finest` | trace |

A lowercase word in the middle of a message does not count, so "disk I/O error" and "no errors
expected" stay unlevelled, and the word must stand whole: `ERROR_CODE` and `errorCount` do not match.
The rules are a heuristic; the fixtures in `test/parse/levels.test.ts` are their specification.

A line with no level of its own takes the level of the line above when it looks like the rest of
that entry: it is indented, starts with `Caused by:`, `Suppressed:` or `... N more`, or is an
exception head such as `java.lang.IllegalStateException: …` or `ValueError: …`. A stack trace
therefore stays with its error under the filter, while an unindented `Done in 3.2s.` after a warning
does not. Any other line, a blank one included, is "Other" and ends the chain. This applies to a
custom detector too.

How a level shows:

- Fatal, error and warn rows are washed in the level's colour from edge to edge, so they stand out
  while scrolling; an inherited line's wash is fainter.
- The level word takes the level's colour, the theme's tag of it: red (on a ground of it for fatal),
  orange, teal for info, blue for debug and the quiet ink for trace.
- Debug and trace text is quiet.
- A line with ANSI colours of its own keeps them: no word colour and no quiet text, but still the
  wash and the filter.

In file chrome, a chip per level that occurs shows its line count. A click hides or shows that
level; shift+click shows only that level, and again shows all, as the (i) after the chips explains
where there is a pointer. The chips take one row at any width: those that do not fit go into a `⋯`
as ticked items, Other first, then trace up to fatal, and the `⋯` counts the hidden ones in it.
Hidden lines leave the view: line numbers keep their values, a dashed rule marks each gap, and the
count at the row's end reads "N of M lines".

## Search

The file chrome has a search box that finds text in every line, including the rows a virtualised
view has not mounted. Ctrl+F (⌘F) while focus is inside the view goes to it instead of the browser's
find; outside the view the browser's find is untouched. Enter and Shift+Enter, or the arrows, step
through the matches and wrap at the ends; Escape returns to the log and keeps the highlights.

- **Aa** matches case, **.\*** reads the query as a regular expression, and **≡** shows only the
  lines with a match.
- In a block that is cut (a card in a document), a match past the cut opens the block in place and
  is brought to the middle of the view. **Show less** goes back to the first line, and the next step
  opens it again.
- Search sees only the shown lines: a level the filter hides cannot be reached from the box.
- A match never spans two lines, and it is found in the text with escapes stripped.
- The scan runs in time slices, so typing stays responsive in a large log; the counter reads
  "3 / 41…" until it finishes. It stops storing at 100,000 matches and reads "100,000+".
- The slices bound the total time, not one `exec`: a pathological regular expression on one long line
  still blocks while it runs.

## `@orz/ui-ansi/parse`

```ts
import { createAnsiParser, parseAnsi, stripAnsi } from "@orz/ui-ansi/parse";

const { lines, styles, maxCells } = parseAnsi(text);
stripAnsi("\x1b[31merror\x1b[0m"); // "error"

const parser = createAnsiParser();
parser.push(chunk); // any split point: an escape cut in half is carried over
parser.end();
```

```ts
import { createLevelTracker, detectLevel } from "@orz/ui-ansi/parse";

detectLevel("2026-10-23 09:14:03 WARN pool exhausted"); // { level: "warn", from: 20, to: 24 }

const tracker = createLevelTracker(); // or createLevelTracker(detect)
tracker.push(lines, 0, lines.length); // then push(lines, tracker.count, lines.length) as lines arrive
tracker.levels; // one code per line, continuation lines included
tracker.counts; // { fatal, error, warn, info, debug, trace, other }
```

Each line holds its text, its display width in cells, and its runs as `[offset, styleId]` pairs over
one `Uint32Array`; styles are interned, so a million lines share a few dozen style objects.

What is drawn:

- SGR: bold, dim, italic, the underline styles (`4:1`–`4:5`, `21`), blink (kept, not animated),
  inverse, hidden, strike and overline; foreground, background and underline colour (`58`) as the 16
  palette colours, the 256-colour palette or 24-bit RGB, in both the `;` and `:` forms.
- `\r`, `\b`, `\t` (stops every 8 cells), `CSI C`/`D`/`G` and `CSI 0K`/`1K`/`2K` within the line, so
  a progress bar ends in its final state.
- OSC 8 links whose URI is `http:`, `https:` or `mailto:` and at most 2,048 characters.
- Wide characters take two cells and combining marks none, from `@orz/ui/lib/cell-width`.

What is dropped: every other CSI (cursor up and down, scroll regions, screen erase), every other OSC,
DCS, APC, PM and SOS up to its terminator, other C0 controls, and C1 controls. An unterminated OSC is
dropped once it passes 4 KiB, and the text after it is parsed normally.

## Theming

Palette colours 0–15 are the page theme's own `var(--orz-ansi-*)`, which the store writes as
`--orz-page-ansi-*` beside a terminal theme the user picked, and the default foreground and background
are the page's ink and its card. A theme change needs no re-render. The 256-colour palette and
24-bit colours are absolute, as in every terminal.

## Large text

Up to 1 MiB is parsed in one go; above that, the text is parsed in slices that yield to the browser,
and the header reads "Parsing… N lines" while it runs; level counts grow with it. Up to 5,000
visual rows of the shown lines, every row is in the DOM. Above that only the rows on screen are
mounted, so the browser's find sees only those; in file chrome, the view's own search covers the
rest. A virtualised view needs a bounded height: without `maxHeight` it takes 32rem.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-ansi` | `ansiContent`, `logContent`, `ANSI_PREVIEW_MAX_BYTES`, `AnsiView`, `AnsiViewProps`, `LogLevel`, `LevelMatch`, `LevelDetector` |
| `@orz/ui-ansi/parse` | `parseAnsi`, `stripAnsi`, `createAnsiParser`, `detectLevel`, `createLevelTracker`, `LEVELS`, `LEVEL_INHERITED`, `levelCode`, `levelOfCode`, `xterm256`, `PALETTE_NAMES`, and the types |
| `@orz/ui-ansi/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-ansi/css/<name>` | `all.css`, `ansi-view.base.css`, `ansi-view.css`, `properties.css` |
| `@orz/ui-ansi/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-ansi/styles.css` | every look of the package, for a page that loads its stylesheets itself |
