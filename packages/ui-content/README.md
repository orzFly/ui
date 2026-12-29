# @orz/ui-content

A registry where content packages contribute renderers and from which any surface asks for content
to be drawn. It is what lets markdown, code, diagrams and an attachment viewer render one another
without importing one another: each of them peers on this package, and the app decides at runtime
which renderers exist.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-content @orz/query @orz/themes @orz/ui lucide-react radix-ui react react-dom \
  sonner
```
<!-- /generated -->

`@orz/ui` draws what the registry shows itself: the lines while a renderer or its file is on the
way, the Retry of one that did not arrive, and the title bar's Copy, which `ContentTitleBarOutlet`
draws. So every entry point takes it, and its stylesheet. The registry's fallbacks are a plain
`<pre>` and a plain link, styled by whatever typography surrounds them. Attachment viewing is under
`@orz/ui-content/attachment`; see [Attachments](#attachments).

## The contract

```ts
type ContentSource =
  | { kind: "inline"; text: string; lang?: string }
  | {
      kind: "file";
      name: string;
      mime?: string;
      size?: number;
      dimensions?: { width: number; height: number }; // an image's natural size in px, as its <img> reports it
      url?: string; // where the page shows it: an <img>, a player, a frame, a link to it
      downloadUrl?: string; // where Download saves it from; default `url`
      rawUrl?: string; // where the page's own scripts fetch its bytes; default `url`
      load?: (signal: AbortSignal) => Promise<string>; // the text, for renderers that need it
      text?: string; // the text itself, where the app has it: drawn in the first frame
      long?: boolean; // whether a card will cut the text, where the app knows; default by `size`
      deleted?: boolean; // links and embeds draw it struck through, as deleted
      key?: string | number; // the app's own key: what `group` finds it by, one file across copies
      pending?: boolean; // the app is still looking it up: draw the wait, load nothing
      scriptsOff?: boolean; // an HTML page with scripts, shown without running them: `htmlContent` says so
      alt?: string; // what the embedding document says it shows, as an <img>'s alt; "" adds nothing
    };

type Placement = "document" | "viewer"; // inside a flow of content, or owning the surface

type ContentRendererProps = ContentProps & { Next: ComponentType<ContentProps> };

type ContentRenderer = {
  name: string;
  accepts(source: ContentSource, placement: Placement): boolean;
  display?: "block" | "inline"; // default "block"
} & (
  | { Component: ComponentType<ContentRendererProps> }
  | { loadComponent: () => Promise<ComponentType<ContentRendererProps>> } // fetched on first draw
);
```

`accepts` must be synchronous and pure, decided from the descriptor alone. Callers make layout
decisions from it during render (a paragraph holding a block embed becomes a `<div>`), and those
must not flip when data arrives later.

A file has an address for each use, for an app that serves them apart (a header that makes the
browser save the file, another that keeps a script from running in it). `url` is where the page
shows it in place and where a link to it goes; `downloadUrl` is where every Download saves it from;
`rawUrl` is where the page's own scripts fetch its bytes: `useSourceText` with no `load`, a mail
message, a hex dump. Either of the last two left out is `url`, so an app with one address gives
`url` alone. `downloadUrlOf(file)` and `rawUrlOf(file)` give the address with that fallback, for a
renderer of your own:

```tsx
import { type ContentSource, downloadUrlOf } from "@orz/ui-content";
import { ContentDownload } from "@orz/ui-content/attachment";

const file = {
  kind: "file",
  name: "letter.eml",
  url: "/files/42/view",
  downloadUrl: "/files/42/download",
  rawUrl: "/files/42/raw",
} satisfies ContentSource;

<ContentDownload name={file.name} href={downloadUrlOf(file)} />;
```

A file marked `pending` is one the app is still looking up, known so far by its name and the
address it was written with. A renderer draws it as it draws a file whose contents are on their
way, and loads nothing for it: `useSourceText` reports it loading, an image is a
`PendingAttachmentMark`, or its place where `dimensions` gives its size, a player is its header over `ContentLoading`. The viewer does not open it,
and a link to it goes to its `url` as written.

What stands below a file moves when the file comes, unless its place was held. An image's is, by
its `dimensions`. A text's is where the card can tell how tall it will be: a page or a JSON, YAML
or TOML tree is as tall as the card's cut, and a text of `LONG_TEXT_BYTES` (4 KiB) or more is cut.
Where the app knows better it says `long`: a message, whose size is mostly its headers and
attachments, waits as three lines without it, as a short text does. With `text`, an app that has
the text already leaves no wait at all, in a page rendered on a server too.

## Registering and drawing

```tsx
import { Content, ContentRenderers, type ContentRenderer } from "@orz/ui-content";

const shout: ContentRenderer = {
  name: "shout",
  accepts: (source) => source.kind === "inline" && source.lang === "shout",
  Component: ({ source, className }) => (
    <strong className={className}>
      {source.kind === "inline" && source.text.toUpperCase()}
    </strong>
  ),
};

const framed: ContentRenderer = {
  name: "framed",
  accepts: (source) => source.kind === "file",
  Component: ({ Next, ...props }) => (
    <figure>
      <Next {...props} />
      <figcaption>{props.source.kind === "file" && props.source.name}</figcaption>
    </figure>
  ),
};

const renderers = [shout, framed];

<ContentRenderers renderers={renderers}>
  <Content source={{ kind: "inline", text: "hi", lang: "shout" }} placement="document" />
