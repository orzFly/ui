# @orz/ui-markdown

GitHub-style markdown on [react-markdown](https://www.npmjs.com/package/react-markdown), extended by
markdown plugins. Code blocks and embedded files are drawn through
`@orz/ui-content`'s registry, so markdown reaches code, diagrams and other
documents without importing any of them.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-markdown @orz/query @orz/themes @orz/ui @orz/ui-content lucide-react radix-ui \
  react react-dom sonner
```
<!-- /generated -->

`@orz/ui-content` is a peer dependency so that the app, this package and every other content package
share one registry. `@orz/ui` provides the Retry button and the theme tokens the look paints with.

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

`<Markdown>` brings its typography with it, the `markdown` look, so there is no stylesheet of this
package's to import. A page
that loads its stylesheets itself imports `styles.css`. `orz({ unstyled: ["markdown"] })` from
`@orz/ui/vite` turns the look off, and what keeps a wide table, picture or code block inside its
column stays. The parts it draws are in `contract.json`, and `@orz/ui-markdown/names` gives their
classes to a selector written in JS.

The rules for a tag (`h2`, `table`, `code`) weigh less than one class and sit in `orz.base`, the
first layer a component draws in, so any class beats them. An `@orz/ui` component a plugin puts in
a document looks as it does anywhere else; one of the app's own keeps every value its classes set,
and takes the document's for what they leave out, a margin or a link's underline.

## `<Markdown>`

```tsx
import { Markdown } from "@orz/ui-markdown";

<Markdown>{source}</Markdown>
<Markdown plugins={plugins} className="text-sm" ref={rootRef}>{source}</Markdown>
<Markdown headingLevel={2}>{source}</Markdown>
<Markdown breaks>{comment}</Markdown>
```

The fixed chain is: GFM; links whose protocol react-markdown refuses, drawn as their source text;
YAML and TOML frontmatter as a two-column table; raw HTML escaped to its source except
`<details>`/`<summary>` folds; a task's box named by its line. Plugins append to it and cannot remove any of it. A consumer who needs
a different chain composes react-markdown with the `lib/*` pieces below.

`headingLevel` is the level a `#` heading is drawn at, 1 by default; every deeper heading moves down
with it, stopping at `h6`, and the styles follow the tag drawn. A `<Markdown>` inside another, as an
embedded file is, starts a level below its host's `#`, so the page keeps one outline.

`breaks` draws a single newline inside a paragraph as a line break, as GitHub does in a comment,
rather than as a space; a hard break (two trailing spaces, or a backslash) is one either way, and
code is left alone. A file embedded in such a text keeps its newlines spaces. Where a soft break
follows a block embed, `markdownEmbeds` drops it: the embed already ends its line. An image pair may
still run across lines.

A task list's box and the words after it share a `<label>`, so the box is named by them, whether it is
the document's own, which takes no press, or an `input` a plugin draws in its place. The lists under it
are outside, and so is a picture, which may be drawn as a block; a task that is a picture alone is named
by its alt.

A `<pre>` holding one `<code>` is a code block. It renders inside the `markdown-fence` part, a
`<div>` that carries the `<pre>`'s classes and, under `rehypeSourceLines`, its `data-loc` stamp plus
`data-loc-content-start`, the line the code starts on. Inside, the block is
`<Content source={{ kind: "inline", text, lang, title, collapse }} placement="document">`: whichever
renderer is registered draws it, and with none it is a plain `<pre><code>`. `title` is the filename
the info string names after the language, read by `fenceTitle`: ```` ```yaml compose.yaml ```` or
```` ```yaml title="compose.yaml" ````, while a first word holding `=` or opening on `{` names
none. `collapse` is the `collapseLongFences` prop, on by default; off, a renderer keeps every long
block whole, as a review that annotates lines needs. A document embedded in another follows its
host's. Registering `@orz/ui-code`'s `codeContent` highlights every fence, in a frame with Copy:

```tsx
import { codeContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";

const RENDERERS = [codeContent];

<ContentRenderers renderers={RENDERERS}>
  <Markdown>{source}</Markdown>
</ContentRenderers>;
```

A renderer for one language, such as `@orz/ui-mermaid`'s `mermaidContent`, goes ahead of it in the
list.

**Keep `plugins` stable**: a module constant, or a `useMemo`. A fresh array, or a fresh plugin object
in it, makes react-markdown reparse the document. React keeps each element mounted as long as the
wrappers its tag goes through are the same functions in the same order, so a plugin whose passes
follow the app's data keeps its `components` and `fence` at module scope, or memoised apart, and
rebuilds only its passes. A new wrapper remounts every element of its tag, which collapses a live
text selection inside it. With the same text, plugins and class, `<Markdown>` does not render again
at all: react-markdown keeps no parse cache.

## Writing a plugin

```ts
type MarkdownPlugin = {
  name: string;
  inherited?: boolean; // false: a document embedded in this one is drawn without it
  remarkPlugins?: PluggableList; // after the fixed syntax chain
  rehypePlugins?: PluggableList; // after rehypeDetails and rehypeHeadingLevels, before the labels
  finalRehypePlugins?: PluggableList; // after every plugin's rehypePlugins
  components?: { [Tag]?: ComponentType<ElementProps<Tag> & { Next }> }; // any tag but pre
  fence?: ComponentType<FenceProps & { Next: ComponentType<FenceProps> }>;
};
```

The first plugin in the list is outermost: its wrapper renders first, and its `Next` renders the
element the way the plugins after it would. The bottom of every element chain is the plain element;
the bottom of the fence chain is the registry. A heading reaches the wrapper for the level it is
drawn at, after `headingLevel` has moved it.

A pass that marks where an element is drawn, as `markdownEmbeds` marks whether an image's parent has
room for a block, goes in `finalRehypePlugins`: in `rehypePlugins`, a pass of a plugin listed after
it could still add the element or move it.

```tsx
import { rehypeSourceLines } from "@orz/ui-markdown/lib/rehype-source-lines";

const anchors: MarkdownPlugin = {
  name: "anchors",
  rehypePlugins: [rehypeSourceLines],
  components: {
    h2: ({ Next, ...props }) => (
      <a href={`#${slugOf(props.children)}`}>
        <Next {...props} />
      </a>
    ),
  },
  // FenceProps: { code, lang, meta, loc }; lang is the info string's first word as written,
  // meta the rest of it.
  fence: ({ Next, ...props }) =>
    props.lang === "todo" ? <TodoList text={props.code} /> : <Next {...props} />,
};

const PLUGINS = [anchors];
```

Element wrappers receive react-markdown's props, including the hast `node`; pass them on to `Next`.

A document embedded in another (see below) is drawn with its host's plugins. Mark a plugin
`inherited: false` when it belongs to the host document alone, as a pass over its own source lines
does; changing such a plugin leaves the embedded documents alone.

## Embeds and markdown files

```tsx
import { codeContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import { attachmentCard } from "@orz/ui-content/attachment";
import {
  attachmentLinks,
  type FileResolver,
  imagePairs,
  Markdown,
  markdownContent,
  markdownEmbeds,
} from "@orz/ui-markdown";

const RENDERERS = [attachmentCard(), markdownContent(), codeContent];

// One resolver for the three file plugins.
const files: FileResolver = {
  // What the address alone says, synchronously: which file, by its name.
  resolve: (href) => sourceOfAddress(href),
  // What the app knows now, read from its query cache.
  useSource(href, source) {
    const query = useFileQuery(href);
    if (query.isPending) return undefined; // still looking
    if (query.isError) return source; // drawn as the address says
    return query.data; // the file, or null when there is no such file
  },
};

function Doc({ source }: { source: string }) {
  const plugins = useMemo(
    () => [imagePairs(files), markdownEmbeds(files), attachmentLinks(files)],
    [],
  );
  return <Markdown plugins={plugins}>{source}</Markdown>;
}

<ContentRenderers renderers={RENDERERS}>
  <Doc source={"See the plan:\n\n![plan](files/plan.md)"} />
</ContentRenderers>;
```

- **`markdownEmbeds({ resolve, useSource?, action? })`.** `resolve(href)` turns an image address into a
  `ContentSource`, or null to leave the `<img>` alone. It must be synchronous and pure. An image
  whose source some registered renderer accepts is drawn by it, keeping the `<img>`'s class. A file
  no renderer accepts is an `AttachmentLink`, or inside a link the same chip with no link of its
  own, unless it is an image, which stays the `<img>`: an `<img>` of a PDF is a broken picture. A
  paragraph carrying a block embed becomes a `<div>`, the `markdown-paragraph` part, decided from
  the markdown, `resolve` and the renderers' `accepts`, never from loaded data, so it cannot flip
  when the text arrives. A file drawn as a block where the markdown holds only text (in emphasis, a heading or a
  link) is an `AttachmentLink`, and inside a link the same chip with no link of its own. An image
  file inside a link is a plain `<img>` of the file it resolves to, so a click on it goes where
  the link does. Links are not touched. The image's alt goes to the renderer as the
  source's `alt`, so a picture keeps the author's words, an empty alt included, except where the
  picture is all a link holds: a link needs a name, and the file's gives it one.
  A picture whose source has `dimensions` holds its place until it arrives and loads once scrolled
  near, inside a link as well; `@orz/ui-content`'s README says how ("Images in a document").
  `useSource(href, source)` is what the app knows of the file now, called as a hook by the element
  that draws the address, always the same hooks, and only for an address `resolve` turned into a
  source. `undefined` says the app is still looking: the file goes to the renderers marked
  `pending`, so a card draws its frame by the address's name over `ContentLoading` and a picture
  is a `PendingAttachmentMark`, or its place where `resolve` gave its `dimensions`, neither loading
  anything. `null` says there is no such file, a
  `MissingAttachmentMark`; a file marked `deleted` is a `DeletedAttachmentMark`; any other source
  is drawn as it is, its address, name and size included. Return `source` itself when the lookup
  fails or has nothing to add. The paragraph is still laid out by `resolve` alone: an answer that
  would put a block where the address said a picture is drawn as an `AttachmentLink` instead.
  Without `useSource`, `resolve`'s source is drawn as it is.
- **`markdownContent({ plugins?, maxDepth? })`** accepts files typed `text/markdown`, or named
  `*.md`/`*.markdown` and typed nothing more than plain text (`isMarkdownFile`), in either
  placement: a PDF named `notes.md` is no markdown. It draws `ContentLoading` while loading, the message and a
  Retry button on failure, and the document once loaded, with the plugins of the enclosing
  `<Markdown>` but those marked `inherited: false` (else `options.plugins`) and its headings a level
  below that `<Markdown>`'s. In
  `"document"` placement, a document deeper than `maxDepth` (else the provider's `maxDepth`, else
  1) is a link: a document inside a document shows its own documents as links, which is what stops
  a document that embeds itself. A `"viewer"` placement is never limited. A Source toggle in the
  title bar a surface lends (the viewer, `attachmentCard`) swaps the rendered document for its
  source, drawn by the renderers after this one (`codeContent`) edge to edge, and the bar's Copy
  copies the markdown as written in either view. The surface's ⤢ opens the viewer on the view the
  card shows. A document over `MARKDOWN_RENDER_MAX_CHARS` (128K characters) opens as source, with
  "Too large to render automatically.", since rendering it would hold the tab for seconds; with no title bar lent, such a document is framed as a `DocumentCard`
  of its own, which carries Source and Copy.
- **`attachmentLinks({ resolve, useSource?, boxed?, action? })`** draws a link whose address `resolve` turns
  into a file as an `AttachmentLink` chip from `@orz/ui-content/attachment`, which opens the
  nearest `AttachmentViewerProvider`'s viewer on a plain click. Every other link goes on to the
  next plugin. It takes the same resolver as `markdownEmbeds`, so one object serves both:
  `[markdownEmbeds(files), attachmentLinks(files)]`. A file marked `deleted` is a
  `DeletedAttachmentMark` in either plugin, inline in its paragraph, rather than a link to nothing
  or a broken image. While `useSource` is still looking, the link is the chip it will be, but a
  plain click on it is the browser's, to the address `resolve` gave; `null` is a
  `MissingAttachmentMark`. `action(file)` is what stands at the end of a file's link, a control apart
  from it, such as `@orz/ui-content/attachment`'s download:
  `action: (file) => <AttachmentLinkDownload file={file} />`. `markdownEmbeds` takes it too, for the
  files it draws as links, so it goes in the one object both are given; it is asked while a lookup
  runs as well, and never for a file that is missing, deleted or inside a link of the document's own.
  Using the plugin means installing what `@orz/ui-content/attachment` needs (its
  README, "Attachments").
- **`imagePairs({ resolve?, useSource? })`** draws a paragraph, or a list item's opening line, that
  is exactly two images with `→` or `->` between them as one `MediaCompare` from
  `@orz/ui-content/compare`. Both have to be images: a pair that `resolve` turns into any other file
  on either side is left to `markdownEmbeds`, which draws each as it would alone, with the arrow
  between them. An address `resolve` leaves alone is taken for an image, and so, with a
  `useSource`, is a file whose name and type say nothing of its kind. Each side is tagged by its alt, or Before and After where the alt is
  empty or only the file's name. It takes the same resolver as `markdownEmbeds`: a resolved file is
  drawn from its `url` and named by its `name`, and one marked `deleted` is a side that failed.
  `useSource` is asked only about the sides `resolve` turned into a file: while it looks, the side
  is a `PendingAttachmentMark` and has not failed; `null` fails it with a `MissingAttachmentMark`,
  and a file that turns out to be no image is an `AttachmentLink` there, as `resolve` alone decides
  whether the paragraph is a pair.
  A side whose file has `dimensions` is laid out before its picture arrives, and with both sides'
  every mode can be chosen and the viewer opened from the first frame.
  The tags are read from the alts and `resolve`'s names alone, so they hold still when an answer
  comes. The paragraph becomes a `<div>`, the `markdown-paragraph` part, keeping its props. Within
  an `AttachmentViewerProvider`, a click on either picture opens the pair in the viewer through
  `useViewerCompare`, paging through every comparison below the provider in document order, other
  documents' and the app's own included. `markdownEmbeds` leaves a pair to it, in either order.
  `pairableImage({ resolve?, useSource? })` is the test it puts to each address, for an editor that
  marks pairs as they are written: `MarkdownEditor`'s `isImage` takes it.
- **`externalLinks({ origin? })`** opens a link to an http(s) address on another origin (the
  page's, by default) in a new tab, with `rel="noopener noreferrer"`; the look draws a ↗
  after it, except on an image link. Relative, same-origin, fragment and `mailto:` links are left
  alone. Pass `origin` when the page is rendered on a server: there is no page there, so every
  absolute http(s) address would count, a same-origin one included, and hydration would disagree.
  Put it after `attachmentLinks`, so file links are claimed first, and leave it out of the list to
  keep every link in this tab. `isExternalHref(href, origin?)` is the test it applies.

Register `markdownContent` ahead of any renderer that takes every text file, since the first renderer
that accepts wins. `react-markdown` refuses some URL schemes (`file:` among them), and an address it
refuses is drawn as source text before `resolve` sees it: use relative addresses or `https:`.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-markdown` | `Markdown`, `MarkdownPluginsContext`, `markdownEmbeds`, `attachmentLinks`, `externalLinks`, `isExternalHref`, `imagePairs`, `pairableImage`, `markdownContent`, `MARKDOWN_RENDER_MAX_CHARS`, `fenceTitle`, types (`MarkdownPlugin`, `FenceProps`, `ElementProps`, …) |
| `@orz/ui-markdown/lib/markdown-processor` | `MARKDOWN_SYNTAX_PLUGINS`, `MESSAGE_SYNTAX_PLUGINS`, `isSoftBreak`, `parseMarkdown` |
| `@orz/ui-markdown/lib/remark-frontmatter-table` | `remarkFrontmatterTable`, `frontmatterFields`, `FRONTMATTER_FLAVOURS`, node types |
| `@orz/ui-markdown/lib/remark-rejected-urls` | `remarkRejectedUrlsAsText` |
| `@orz/ui-markdown/lib/rehype-source-lines` | `rehypeSourceLines`, `SOURCE_LINE_ATTR`, `CODE_CONTENT_START_ATTR`, `parseSourceLoc` |
| `@orz/ui-markdown/lib/rehype-details` | `rehypeDetails` |
| `@orz/ui-markdown/lib/rehype-heading-levels` | `rehypeHeadingLevels`, `RehypeHeadingLevelsOptions` |
| `@orz/ui-markdown/lib/rehype-task-labels` | `rehypeTaskLabels` |
| `@orz/ui-markdown/lib/rehype-text-direction` | `rehypeTextDirection` |
| `@orz/ui-markdown/lib/rehype-image-pairs` | `rehypeImagePairs`, `imagePairOf`, `isPairImage`, `pairLabel`, `PAIR_ATTR`, `PAIR_BEFORE_SRC_ATTR`, `PAIR_BEFORE_ALT_ATTR`, `PAIR_BEFORE_AT_ATTR` |
| `@orz/ui-markdown/lib/fence-meta` | `fenceTitle` |
| `@orz/ui-markdown/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-markdown/css/<name>` | `all.css`, `markdown.base.css`, `markdown.css`, `properties.css` |
| `@orz/ui-markdown/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-markdown/styles.css` | every look of the package, for a page that loads its stylesheets itself |

The unified pieces are exported one by one so that code rebuilding the same tree outside React (an
index over the source, a diff) runs exactly the renderer's chain.
