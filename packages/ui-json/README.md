# @orz/ui-json

A JSON value drawn as a tree that folds, searches and copies its parts, windowed so that a payload
of many megabytes opens at once. It reads JSON, JSONC, JSON5, YAML and TOML text through its
parsers (YAML's goes through the `yaml` package, TOML's through `toml-eslint-parser`), which keep
the text's comments and show them in the tree, and keep each member's place in the text, so a
selection copies as formatted JSON or as the source it was written as. A YAML document's anchors,
aliases and tags show on their rows, and an alias opens onto what it names. A TOML table written
in more than one place copies as each of those places.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-json @orz/query @orz/themes @orz/ui @orz/ui-content lucide-react radix-ui react \
  react-dom sonner
# only for @orz/ui-json/toml, @orz/ui-json/toml/content:
pnpm add toml-eslint-parser
# only for @orz/ui-json/yaml, @orz/ui-json/yaml/content:
pnpm add yaml
```
<!-- /generated -->

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

The view brings its own look, as `@orz/ui`'s components do, so there is no stylesheet of this package's
to import. A page
that loads its stylesheets itself imports `styles.css`. The look is `json-view`, its menus and its Inspect dialog among
it. It is drawn in cascade layers that come before the app's own classes, so a class passed through
`className`, and any rule of the app's for a part (`.orz-json-row`), wins over it in every state.
`orz({ unstyled: ["json-view"] })` from `@orz/ui/vite` turns it off and leaves the rows their height,
their indent and the window they are drawn in.

A row carries what is selected of it in `data-selected`: `block` in a range of members, `value` or
`key` for its own.

## Use

```tsx
import { JsonView, parseJson } from "@orz/ui-json";

<JsonView value={payload} />;

const parsed = parseJson(text, { dialect: "json5" });
if (parsed.ok) <JsonView document={parsed.document} />;
```

```tsx
import { JsonView } from "@orz/ui-json";
import { parseYaml } from "@orz/ui-json/yaml";

const parsed = await parseYaml(text);
if (parsed.ok) <JsonView document={parsed.document} />;
```

```tsx
import { JsonView } from "@orz/ui-json";
import { parseToml } from "@orz/ui-json/toml";

const parsed = await parseToml(text);
if (parsed.ok) <JsonView document={parsed.document} />;
```

## In a surface's bar

On its own the view is a block, as a code fence is: a frame with a header that names it (`name`,
else the document's format) and holds its search and commands. Inside a surface that frames the
view and has a bar of its own (a card, the attachment viewer), pass `frame={false}` and `toolbar`:
the view draws no edge and no header, and hands its parts (the search, the match count while there
is a query, and its commands) to the callback, which puts them in that bar. Its Copy comes apart,
as the callback's second argument, so the bar can stand it last; a bar that copies the text itself
leaves it out. Ctrl+F in the tree focuses that search.

```tsx
<JsonView
  document={document}
  fill
  frame={false}
  toolbar={(parts) => (
    <ContentTitleBarControls slot={slot}>{parts}</ContentTitleBarControls>
  )}
/>
```

`jsonContent`, `yamlContent` and `tomlContent` draw the tree this way whenever the surface lends
them its title bar (`@orz/ui-content`'s "Title bar"), and lend it the file's text to copy. They
draw a file as a tree or as its text, through the renderers after them (`codeContent`), and put
**Source** in that bar, after the tree's commands, to switch between the two: in the attachment
viewer a file opens as a tree, in an `attachmentCard` as its text, Source held down. A tree in a
card grows with its rows to the card's cut and scrolls there (`maxHeight` takes a CSS length for
it), so the card never cuts it. A tree that cannot be drawn, its text not parsing, its parser not
arriving or the text too long for one, leaves the text under the reason, with no Source. In a
document with no card around, a file is its text.

## Loading

The renderers' own components are fetched the first time each draws, and the tree with its parser
the first time a tree shows, so a card that only shows a file's text fetches neither: registering
`jsonContent`, `yamlContent` and `tomlContent` puts only their descriptions in an app's entry
chunk. Until a component arrives the viewer holds `ContentLoading`;
when it does not arrive, the viewer says so with a Retry (`@orz/ui-content`'s "Loading a renderer's
component").

`yaml` and `toml-eslint-parser` are only reached through `import()`, so a bundler splits each,
with the reader over it, into a chunk of its own, fetched the first time `parseYaml` or `parseToml`
runs. That is why the two return a promise, where `parseJson` returns its result at once: an app
that registers `yamlContent` and `tomlContent` at its root carries neither parser until a file
opens. Text that does not parse resolves to the error; the promise rejects only when the chunk
does not arrive, and the next call fetches it again.

The renderers fetch the parser beside the file's text once the tree shows, and show
`ContentLoading` until both have arrived. When the parser does not arrive, the text shows as the renderers after them draw it, under
the reason and a Retry that fetches it again.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-json` | `JsonView`, `parseJson`, `selectionText`, `selectionSource`, `agentTraceSummary`, types |
| `@orz/ui-json/content` | `jsonContent` |
| `@orz/ui-json/yaml` | `parseYaml`, its types |
| `@orz/ui-json/yaml/content` | `yamlContent` |
| `@orz/ui-json/toml` | `parseToml`, its types |
| `@orz/ui-json/toml/content` | `tomlContent` |
| `@orz/ui-json/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-json/css/<name>` | `all.css`, `json-view.base.css`, `json-view.css`, `properties.css` |
| `@orz/ui-json/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-json/styles.css` | every look of the package, for a page that loads its stylesheets itself |

## Licence

BSD-3-Clause. Parts are ported from other projects under their own licences; `NOTICE` names them
and reproduces their texts.