</ContentRenderers>;
```

- **Order.** The list is ordered and the first renderer that accepts a source draws it, so a narrow
  renderer goes before a broad one (markdown files before any text file). Renderers do not exclude
  one another's kinds; the app's order decides.
- **`Next`.** A renderer's `Next` draws the same source with the renderers after it, which is how a
  frame wraps whatever would have drawn the file anyway. Past the end of the list comes the
  fallback: `<pre><code>` for inline text, and a download link (or the bare name, when there is
  nothing to download) for a file. `ContentFallback` is the same fallback as a component, for a renderer that
  decides to step aside.
- **Nesting.** A nested `<ContentRenderers>` puts its renderers in front of the outer ones, so a
  surface can override one kind locally.
- **Stable lists.** Keep `renderers` a module constant or a memo. Each position's `Next` is built
  once per list, so a renderer's subtree keeps its identity across re-renders. A new array rebuilds
  them, and React remounts whatever the renderers drew, collapsing any live text selection inside.
- **`className`** goes on the renderer's root element. A decoration pass that marked the element a
  source was written as (an embedded `<img>`) needs that class to survive the swap.

`useContentDisplay(source, placement)` answers `"block"`, `"inline"` or `null` (nothing registered
accepts it) without rendering anything. `useContentDisplayOf()` returns the same question as a
function, for a caller asking about several sources in one render.

## Loading a renderer's component

```tsx
const logContent: ContentRenderer = {
  name: "log",
  accepts: (source) => source.kind === "file" && source.name.endsWith(".log"),
  display: "block",
  loadComponent: () => import("./log-view.tsx").then((view) => view.LogView),
};
```

A renderer that gives `loadComponent` in place of `Component` keeps only its description in the
app's entry chunk. The component comes from an `import()` of a module nothing else imports
statically, which a bundler puts in a chunk of its own. The registry calls `loadComponent` the
first time the renderer draws, once per renderer object, and draws the component at once from then
on.

- **While it is on its way** the renderer's place holds `ContentLoading`, or nothing for an
  `inline` renderer in a document. When the component then waits for its own text, the skeleton
  carries on the same wait, so it fades in once.
- **When it does not arrive** (offline, or a chunk an older build named) the place holds a
  `LoadFailure` with Retry over `ContentFallback`, so the text of an inline source stays readable
  and a file keeps its download link. In the viewer it is centred in the pane; an `inline` renderer
  in a document draws only the fallback. Another place with the same failure keeps it until its own
  Retry, or until it draws again. An error the component throws once it has arrived is not a failed
  fetch: it goes to the app's error boundary.
- **`preloadRenderers(renderers)`** fetches the components now, and resolves once each has arrived
  or failed; it never rejects, and skips renderers with a `Component`. It is for a server render
  with `renderToString`, for a test that reads the view at once, and for an app that would rather
  fetch in idle time than on first draw.

| Render | Component not fetched yet | Fetched (after `preloadRenderers`) |
|---|---|---|
| `prerender`, `renderToPipeableStream`, `renderToReadableStream` | waits for it: the view is in the HTML | the view is in the HTML |
| `renderToString` | the wait is in the HTML; the browser draws the view, and React reports a recoverable error | the view is in the HTML |
| `hydrateRoot`, on HTML that holds the view | keeps the server's HTML until the chunk arrives, then takes it over | takes it over at once |
| `createRoot` | the wait, then the view when it arrives | the view at once |

Hydration keeps the server's HTML only while nothing reaches the view. An update that reaches it
before the chunk does (its source changed, or a context above it took a new value, whether or not
anything below reads it) puts the wait in its place until the chunk arrives. A transition is the
exception: React holds the whole of it back, the server's HTML staying, until the chunk arrives
and the view takes that HTML over. A render that rebuilds the same source does not reach it. An
app that changes a context as soon as it hydrates (a preference read from storage in an effect)
keeps the server's views by making that change in `startTransition`, or by awaiting
`preloadRenderers` before `hydrateRoot`.

In a test, `await preloadRenderers([...])` before drawing gives a synchronous first render again;
otherwise wait for the view to appear (`findBy…`).

## Depth

A file source drawn by a renderer raises `useContentDepth()` by one for everything below it, once
per `<Content>`. A document that embeds documents reads its depth to stop recursing: past its limit
it draws `ContentFallback`, a link, instead of the document. Inline sources never raise it, so a
code fence inside an embedded document still renders.

`<ContentRenderers maxDepth>` stores a limit for renderers to read with `useContentMaxDepth()`.
`<Content>` does not enforce it; each renderer that recurses decides what its limit means.

## Title bar

A surface with a title bar of its own (a card, a dialog) can lend a slot in it to the renderer
drawing its file, for controls that belong next to the surface's own:

```tsx
import {
  ContentTitleBar,
  ContentTitleBarControls,
  ContentTitleBarOutlet,
  useContentTitleBar,
  useContentTitleBarSlot,
} from "@orz/ui-content";

// The surface: a slot, its outlet in the bar, and the slot lent around the body.
const slot = useContentTitleBarSlot();
<Toolbar aria-label={file.name}>
  {file.name}
  <ContentTitleBarOutlet slot={slot} />
</Toolbar>
<ContentTitleBar source={file} slot={slot}>
  <Content source={file} placement="viewer" />
</ContentTitleBar>

// A renderer: put the controls in the slot, or draw a bar of its own.
const slot = useContentTitleBar(source);
if (slot === undefined) return <FramedWithOwnBar />;
return (
  <>
    <ContentTitleBarControls slot={slot}>{controls}</ContentTitleBarControls>
    {body}
  </>
);
```

`useContentTitleBar` returns the slot, or `undefined` when no surface lent one for this source.
The slot is keyed by the source object, not by nesting: only the renderer drawing that exact source
sees it, so a fence or an embed inside the file, being a source of its own, never takes over the
surface's bar. `attachmentCard` lends its card's bar.

The controls are drawn at the outlet, wrapped in nothing: in a bar that is a `Toolbar` they are its
own parts, which give way and take the arrow keys as its other commands do. Drawn there, they read
the context around the bar (its `Toolbar`, the card's `ContentCollapse`), not the renderer's: what
the renderer gives them, it passes as props. Several in one slot line up in the order they mounted,
those of one commit in tree order.

A renderer that draws its source two ways, rendered and as written, holds which it shows with
`useContentView`, and puts `ContentSourceToggle` in the slot while both can be shown:

```tsx
import { useContentView } from "@orz/ui-content";

const { view, setView, switchable } = useContentView(source, {
  initial: "rendered", // the view it opens in here: a card may open a tree as its text
  rendered: drawn, // false while the drawing cannot be shown: the source shows, with no switch
});
```

It starts in the view the surface lent with the bar (`ContentTitleBar`'s `view`, what a card
showed when it opened the viewer), else in `initial`, and reports what it shows back to the slot,
which the surface reads (`slot.viewSnapshot()`) when it opens the source elsewhere. A source no
surface lends a bar holds its view in the renderer alone.

A renderer lent a bar draws no frame and no bar of its own, and leaves out what the surface already
shows (the file's name, its download): the surface frames it, and its root carries
`data-content-flush` so the surface draws it to its edges. A strip of its own that stays on the view
(a log's level chips) is inset by `var(--orz-content-inset, 0.5rem)`, which a surface sets to where its
bar's words start; the viewer sets it, a card leaves the default, which matches its header.

A surface with a status line (the viewer's footer) lends a slot there the same way, for what the
renderer reports about what it shows:

```tsx
import { ContentStatusBar, useContentStatusBar } from "@orz/ui-content";

// The surface: a second slot, its outlet in the status line.
const status = useContentTitleBarSlot();
<ContentStatusBar source={file} slot={status}>
  <Content source={file} placement="viewer" />
