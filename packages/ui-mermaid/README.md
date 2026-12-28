# @orz/ui-mermaid

Diagrams written in [Mermaid](https://mermaid.js.org)'s syntax, drawn by
[pele](https://pele.run) in the active `@orz/ui` theme. The package contributes a renderer to
`@orz/ui-content`'s registry, so a ```` ```mermaid ```` fence in `@orz/ui-markdown` and a `.mmd`
file in a viewer both become diagrams without importing this package from either.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-mermaid @orz/query @orz/themes @orz/ui @orz/ui-code @orz/ui-content @pierre/diffs \
  lucide-react radix-ui react react-dom sonner
```
<!-- /generated -->

`pele` is a regular dependency: installing this package is the whole setup.
`@orz/ui-content` is a peer dependency so that the app and every content package share one registry.

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

A diagram brings its own look with it, in cascade layers under the app's own utilities, so there is
no stylesheet of this package's to import. A page
that loads its stylesheets itself imports `styles.css`. The look, `mermaid`, gives
pele's colour variables the theme's tokens (see Theme). `orz({ unstyled: ["mermaid"] })` from
`@orz/ui/vite` turns it off: a diagram keeps the page's ink and grounds, takes pele's own colours for
data, and still shrinks to its column down to 75% of its natural width, then scrolls, and is never
enlarged. The parts it draws are
in `contract.json`, and `@orz/ui-mermaid/names` gives their classes to a selector written in JS.

## `mermaidContent`

```tsx
import { ContentRenderers } from "@orz/ui-content";
import { mermaidContent } from "@orz/ui-mermaid";

const RENDERERS = [mermaidContent, markdownContent(), codeContent];

<ContentRenderers renderers={RENDERERS}>{app}</ContentRenderers>;
```

It accepts inline sources whose `lang` is `mermaid` (any case), which is what a markdown fence
becomes, and files named `*.mmd` or `*.mermaid`, in either placement. Register it before any
renderer that takes every inline source, such as a code renderer, since the first renderer that
accepts wins.

The block sits in `@orz/ui-code`'s `FenceFrame`, headed from the first frame by the diagram's
marker and its name: an inline source's `title`, with a Download of the source beside it, else its
tag, `mermaid`. Copy ends the header; once the diagram is drawn, **Source** joins it, held down
while the source shows. The source shows until the first render lands, in place of a diagram that
does not parse (with a summary of the parser's message above it, and no Source), and
behind Source; a long one is cut behind Show all as other fences are, the drawn diagram never.
That source view is `Next`: the renderers registered after this one draw it, so it is highlighted
when a code renderer is registered and a plain `<pre><code>` when none is. A file is loaded once:
the source view gets its text as an inline source tagged `mermaid`. A file that fails to load
shows the message and a Retry button.

A file embedded in an embed card (`attachmentCard` from `@orz/ui-content/attachment`) puts Source
and Copy in the card's header and draws the diagram bare in the card's body, the card being its
one frame; its source view fills the card edge to edge.

A diagram that its column, a block's or a card's, would shrink below 75% is laid out again within
the column's width instead of scrolling: its labels wrap, its spacing closes up, and a
left-to-right flowchart in a narrow column turns top to bottom. The width is taken in 40px steps,
so a few pixels' change lays nothing out again. What still does not fit shrinks to 75%,
then scrolls, within the block: in a grid whose column is `auto`, a table's cell or a row, a block is
never wider than the room it finds, and there it is as wide as its diagram as written. The viewer and
a comparison draw a diagram as its author wrote it.

Within an `AttachmentViewerProvider`, the block's header also has **Open in the viewer**, which
opens its source in the viewer as an inline source named by its `title`, else its tag, showing the
drawing or the source as the block does; a card's ⤢ does the same for a file. There this
renderer draws the diagram alone in `ZoomCanvas`, zoomed and panned as an image is and redrawn as
vectors at every zoom, with the zoom, Source and Copy in the viewer's title bar; Source swaps the
drawing for its source, edge to edge, and the zoom goes with it. A diagram file opened in the
viewer is drawn the same way. One that does not parse is the parser's message above its source
view. The viewer's footer names the diagram's type, the keyword its source opens with
(`flowchart`, `sequenceDiagram`).

## `MermaidBlock`

For a surface that draws a diagram outside the registry:

```tsx
import { MermaidBlock } from "@orz/ui-mermaid";

<MermaidBlock source={text} />
<MermaidBlock source={text} sourceView={<MySourceView text={text} />} className="my-4" />
```

`sourceView` defaults to a plain `<pre><code>`, and is drawn inside the frame. `title` names the frame's header, with a Download of the source beside it, and `collapsible` cuts a long source behind Show all. `className` goes on the frame.

## `MermaidCompare`

Two versions of a diagram, side by side in `@orz/ui-content/compare`'s `MediaCompare`:

```tsx
import { MermaidCompare } from "@orz/ui-mermaid";

<MermaidCompare before={oldText} after={newText} />
<MermaidCompare before={oldText} after={newText} labels={{ before: "v1", after: "v2" }} title="flow.mmd" />
```

What changed is coloured as whole units, red on the older side and green on the newer: a sequence
diagram's participants, messages (text, line, arrowhead and a band across the row) and
conditions; a flowchart's nodes and edges, labelled or not. A message pairs with its twin by
sender, receiver and text, and an edge by both ends and its label, all by the ids the source
gives, so renaming a participant colours the participant alone. Any other diagram type boxes the
labels with no partner on the other side. Past half the units changed, both sides draw plain,
since the colour would no longer point at anything.

Both versions are drawn at one scale, the wider filling its side, half the comparison or all of it
once the two stack or one side is shown alone. Where that would shrink it below 75%, both are laid
out again within the side's width, as a narrow column lays out a block's diagram, and alike: where
one of two left-to-right flowcharts has to turn top to bottom, the other turns with it. The viewer
shows the two as written, at one zoom.

`labels` defaults to Before and After, and `title` names the header, after the diagram's marker.
Until both renders are back, and when neither parses, the comparison is `@orz/ui-code`'s
`CodeDiffBlock` of the two sources; Source switches to that diff and back. A side that does not
parse shows the parser's message and its source. Within an `AttachmentViewerProvider`, either
picture, or the header's **Open in the viewer**, opens both in the viewer as drawings at one zoom, left and right,
or one above the other in a viewer as narrow as a page on which the comparison stacks, paging
through the provider's other comparisons; a side shown alone opens alone there too. The viewer's
footer names the diagrams' type, both when the two versions differ in it, and copies either
version's source.

## Images in a diagram

A flowchart's or a swimlane's node may be an image, at whatever address its author wrote:

```
flowchart LR
  A@{ img: "https://pictures.example/logo.png", label: "Logo", w: 60, h: 60 } --> B[Done]
```

Drawn, it is a request from the reader's browser to that address. `MermaidImageProvider` puts the
app in between, image by image:

```tsx
import { MermaidImageProvider } from "@orz/ui-mermaid";

<MermaidImageProvider resolve={(href) => (agreed ? proxied(href) : null)}>
  <Markdown>{text}</Markdown>
</MermaidImageProvider>
```

- `resolve` gets an address as the source spells it, and returns the one to draw from, used as it
  is, or `null`. A `null` leaves a dashed frame of the image's size with its label in place, so
  nothing moves when the picture is drawn later.
- It is called while a diagram renders, so it must be pure, and answer one address the same way
  each time.
- To change the answers, pass another function. Every diagram below asks it again, and one with a
  different answer is drawn again; an inline function costs nothing more than the asking.
- It covers blocks, files in cards, both sides of a `MermaidCompare` and the viewer. The nearest
  provider answers, so each text on a page can have its own, and a diagram opened in the viewer
  from below one goes on asking it, wherever the `AttachmentViewerProvider` stands. A viewer
  the app opens by setting `state` itself asks the provider around that.

Without a provider, images are drawn from the addresses in the source. No other part of a diagram
makes a request.

## Theme

pele paints a diagram through CSS variables (`--pele-fg`, `--pele-surface` …), and its look sets
them on the package's wrappers from the theme tokens where the diagram sits: text, edges and
messages in `--orz-foreground`, boxes on `--orz-muted` edged in `--orz-input`, a gantt's bars and a chart's
series in `--orz-chart-1-written` to `--orz-chart-5-written` and `--orz-chart-6` to `--orz-chart-8`, with
the words on them in white on a light theme and near black on a dark one, those on a series laid thin in
`--orz-chart-tint-ink`, `--orz-chart-tint-quiet` and `--orz-chart-tint-count`, corners in
`--orz-radius-control`. Where thin colours lie over each other, a venn diagram's overlap and a sankey's
links, the words have the ground's colour round them, unless the source colours them. A pie's last slice lies beside its first, so a pie of three or four goes on from
the first series with the fifth, the sixth and the seventh, which are told from it in every theme.
Every `@orz/ui` theme gets its own colours with no table to maintain, and a new theme,
colour scheme, variant or AMOLED repaints a diagram at once, without drawing it again, inside a
`ThemeProvider` or not. A `.pele` drawing an app makes itself is left alone.

Text is measured in the fonts in effect on the diagram's element, `font-family` and `--orz-font-mono`,
read again on a theme change, so a diagram is drawn again when they differ then, and when a web
font finishes loading, once a frame however many of its files land.

## Loading

pele is only reached through `import("pele/lazy")`, where each diagram type is a chunk of its own,
so a page fetches the engine the first time it holds a diagram, and then the types it holds. Once
a type is in, a later diagram of it is drawn before the first paint. A chunk that fails to load
leaves the diagram on its source, and the next render tries the import again; whether that
refetches is the browser's call, since some cache a failed module fetch for the life of the page.

pele escapes every label and writes no script, event handler or HTML tag. Links go where a link in
the Markdown around a fence goes, `http`, `https`, `mailto` and `tel`, and an image's own address
is `http` or `https`; `javascript:` and `data:` never pass. A link opens with
`rel="noopener noreferrer"`. What images a diagram may load is the app's to say (see Images in a
diagram).

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-mermaid` | `mermaidContent`, `MermaidBlock`, `MermaidCompare`, `MermaidImageProvider`, `MermaidImageResolver` |
| `@orz/ui-mermaid/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-mermaid/css/<name>` | `all.css`, `mermaid.base.css`, `mermaid.css`, `properties.css` |
| `@orz/ui-mermaid/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-mermaid/styles.css` | every look of the package, for a page that loads its stylesheets itself |