</ContentStatusBar>
<footer>
  <ContentTitleBarOutlet slot={status} />
</footer>

// A renderer: report there, or in a line of its own.
const status = useContentStatusBar(source);
return status === undefined ? (
  <OwnStatusLine>{said}</OwnStatusLine>
) : (
  <ContentTitleBarControls slot={status}>{said}</ContentTitleBarControls>
);
```

It is keyed by the source object, as the title bar's is, and filled and drawn with the same
`ContentTitleBarControls` and `ContentTitleBarOutlet`.

A renderer whose view has text as written (code, a patch, a diagram's source, markdown, a log,
JSON) lends that text rather than drawing a Copy of its own, so a bar never has two:

```tsx
import { ContentTitleBarCopy } from "@orz/ui-content";

// A renderer: lend the text; `undefined` while it loads lends nothing.
<ContentTitleBarCopy slot={slot} text={text} />

// The surface: one Copy, the last command on its bar.
<ContentTitleBarOutlet slot={slot} part="copy" fallback={inlineText} />
```

The `copy` part draws one `ContentCopy` of the text lent last by what is mounted, so a source view
that lends the same text in its own way takes the place of the rendered view's. `fallback` is
copied when nothing lends any, as the viewer does for inline text, and with neither the part draws
nothing.

What a renderer reports beside the name, such as a log's line count, it lends as a note on the
bar's meta rather than as a control, since a control is what goes into the bar's ⋯:

```tsx
import { ContentTitleBarMeta } from "@orz/ui-content";

<ContentTitleBarMeta slot={slot}>{count}</ContentTitleBarMeta>
```

`DocumentCard` draws the notes after its own meta ("1.0 KB · 1,204 lines"). The viewer draws none,
since its footer reports instead: a renderer lent a status line reports there.

## Loading text

```tsx
import { ContentLoading, useSourceText, type ContentProps } from "@orz/ui-content";

function TextFile(props: ContentProps) {
  const text = useSourceText(props.source);
  if (text.status === "loading") return <ContentLoading className={props.className} />;
  if (text.status === "error") {
    return (
      <p>
        {text.error.message} <button onClick={text.retry}>Retry</button>
      </p>
    );
  }
  return <pre>{text.text}</pre>;
}
```

Inline text is ready at once. A file calls `load` when it has one and fetches its `rawUrl`, else
its `url`, otherwise, and the load is aborted on unmount and when the source changes; an aborted
load is not reported as an error. `retry()` runs the load again. A `pending` file is loading, and nothing is asked for until
it is not.

`<ContentLoading className?>` is what a renderer draws while the contents are on their way: three
lines of `Skeleton` in a `DelayedSkeleton` from `@orz/ui/components/skeleton`, hidden from
assistive technology, that fade in only once the wait is long enough to notice, so a quick load
shows nothing. Every renderer in these packages draws it, and each `<Content>` is a
`DelayedSkeletonProvider`, so a card's lookup and its text are one wait to the reader. A renderer
whose contents have a shape of their own draws its own `Skeleton`s in a `DelayedSkeleton` instead,
and carries on the same wait.

A file counts as changed when its `name` or the address it is read from does, or, for a file with
neither `rawUrl` nor `url`, when its `load` function does. Keep such a `load` stable. A `load`
beside an address is read from the latest render, so a resolver building a fresh closure each
render does not restart the load.

Size caps are the caller's: check `size` before asking for the text.

## File kinds

```ts
import { isImageFile, isTextFile, isMarkdownFile, formatSize } from "@orz/ui-content";

isImageFile(f)    isTextFile(f)   isHtmlFile(f)   isPdfFile(f)
isArchiveFile(f)  isAudioFile(f)  isVideoFile(f)
isMarkdownFile(f) // text/markdown, or .md / .markdown under a generic type or text/plain
isJsonFile(f)   // application/json, application/json5, JSON Lines, a +json type, or a JSON name
isYamlFile(f)   // application/yaml and its aliases, a +yaml type, or .yaml / .yml
isTomlFile(f)   // application/toml and its aliases, or .toml, Cargo.lock, poetry.lock, uv.lock, Pipfile
isPatchFile(f)  // text/x-patch, text/x-diff, or .patch / .diff under a generic type
isMailFile(f)   // message/rfc822, or .eml under a generic type; neither text nor an image
isTextEmbed(f)  // a text file that is not also an image (.svg is both)
formatSize(bytes) // "512 B", "1.5 KB", "20 KB"
TEXT_PREVIEW_MAX_BYTES      // 1 MiB: text past this previews only when asked, and plain
TEXT_PREVIEW_HARD_MAX_BYTES // 10 MiB: text past this never previews
textPreviewGate({ name, mime?, size }, { max?, hardMax? }) // "auto" | "ask" | "refuse"
```

`textPreviewGate` is the rule the viewer and `attachmentCard` apply: a text file up to `max`
previews on its own, one up to `hardMax` waits for "Preview anyway", and a larger one never
previews. A patch skips the asking, since its view is drawn per file.

Each predicate takes `{ name, mime? }`, so a file `ContentSource` passes straight in. A declared
type outranks the filename: the extension only counts when `mime` is missing, empty or
`application/octet-stream` (or, for the kinds a plain text file is often declared as, such as
JSON, YAML and TOML, `text/plain`). `isTextFile` counts every type a text kind takes, data written
as text under a structured suffix (`application/geo+json`, `application/atom+xml`,
`application/xhtml+xml`) included, so a card frames whatever a kind draws. A `.png` declared `text/plain` is text, and a `.ts` uploaded as
octet-stream is TypeScript, never an MPEG transport stream. `mime` is read without its parameters
or case, so `Text/HTML; charset=utf-8` is `text/html`.

Renderers use these in `accepts` rather than matching extensions of their own, so that every
package draws the same file as the same kind.

## Attachments

`@orz/ui-content/attachment` draws files: renderers for images, HTML, PDF, video and audio, a frame
for text files embedded in a document, one viewer dialog, and the links and lists that open it.

The components bring their own look, as `@orz/ui`'s do, so there is no stylesheet of this package's
to import. A page
that loads its stylesheets itself imports `styles.css`. A look is named after the component it draws, `attachment-list`,
`attachment-viewer`, `media-player` or `media-compare` among them, and `contract.json` lists each with
its parts. They are drawn in cascade layers that come before the app's own classes, so a class passed
through `className`, and any rule of the app's for a part (`.orz-attachment-list-row`), wins over them
in every state. `orz({ unstyled: ["media-compare"] })` from `@orz/ui/vite` turns one off and leaves
what makes it work: the two pictures at one scale, the cut and the blend.

### Registering the renderers

```tsx
import { ContentRenderers } from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  attachmentCard,
  audioContent,
  htmlContent,
  imageContent,
  pdfContent,
  videoContent,
} from "@orz/ui-content/attachment";

const RENDERERS = [
  attachmentCard(),
  imageContent(),
  htmlContent(),
  pdfContent(),
  videoContent(),
  audioContent(),
  mermaidContent,
  markdownContent(),
  patchContent,
  codeContent,
];

<ContentRenderers renderers={RENDERERS}>
  <AttachmentViewerProvider viewHref={viewHref} group={group}>
    <App />
  </AttachmentViewerProvider>
</ContentRenderers>;
```

The order matters, because the first renderer that accepts a source draws it:

- **`attachmentCard` first**, so a text file or a mail message embedded in a document is framed
  before anything draws it. It hands the file on through `Next`, and the renderers after it draw
  the frame's body.
- **Images before text**, because an `.svg` is both, and it should be drawn as an image.
- **Markdown and diagrams before a renderer that takes every text file**, or that renderer would
  draw them as source.

| Renderer | Accepts | Placement | Draws |
|---|---|---|---|
| `attachmentCard({ maxBytes?, hardMaxBytes?, maxDepth? })` | text files that are not images, and mail messages | `document` | `DocumentCard` around `Next` |
| `imageContent()` | images with a `url` | both | `<img>`, its alt the source's `alt` or the file's name; in a document under a viewer, a link to the file whose plain click opens the viewer, named by the file where `alt` is empty, its place held where the source has `dimensions`; in the viewer, a zoomable canvas |
| `htmlContent({ src?, sandbox? })` | HTML with a `url` | both | `<iframe sandbox="allow-scripts">`, or the tokens `sandbox` gives for the file: filling the viewer's pane, or in an `attachmentCard` as tall as its cut and loaded lazily; Source shows the page's text through `Next`. In a document with no card around, `Next` |
| `pdfContent({ src? })` | PDF with a `url` | `viewer` | `<iframe>`, unsandboxed; on an iPhone or an iPad an `<embed>` of the bytes, with every page ([below](#pdfs-on-an-iphone)) |
| `videoContent()` | video with a `url` | both | `VideoPlayer`; in a document, under a `ContentHeader` with the file's icon, name, size, Download and, inside a provider, ⤢ |
| `audioContent()` | audio with a `url` | both | `AudioPlayer`; in a document, under a `ContentHeader` with the file's icon, name, size, Download and, inside a provider, ⤢ |

`htmlContent`, `pdfContent`, `videoContent` and `audioContent` fetch their frame or player the
first time they draw (see [Loading a renderer's component](#loading-a-renderers-component));
`attachmentCard` and `imageContent` are in the entry chunk, so a document's cards and pictures wait
for nothing.

A file with no `url` is never accepted by the binary renderers, and falls through to the
registry's fallback; every Download, the fallback's included, takes the file's `downloadUrl` where
it has one. In an `attachmentCard` an HTML file is the page, whatever its size: the
browser streams it into the frame, which loads once it is scrolled near, and the card draws no bar
under it. Its text, behind Source, waits on the card's limits as text does (`ContentTextGate`).
With no card around, an HTML file in a document is its text; a PDF embed is the fallback's
download link.

**Add `allow-same-origin` to the HTML frame only for a file served from a site of its own.**
`allow-scripts` alone, the default, keeps the document on an opaque origin, with no cookies or
storage. Served from the app's origin, or a subdomain of the app's site, a same-origin file could
run scripts that call the app's API with the reader's cookies. An app that serves its files from a
separate site, where a page needs its own origin for storage, cookies and the files beside it,
gives the tokens per file, tied to the address the frame loads, in the viewer and in a card alike:

```tsx
// filesSiteUrl: the file's address on the separate site, or undefined where it has none.
htmlContent({
  src: (file) => filesSiteUrl(file) ?? file.url ?? "",
  sandbox: (file) =>
    filesSiteUrl(file) !== undefined
      ? "allow-scripts allow-same-origin"
      : "allow-scripts",
});
```

A file with `scriptsOff` is a page the app will not run the scripts of in place, and knows to have
some: its frame has an empty `sandbox`, whatever `sandbox` gives, and "Scripts in this page aren't
run." stands over it. "Open in new tab" goes where it did.

`sandboxedPage`, the page "Open in new tab" can show for a file that is only an object URL so far,
always frames it with `allow-scripts` alone: an object URL is on the app's own origin. The PDF frame
carries no sandbox because Chromium's PDF viewer refuses to run in a sandboxed frame, so serve PDFs
from a URL that cannot be mistaken for the app, under a type the server sets: a frame runs what is
sent as `text/html` as a page of that address, whatever the file is called.

#### PDFs on an iPhone

Safari on an iPhone or an iPad draws only a PDF's first page in an `<iframe>`, and all of them in an
`<embed>`, which `pdfContent` uses there. An `<embed>` runs what is sent as `text/html` as a page too,
so it only gets what is sure to be a PDF:

- **An address `src` gives** goes into it as it is. By naming one the app answers for its type: the
  server has to send `application/pdf` with `X-Content-Type-Options: nosniff`, never the type whoever
  uploaded the file gave it.
- **Without `src`** the file's `rawUrl`, else its `url`, is read, and the `<embed>` gets an object URL
  of the bytes, typed `application/pdf`. Bytes that do not begin as a PDF's never reach one.

The page's `Content-Security-Policy` has to let it in:

| Directive | Needs |
|---|---|
| `object-src` | the origin `src` gives, and any it redirects to; without `src`, `blob:`. `'none'` keeps the `<embed>` out |
| `connect-src` | without `src`, the origin the file is read from, and `blob:` for a file the app holds itself |

Where the policy says no, the file cannot be read, or it is no PDF, the frame is drawn as everywhere
else, with the first page. Of an object URL such a frame draws nothing, so there the viewer says that
the PDF can't be shown, and Download stays in its title bar. No other browser reads the file or uses an `<embed>`.
`isTouchWebKit()` of `@orz/ui/lib/platform` is what tells such a browser, for an app that draws a PDF
itself. In a dialog it also has to keep `touchmove` and `wheel` over the `<embed>` from bubbling to the
document, as `pdfContent` does: the dialog's scroll lock refuses them there, and the pages stay where they are.

A video or audio file the browser cannot play (an `.avi`, a `.wma`) falls through to the renderers
after `videoContent`/`audioContent`, usually the download link, with "This browser can't play this
file." under it.

### Images in a document

An `<img>` takes no room until its picture arrives, and then pushes away whatever the reader had
got to. Where the app knows how large an image is, it says so in the source, and the document
holds the image's place from the first frame, a server-rendered one included:

```ts
{ kind: "file", name: "settings.png", url: "/files/42/view", dimensions: { width: 1280, height: 800 } }
```

- `dimensions` is the natural size, what `naturalWidth` and `naturalHeight` read once the image is
  loaded, so a photo's is turned as its EXIF orientation says. An app that reads the size from the
  file at upload has it; a list of files may carry it beside `size`.
- The image loads once the reader scrolls near (`loading="lazy"`), its place under a skeleton that
  fades in after half a second. While the file is `pending` the place is held too, and nothing
  loads.
- Loaded, the image is drawn at its own size. Where `dimensions` was wrong the text below moves
  once, and the image is never drawn out of shape.
- One that fails keeps its place, framed, around the browser's broken picture and the `alt`.
- Without `dimensions` nothing is held and the image loads at once. It is not left to load lazily:
  one that waited for a reader scrolling up to it would only then take its room, and move the line
  they were reading.

`imageContent` does this, and so do `@orz/ui-markdown`'s `markdownEmbeds`, for a picture inside a
link too, and `imagePairs`. `ImagePlace` is the place on its own, for a renderer that draws an
`<img>` itself:

```tsx
import { ImagePlace } from "@orz/ui-content/attachment";

<ImagePlace src={file.url} dimensions={file.dimensions} alt={file.name}>
  {(image) => <img {...image} src={file.url} alt={file.name} />}
</ImagePlace>;
```

It hands the `<img>` its `width`, `height`, `loading` and the listeners that see it arrive, and
nothing where `dimensions` is undefined. With `src` undefined it holds the place for an image there
is no address for yet.

### Video and audio players

`VideoPlayer` and `AudioPlayer` are the players the renderers draw, for use on their own: a native
`<video>`/`<audio>` without native controls, an optional `header` above, and `MediaControls` from
`@orz/ui` underneath.

```tsx
import { VideoPlayer } from "@orz/ui-content/attachment";

<VideoPlayer
  src={url}
  title="clip.webm"
  header={<MyHeader />}
  onError={() => setUnplayable(true)}
/>;
```

- Props: `src`, `title` (the accessible name and the frame's `title`), `header`, `autoPlay`,
  `loop`, `speed` (the initial speed) and `className`. The video preloads metadata only.
- `onError` is called when the element cannot load or decode `src`, and the player then draws
  nothing; without it, the player says "This browser can't play this file." in place of the
  picture (for audio, the bar).
- A video is as wide as its place, and the player no taller than 85% of the screen (`85svh`): one held
  upright gives way at its sides, and its bar is in sight with it. A `max-height` of the app's own in
  `className` takes its place.
- A video adds picture-in-picture and fullscreen where the document offers them. Fullscreen takes
  the whole frame, so the bar stays.
- Keys, anywhere in the frame unless the focused control uses the key itself (a slider its arrows,
  a button Space): Space or `k` plays and pauses, ← → seek 5 s, `0`–`9` jump to tenths of the
  duration, `m` mutes, `f` toggles fullscreen. A handled key is `preventDefault()`ed, so inside the
  viewer an arrow key on the focused picture seeks rather than paging.

`attachmentCard`:

- past the depth limit (`maxDepth`, else the provider's `maxDepth`, else 1, counted as
  `markdownContent` counts it) it draws an `AttachmentLink` chip instead of a frame, so a document
  inside a card shows its own documents as links;
- an HTML page or a mail message it hands to the renderer whatever its size: the page shows in its
  frame, a message has its renderer's limit, and only the text their Source shows waits, in a
  `ContentTextGate` by this card's `maxBytes` and `hardMaxBytes`;
- over `maxBytes` (default `TEXT_PREVIEW_MAX_BYTES`, 1 MiB) it draws the frame with "Large files
  aren't previewed automatically." and a Preview anyway button, then the body once asked (a patch
  is not asked about); over `hardMaxBytes` (default `TEXT_PREVIEW_HARD_MAX_BYTES`, 10 MiB) it draws
  the frame with a note and no body. A text file of unknown size waits too, with "Files of unknown
  size aren't previewed automatically." and the same Preview anyway, since nothing says it is
  small; once asked it draws, with no expand button, as the viewer would not open it;
- for a `pending` file it draws the frame with the name and the download its address gives, and no
  size or expand button, around the renderer `Next` reaches, which draws the wait;
- otherwise it draws the frame with the size, a download button and, inside a provider, an expand
  button that opens the viewer on the text without asking again, whatever the viewer's
  `textPreviewMaxBytes` (its `textPreviewHardMaxBytes` still refuses), and in the view the body
  shows. A page's or a message's text is passed on unasked only when the card showed it, through a
  gate the reader answered. Loading and load errors are
  drawn by the renderer `Next` reaches, which may also put controls in the frame's title bar
  (`useContentTitleBar`) and lend it the text to copy (`ContentTitleBarCopy`); Copy is then the
  header's last command. A file the renderer draws line for line names its line count on the bar
  that shows the rest in place.

A card's name is a link to `useViewHref(file)` where that gives an address. A plain click on it
opens the viewer, as ⤢ does, once the viewer can show the file: on a card that waits to be asked
too, where the viewer weighs the file by its own limits. A modified or middle click follows the
link.

### The viewer

```ts
<AttachmentViewerProvider
  viewHref={(file) => string | undefined}   // where a browser tab shows the file
  group={(file) => ({ items, index }) | null} // the set paging covers when one file is opened
  textPreviewMaxBytes={1024 * 1024}          // text above this waits for "Preview anyway"
  textPreviewHardMaxBytes={10 * 1024 * 1024} // text above this never previews
  imageLook={{ background, smoothing }}      // controlled image look; default: held in memory
  onImageLookChange={(look) => void}
  state={{ items, index } | { compare, index, solo? } | null} // controlled; default: held by the provider
  onStateChange={(state) => void}            // each opening below it, each page, and null to close
>

useAttachmentViewer(): { open(items, index), show(file, { previewAnyway }?), openCompare(pairs, index, { solo }?) } | null // null outside a provider
useViewerCompare(pair, anchor): ((solo?) => void) | null | undefined // a comparison's onOpen, paging the provider's comparisons, opening on the side shown alone
useCanPreview(file): boolean   // whether a plain click should open the viewer; never when pending
useViewHref(file): string      // viewHref(file) ?? file.url ?? ""; file.url ?? "" when pending
<AttachmentViewerScope wrap={(children) => ReactNode}> // takes a provider into the viewer opened from below it
useStoredImageLook(storageKey): [ImageLook, (look: ImageLook) => void]
```

One provider owns one dialog, and everything below it opens that one. A nested provider shadows
the outer one, so a surface can page through its own set.

- **`viewHref`** is for an app that serves a separate inline-view URL beside the download URL.
  Anchors, the HTML and PDF frames and "Open in new tab" use it; Download uses the file's
  `downloadUrl`, else its `url`. When it returns undefined, "Open in new tab" is left out. A file
  whose `url` is an object URL is framed from that, and `viewHref` says only where a tab shows it.
- **`group`** lets a click on one file page through the set it belongs to, positioned on it. A file
  it returns null for opens alone. Find the file by its `key` where it has one: the copy a document
  holds may come from another address than the list's. The viewer takes two files with one `key`
  for the same file, which keeps a card's agreed preview when `group` hands back its own copy.
- **`useViewerCompare`** puts a comparison drawn below the provider in the provider's set, and
  returns its `onOpen`: a click opens the viewer on it, paging through every comparison in the set
  in document order, whichever component drew it (`imagePairs`, `MermaidCompare`, an app's own
  `MediaCompare`). `anchor` is an element of the comparison, which places it in that order; the
  order is read at the click, so a comparison that mounted late or left the page is placed right.
  It returns undefined outside a provider, and null while `pair` is, as while a side's size is not
  known: `MediaCompare` then draws a side whose size it knows as the button it will be, disabled, so
  no box is swapped for another when the pictures come. A pair whose sizes the app knew ahead opens
  before its pictures arrive, and an image that turns out another size is drawn at its own.
  A nested provider's comparisons are a set of their own, and so are those of a document drawn in
  the viewer, which page among themselves.
- **`state`** and **`onStateChange`** hand what the viewer shows to the app, so that it can live in
  the app's history: Back closes the viewer, and the URL can name the file. Controlled, the
  provider shows `state` alone (`null` is closed) and passes every opening below it, every page and
  every close to `onStateChange`, a second close before the app has answered the first included;
  the app pushes, replaces or steps back as its router does. Without `state` the provider holds it
  and still reports each change.
- **`AttachmentViewerScope`** is for a provider that stands between the viewer's and what opens it,
  around one comment's text, say: the viewer draws where its own provider stands, so it would
  not see that one. The provider renders its children in the scope, with a `wrap` that renders
  the provider again, and what is opened from below is drawn in it, following each new `wrap`
  while it is open. It covers every item `open` was given, and the file `show` was given but not
  the others `group` pages through. `MermaidImageProvider` does this by itself.
- **`useCanPreview`** is true when some registered renderer accepts the file in `"viewer"`
  placement and, for a text file, its size is known. A text file over `textPreviewMaxBytes` opens
  on "Large files aren't previewed automatically." with Preview anyway, which holds until the
  viewer pages away. `show` and `open` take `AttachmentViewerOpenOptions` for the item they open
  on, held until the viewer pages away: `previewAnyway: true` says the reader has agreed already,
  as a card's expand does, and opens on the text, a renderer's own `ContentTextGate` passing too;
  `view` starts the item's renderer in that view, rendered or as written, as a card's or a block's
  ⤢ opens on what it shows. An app that holds `state` gets them as well. One over
  `textPreviewHardMaxBytes` opens on "This file is too large to
  preview.", with the title bar's Download. A patch is not asked about. HTML is not capped: the
  browser streams it into the frame rather than this tab drawing it as text. HTML that no frame
  takes (no `htmlContent`, or no `url`) reaches the text renderers, which apply their own cap. `attachmentCard` draws
  its expand button only when this holds.

The dialog's title bar is a block's header one step out: the marker, the name the block's
header gives it (a file's name, an inline item's title, else its tag, `text` when it has none, or
a comparison's title), then the item's own commands: what its renderer lends, Download for a file
with a `downloadUrl` or a `url`, Open in new tab where `viewHref` gives one, and Copy last. A rule
sets those off from the viewer's own, ‹ n / m › for a set (← and → page, wrapping), a maximize toggle that fills
the window and stays a modal, and the close button, all in one row. Its body is
`<Content placement="viewer">`, or a pane that says a file nothing can draw has no preview. The body sets `--orz-attachment-pane-height` (`75vh`, or the remaining
height when maximized or in a window too short for that); a renderer in `"viewer"` placement sizes to it, as in
`max-h-(--orz-attachment-pane-height)`. The title bar lends the renderer drawing the file a slot
after the name, through `ContentTitleBar`, for controls of its own and the text to copy; the
footer lends one after the file's type and size,
through `ContentStatusBar`, for what the renderer reports, kept whole while the type is cut. A body
whose root carries `data-content-flush` (a tree, a log, a hex dump, code, a PDF or HTML frame)
fills the dialog to its sides and up to the title bar, over a rule to the footer; it never scrolls,
the view does, and the height it hands down leaves the rule out. Opening, the dialog takes the
focus itself rather than give it to a search the renderer put in the title bar.
`AttachmentViewer` is the same dialog on its own, for an app that holds `{ items, index } | null`
itself and has nothing below a provider to open it, and takes the same `imageLook` props.

Under the body, the footer reports what is shown, cut to fit, then what the renderer reports.
What can be done with an item is in the title bar; only a comparison, whose two sides the title
bar has no room to tell apart, keeps its per-side actions on the footer's right:

| Shown | Left | Right |
|---|---|---|
| a file | its type and size | |
| inline text | its `lang` and `type` (`InlineSource.type`, such as a diagram's) | |
| two images | the new side's type, and both sizes | each side's download |
| two drawn sides | the new side's source's `lang` and `type`, both types when they differ | each side's source to copy |

A row with nothing to say is not drawn. A drawn side carries the text it comes from as
`CompareItem.source`, and `ComparePair.footer` replaces the row. A side's Copy turns into a check
for a moment and is announced as Copied; a failure is a toast. The per-side actions are drawn as
text, and on touch each takes a hit area of the touch spacing.

An image in the viewer sits on a canvas. The wheel zooms about the pointer, as do a trackpad pinch
(ctrl+wheel, or Safari's gesture events) and a two-finger pinch on a phone; dragging pans once
zoomed; a mouse's click toggles between fit and actual pixels (or twice the fit, if that is deeper)
at the pointer, and so does a double tap of a finger or a pen, whose single tap does nothing. Zoom runs from fit, or 100% if that is smaller, to 8× natural pixels, and panning never
pulls an image edge inside the canvas. Restored, fit never enlarges an image; maximized, it fills
the window. Paging starts every image at fit; maximize keeps the zoom and the point at the centre.
Restored, the canvas asks for the image's height at its zoom, so zooming in grows the dialog up to
the pane's height before it pans, and the height tweens as it changes (not under
`prefers-reduced-motion`). While the pointer is on the zoom controls or ‹ ›, the canvas keeps the
height it had when the pointer arrived, so the controls do not slide out from under it; it lets go
once the pointer has gone `POINTER_HOLD_DISTANCE` px from them (`@orz/ui/hooks/use-pointer-hold`),
or, off them, at once on a key, a press or a wheel. A menu the title bar opens counts with them while
it is open, so the pointer can rest on its items; a choice there, which closes it, lets go at once.

In the title bar, − and + step the zoom, going into the bar's `⋯` first when it is short of room
(pinch zooms on a phone), and the readout opens a menu, a submenu once it is in the `⋯` too: Fit (key `0`), 100% (key `1`), a black or checkerboard background, and smooth or
pixelated scaling. `+` `-` `0` `1` work from the keyboard; with Ctrl/⌘ they stay the browser's page
zoom. Black fills the canvas; the checkerboard sits under the image only, so an opaque image looks
the same and a transparent one shows where it ends. Pixelated applies only above 100%. An image that
fails to load is a plain `<img>`, with no controls.

The background and scaling (`ImageLook`, default checkerboard and smooth) are the viewer's, not
the image's, so paging and reopening keep them. Without `imageLook` the viewer holds them in memory
until the page reloads. `useStoredImageLook(storageKey)` keeps them in localStorage and follows
other tabs; hand its pair to `imageLook` and `onImageLookChange`, and name the key after the app.

### Links, lists, cards and icons

- **`<AttachmentLink file boxed? action? className?>`** is an inline link wearing the file's type icon. It is
  a real anchor to `useViewHref(file)`, so copy-link and middle-click work; a plain left click on a
  file `useCanPreview` accepts opens the viewer. With no address, such a file is a button that
  opens the viewer, so the keyboard reaches it. `boxed` draws it as a bordered chip. It is a
  `LinkChip` from `@orz/ui/components/link-chip`, which also exports the chip's classes. A file
  marked `deleted` is a `DeletedAttachmentMark`, named by the file rather than by `children`. A
  `pending` one is the same chip, a link to its `url` that a plain click leaves to the browser.
  `action` stands at its end, a control apart from the link, as a `LinkChip`'s does:
  **`<AttachmentLinkDownload file>`** saves the file from its `downloadUrl`, else its `url`, and draws
  nothing for one with neither.
- **`<AttachmentList items actions? listActions? selectable? selectionActions? title? id?
  variant? open? defaultOpen? onOpenChange? fold? thumbnails? className?>`** lists files
  (`FileSource` plus a `key` and an optional ISO `createdAt`) with their icon, size, time and a
  download button, to the file's `downloadUrl`, else its `url`. `actions(item)` draws the app's
  own controls at the end of a row, such as a delete button, and `listActions(items)` its controls
  on every file at the end of the header, such as a Download all. A `selectable` list heads its
  rows with a `SelectionBar`; while any file is selected, `selectionActions(selected)` takes the
  place of `listActions`. Both return toolbar
  parts such as `ToolbarButton` themselves, in no element of their own, so a narrow header can
  move them into its ⋯. A list of eight or more rows keeps its newest five and folds the rest
  behind a toggle; `fold={false}` keeps them all, for a list whose order is the point.
  `thumbnails` draws each image that has a `url` as a thumbnail under the rows instead of as a
  row. A plain click on a row or a thumbnail opens the viewer on the whole list, in its own order;
  a row with no address that the viewer can draw is a button that opens it. An empty list renders
  nothing. `variant="card"` draws the list as a `Card` for the page's ground rather than a frame
  in a surface's flow, closed until opened (`open`, `defaultOpen`, `onOpenChange`): its header
  line names the files, the whole header but `listActions` opens and closes it, and open it lists
  every file, folding none. Short of room, the header keeps the start of the names before the
  words of its actions: give those words a `ToolbarLabel`, and they hide first, under any
  pointer, each command keeping them as its name. It opens when the page's address names its `id`, at first or on a
  `hashchange`, and when a link to it on the page is followed again. Closing it clears the
  selection.
- **`<DeletedAttachmentMark name className?>`** is what a document shows for a link or embed of a
  deleted file: the name struck through, with the word "deleted". `@orz/ui-markdown`'s
  `attachmentLinks` and `markdownEmbeds` draw it for a file their resolver marks `deleted`.
- **`<MissingAttachmentMark name className?>`** is the same box for a file that does not exist: a
  questioned file, the name as written, and "not found". The markdown plugins draw it when the app's
  `useSource` answers `null`.
- **`<PendingAttachmentMark file link? className?>`** is a picture the app is still looking up, its
  size not known: a muted chip with the file's icon and name, linking to its `url`, that fades in only once the wait
  is long enough to notice. `link={false}` draws it as a `span`, for a picture already inside a
  link.
- **`<DocumentCard name icon? meta? headerActions? titleBarFor? href? downloadUrl? onExpand?
  onOpenName? lines? wait?>`** is the frame `attachmentCard` draws, for anything else that wants it: a
  `ContentHeader` with the name, a muted note, then the renderer's lent controls, extra actions,
  Download, ⤢ ("Open in the viewer") and Copy, in that order, around a body cut as every long
  block is. With `href` the name is a link to it, and ⤢ the same link; a plain click on either
  calls `onExpand`, and any other click is the browser's. Without `href` the name is plain text.
  The cut's bar reads **Show all in the viewer** and calls `onExpand`, as ⤢ and the name do, with
  `{ view }`, the view the body reports (`useContentView`), for the viewer to open on; without it
  the card draws
  no ⤢, and the bar shows the rest in place, naming the body's `lines` when it is given them.
  `onOpenName` opens from the name alone, for a card with nothing drawn to show bigger. `wait`
  says what is coming, a body that will be cut (`"cut"`) or a `"view"` as tall as the cut: while
  the body is a `ContentLoading`, the card is as tall as it will be with that.
  `headerActions` are toolbar parts themselves (`ToolbarButton`, `ToolbarItem`), wrapped in
  nothing, so they go into the header's `⋯` with the card's own; a small piece that never moves,
  such as a version's badge, may stand as it is. With `titleBarFor`, it lends a slot in the header
  to the renderer drawing that source, for its controls and the text to copy. The body keeps a
  padding, except around a renderer whose root carries `data-content-flush`, a view that fills the
  card edge to edge, as `@orz/ui-code`'s files do; the viewer's body takes such a view to its edges
  too.
- **`<ContentFrame>`**, **`<ContentHeader icon name? mono? lang? meta?>`** and
  **`<ContentCollapse collapse onOpen? lines?>`** with **`<ContentCollapseBody>`** are the parts
  every block in a document is built from: the edge, the strip that names a block (its icon in the
  module marker, then its controls), and the cut. The header is an `xs` `Toolbar` named by the
  name, which keeps its first `TITLE_KEEP_CHARS` characters while the controls, toolbar parts
  themselves, give way and go into its `⋯`; a name that is a link or a button is wrapped in
  `ToolbarFocusable`, so the arrow keys reach it. The name is set in monospace and carries its
  whole value in `title`; `mono={false}` sets an author's own words in the body face. A `lang`
  stands in, muted, for a name the block does not have. `ContentCollapse` holds whether a block is cut,
  for the header and the body inside it; the body cuts at 20 lines' height (or half the screen)
  and fades above a **Show all** bar, which calls `onOpen` or, without it or inside the viewer,
  draws the rest in place. `collapse` is `true` for a length known up front, `"measure"` to cut
  once the body proves taller than one and a half times the cut. Find in page expands a cut body in
  place, by `hidden="until-found"` on the box around it, which is drawn all the same: a rule of
  yours for `[hidden]` that hides it with `!important` turns that off. A view inside reads
  **`useContentCollapse()`**: `cut`, whether it is cut now, for a view that scrolls down to leave
  that to the page; `expanded`, for one that virtualizes against its own box to pick that box;
  `shows(top, bottom)`, whether what stands there in the window shows whole, clear of the fade; and
  `expand()`, which lifts the cut in place, to take the reader to what does not. `DocumentCard` and
  `@orz/ui-code`'s `FenceFrame` are these parts put together.
- **`ContentName`** is a block's name, and **`ContentSourceToggle`**, **`ContentDownload`**,
  **`ContentOpen`** and **`ContentCopy`** the commands its header carries, in that order after its
  view's own, an app's own standing between Source and Download. Each fixes its icon, its words,
  its place among the others and its look, and takes its size from the bar it stands in, so a
  block picks which it carries and nothing else. `ContentName href? onOpen?` is a link whose plain
  click calls `onOpen` where the block has an address, else plain text; `ContentSourceToggle on
  onToggle` switches between what the text draws and the text as written,
  held down while the text shows, and goes into the `⋯` after the view's own commands, Download
  and ⤢, and before Copy; `ContentDownload name href|text` saves the file, or text written
  into the document as one; `ContentOpen href? onOpen` opens the block in the viewer; `ContentCopy
  text` copies the text as written, and is the last to leave the bar. `useTextFileUrl(text)` is
  the address `ContentDownload` saves text from.
- **`<ContentTextGate file size? placement refuse?>`** holds back text past the auto-preview size
  until the reader asks for it, and past the hard limit for good, as a card and the viewer hold
  back a text file, for a renderer whose source view shows text the surface did not weigh: a
  page's, a message's. `size` is the bytes when they are known better than `file.size`, `refuse`
  draws the "too large" note whatever the size. In a card it is a line of the body, in the viewer
  a pane; the limits are the surface's (`attachmentCard`'s, the provider's).
- **`fileIcon(file)`** is the lucide icon for a file's kind: image, HTML, patch, diagram, log,
  JSON, prose, code, archive, audio, video, mail, else a generic file. **`iconForLang(lang)`** is
  the same table read by a fence's tag, untagged text being plain text, and **`iconFor({ file,
  inline, pair })`** the marker for whatever the viewer shows.

`@orz/ui-markdown`'s `attachmentLinks` plugin draws markdown links to files as `AttachmentLink`s.

## Comparisons

`MediaCompare`, from `@orz/ui-content/compare`, sets two versions of a picture against each other:
side by side, by swipe, by onion skin or by difference. It is a block as any other, a
`ContentFrame` under a `ContentHeader`. `icon` is its marker, an image's by default; `title` its
name, set in monospace unless `mono={false}`, and "Comparison" where nothing names it, as the viewer
calls an untitled pair. The modes stand on the header and, short of room, fold to a dropdown of
the chosen one, then go into its `⋯`. Each side's label is a toggle showing that side alone, in
any mode, until it is pressed again or a mode is chosen (`solo`, `onSoloChange`). A side's `size`
lays it out, and with both sides' each box has its height before its picture has come, a plain
`<img>` included, and the overlay modes can be chosen; `loading` draws a skeleton in the box
meanwhile, and one that failed keeps the box its `size` gave it. In a row, a table's cell or any box as
wide as its content, a comparison is as wide as the two side by side where there is room, and as narrow
as it must be where there is not; `fullWidth` is what a side counts for there when `size` is of a narrower
drawing of it. `className` goes on the root, which places it. `actions` are
the comparison's own commands after the modes, and `onOpen` adds ⤢ and makes each side's picture
open the viewer, on the side shown alone if there is one. `CompareModeProvider` switches every
comparison below it together.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-content` | `Content`, `ContentRenderers`, `ContentFallback`, the `useContent…` hooks, `ContentTitleBar`, `useContentTitleBar`, `ContentStatusBar`, `useContentStatusBar`, `useContentView`, `useSourceText`, the file-kind predicates, `formatSize`, `textPreviewGate` and its limits, types |
| `@orz/ui-content/attachment` | the attachment renderers, viewer, `AttachmentViewerScope`, links, cards and icons, the parts a block in a document is built from, `ImagePlace` for a renderer that draws an image, and `ZoomCanvas` for one that zooms in the viewer |
| `@orz/ui-content/compare` | `MediaCompare`, its labels, mode control and swipe handle, `CompareModeProvider`, `useCompareMode` |
| `@orz/ui-content/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-content/css/<name>` | `all.css`, `attachment-link.base.css`, `attachment-link.css`, `attachment-list.base.css`, `attachment-list.css`, `attachment-mark.base.css`, `attachment-mark.css`, `attachment-viewer.base.css`, `attachment-viewer.css`, `content-collapse.base.css`, `content-collapse.css`, `content-frame.base.css`, `content-frame.css`, `content-text-gate.base.css`, `content-text-gate.css`, `content.base.css`, `content.css`, `document-card.base.css`, `document-card.css`, `image-place.base.css`, `image-place.css`, `media-compare.base.css`, `media-compare.css`, `media-player.base.css`, `media-player.css`, `properties.css`, `zoom-canvas.base.css`, `zoom-canvas.css` |
| `@orz/ui-content/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-content/styles.css` | every look of the package, for a page that loads its stylesheets itself |
