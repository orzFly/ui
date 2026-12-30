---
name: orz-ui
description: Use when building or changing UI in an app that depends on @orz/ui or an @orz/ui-* package. Says how the components are meant to be used (as they are, composed before tweaked) and where the guidelines are.
---

# Building with @orz/ui

Every component already carries its density, touch sizes, states and the user's theme. Pick the
right one and prefer it as it is.

<!-- generated:site by scripts/readme.ts: run `pnpm fmt` after changing package.json's homepage -->
- Guidelines, every page as Markdown: https://orzfly.github.io/ui/llms.txt
- Setup: https://orzfly.github.io/ui/start/index.md
- Props of every export: https://orzfly.github.io/ui/storybook/
<!-- /generated -->

## Install

<!-- generated:skill-source by scripts/readme.ts: run `pnpm fmt` after changing the skill's target -->
This skill may be older than the packages, so it holds no install line. When the project already
depends on @orz/ui, read `node_modules/@orz/ui/skills/orz-ui/SKILL.md` and the `docs/` beside it
first: they ship with the package and match the installed version. Otherwise take the current
install line from the Start page (**Install**, and the **Packages** table), or from
`npm view <package> peerDependencies dependencies`. Then follow Start for the CSS and theme store.
<!-- /generated -->

## Rules

- Use the component a guideline names for the job; read that page first and do what it says.
- A `className` places a component (position, size in its parent, gaps) first of all.
- Never hand-draw a control the library has (nav rows are `NavList`, a tree of places `Tree`,
  a tree of files `FileTree`, sections `TabNav`, a path up to the page `Breadcrumb`, menus
  `DropdownMenu`, a label with its control and the error or limit under it `Field`, a setting
  row `Field variant="setting"`, the Discard and Save at the foot of a form `SaveBar`, terms
  beside their values or a list of shortcuts `DescriptionList`, a form
  field that opens a `FilterMenu` `SelectButton`, confirmations `ConfirmDialog`, the count and actions over selected rows `SelectionBar`, the box that ticks a
  row `TableRowSelect` or `ListItemSelect` under a `Table` or `List` given a `selection`, a list
  ordered by hand `Reorder`, cards moved between columns `Board`, a row of commands `Toolbar`,
  a page's title that stays once it scrolls away `StickyTitle`, an item's whole page opened over
  its collection `ModalPage`, and from `@orz/ui-chart` values over time `TimeChart`, a value
  across categories `CategoryChart`, a count a day over a year `CalendarHeatmap`, a trend
  beside a figure `Sparkline`, and charts of one time read together, a stretch of it selected on
  any of them, `useLinkedCharts`). A `Toolbar`, a `TabNav` or a `Breadcrumb` moves what
  does not fit into its `⋯` (a `Breadcrumb` into its `…`) in the order you give it: never hide a
  command, a section or a level at a breakpoint by hand.
- An app's panes are tiled in a `PaneGroup`, square and meeting on one hairline the group draws; a
  page's modules stand in a `ModuleGrid`, one groove with the room between them. Set no gap, margin,
  corner or shadow between or round either; a pane's `edge` in a group rules off only the phone's
  one sheet, and a `Masthead` heads the window. A `NavList`, a `Board` and a `Table` keep their own
  room from the edges of the pane they fill, so pad none of them at its sides. A `Card` stands on the page's ground, or in a
  `ModuleGrid`, never on another card, a pane or a dialog. Inside those go rows (`List`,
  `Table`), links as tiles (`LinkCard variant="tile"`) and blocks in frames; a `LinkCard` drawn
  as a card is for the ground (Surfaces). A `Board` fills a pane, and its cards are blocks lying
  in its lanes; a column wears its stage's colour (`color`, as a tag's) and folds to a strip
  (`folded`). Tabs that are one block
  among others are `Tabs variant="framed"`; tabs that switch everything a pane shows are
  `Tabs variant="pane"` under its header, never a framed set filling the pane.
- Mark the open row, never draw it: `ListItem`'s `current`, a `TableRow`'s `aria-current="true"`. Where
  what it opened stands beside the rows, write `beside` on the `List` or the `Table`, with the breakpoint it
  does from (`beside="md"`), and the row points at it; leave it out where the item covers the page.
  What scrolls such a list pads it 8px or more at each side, for the point, and a row with no box to tick
  sets its words 12px in (`px-3`), clear of the notch in its start. A list's or a table's floor in a colour
  of its own, a group's by its status, is `--orz-color-floor`, never a background. A list whose rows
  hold several parts is `framed`, and lists that are one, a mailbox's days, go in a `ListSet`, which takes their `selection`.
- A block of content in a card, a pane or a document (a code sample, a file, a diagram, a log)
  comes framed from its renderer: `Markdown`, `FenceFrame`, `attachmentCard`. A block of your
  own is a `ContentFrame` under a `ContentHeader`, inside a `ContentCollapse`, and its commands
  are the shared parts, after the view's own, in this order: `ContentSourceToggle`,
  `ContentDownload`, `ContentOpen`, then `ContentCopy` last. Its name never downloads: a file
  with an address gets a `ContentName` link to `useViewHref(file)`, and any other name is plain
  text; `ContentDownload` takes `downloadUrlOf(file)` (Long content, **A block of your own**).
- A file the app serves from different addresses to show, to save and for the page's scripts to
  read gives each to its `FileSource`: `url`, `downloadUrl`, `rawUrl`. One left out is `url`.
- A `Frame` that waits on the reader or says how something ended, and a `Card` whose title is
  such a status, takes `intent` and says the status in words on its lid or title: `warning` for
  what wants the reader before it can go on (a question to answer), `danger` for what failed,
  `success` for what finished as it should. What is still running, queued or cancelled, an answer
  already given, and every run in a history but the one that stands now take none. Never colour a
  box's edge, lid or header yourself, and set no `Badge` of the same colour on a lid that already
  says it (Surfaces).
- Anything that goes somewhere (a folder, a section, an item, Back) is an `a[href]` to its URL,
  never a `button` that navigates in JS. Pass the router's link with `asChild` (a `FilterMenu`
  row's from `rowLink`), or keep the `href` and take over only clicks `isPlainClick` from
  `@orz/ui/lib/link` passes, so middle-click, Ctrl/⌘/Shift-click and the context menu still work.
- Write nothing the screen already shows: no subtitle restating its heading, no grey line under
  every label. What a setting, option or section does, when its label does not say, goes behind
  an `InfoPopover` right after the label. Empty, failed and done messages, a field's error and a
  limit needed while typing stay on screen (Principles, **Shown, not told**; Writing,
  **Explanations**).
- On a phone a `DropdownMenu`, a `FilterMenu` and a `Select` rise from the bottom edge as a
  titled sheet by themselves: never build a phone version of a menu, or switch to one at a
  breakpoint. Give the content an `aria-label` when its trigger shows only a value (a sort button
  reading `Newest`); the sheet's title and a screen reader use it.
- Every variable of the library's is named `--orz-*` (`var(--orz-card)`), and the class that draws it
  is not: `bg-card`, `text-ui`, `rounded-control`. An app's own variables take any other name.
- Never pass sizes for touch, and never write a colour: use the theme's tokens. A word or an icon in a
  status's colour is `text-destructive-ink`, `text-success-ink` or `text-warning-ink`, and a link in the
  primary `text-primary-ink`; the bare `destructive` and `primary` fill and edge. A tag's colour is
  the exception that is data: a name from `TAG_COLORS`, `autoTagColor(id)` for a tag with none, or
  the value the user stored, passed to `Badge variant="marker"` (or `"dot"`, the colour in a dot
  alone, before a name set as the text around it) as `color`.
- No component for what you need? Compose it from library components before drawing your own.
- A light tweak on top (a token colour, a size, a weight) is fine when it holds up in every
  theme; check it in each. A size is the UI scale's in a tool (`text-ui`, `text-ui-sm`,
  `text-title`) and the prose scale's in text that is read (`text-prose`, `text-heading-3`), never
  Tailwind's own `text-sm` or `text-lg`, which stand outside both scales. Monospace (`font-mono`)
  is for what is set in it by nature, code, a path, a hash, a command, never a column's name, a
  count or a heading for the look. Leave a component's hover/current/selected look to it.
- Your classes come after a component's look, in every state. A property you change is yours on
  hover, held and open too: write those states as well
  (`text-muted-foreground hover:text-foreground aria-expanded:text-foreground`), or leave it.

## CSS and your own look

- Import one stylesheet: `@orz/ui/tailwind.css` after `tailwindcss` in an app on Tailwind, or
  `@orz/ui/page.css` in one without it. Never add `@orz/ui/styles.css`, an `@orz/ui-*/styles.css`
  or an `@source` for an `@orz` package to an app whose bundler takes the components' stylesheets:
  they load every look, the ones turned off included. `styles.css` is for a page that links its
  stylesheets itself.
- Put `themePaintGuardScript()` from `@orz/ui/theme` in an inline `<script>` in `<head>`, with the
  theme store's own `storageKey` and `themes`. Without it a page in a dark theme flashes white as it
  opens, and without `themes` it does on a first visit (Theming, **Setting it up**). Under a Content
  Security Policy that forbids inline scripts, have the build write it to a file and load that with a
  plain `<script src>`, no `async`, `defer` or `type="module"`, or allow the inline one by its hash or
  a nonce. `style-src` needs `'unsafe-inline'`, or no theme but the default has its colours (Theming,
  **Where the paint guard goes**).
- A widget or an extension on someone else's page imports `@orz/ui/theme.css` instead, or
  `@orz/ui/tokens.css` without Tailwind, with `@orz/ui/embed.css` beside either, and gives its theme
  store its own element as `root`. It loads its stylesheets after the host's, and its own Tailwind
  classes take a `prefix()` and a layer after `orz`. Never import `theme.css` into the host's own
  Tailwind stylesheet: the host's `bg-card` and `rounded-lg` would draw the library's values; where
  there is one build, `tokens.css` goes there (Theming, **A surface on someone else's page**).
- In a Vite app, add `orz()` from `@orz/ui/vite` to the plugins. It writes the layer order first
  in `<head>` and gives the components' classes short names in a production build. Without Vite,
  write `layerStatement()`'s `@layer …;` first in the first stylesheet.
- Keep the default look unless the app has a design of its own. Then turn a component's look
  off by the look's name (`orz({ unstyled: ["button"] })`, `"dialog"` for every part a dialog
  draws, or `true` for every look) and style its parts' classes in `@layer components`:
  `.orz-button`, `.orz-button--variant-ghost`, `.orz-button:hover`. Each part keeps its size and
  its touch hit area and room. `@orz/ui/contract.json` lists the parts, their values, the look
  that draws each and the tokens a skin may read. Your own look has a table of every look and its
  package; another package's looks go in the same list, and its `contract.json` is its own.
- To give one theme a look of its own, write its skin with no prefix on the selectors, name it in
  `orz({ skins: { retro: { unstyled: ["button"], css: "src/retro/skin.css" } } })`, and give the theme's
  `light` and `dark` `skin: { name: "retro", href }`, `href` from `./skin.css?url`. The two names must be
  the same, or picking the theme changes only the colours. Never `@import` that stylesheet, and never
  select by `[data-theme="…"]` to change shapes. The theme store loads the stylesheet and changes the
  colours and the look together (Your own look, **A look for one theme**).
- In a skin, draw on a part's `::before`, never its `::after`, which is its hit area on touch;
  `contract.json` lists a part's `pseudos`, and `orzui skin lint` reports one painted, but for a
  `ground`, a sheet's behind a phone's keys, which takes the sheet's own fill.
  Where a look left on fits one of the skin's parts to itself (a toolbar in a viewer's lid),
  give the property back: `.orz-toolbar.orz-frame-bar { padding: revert-layer; }`.
- Where a skin fills a surface (a pane, a card, a dialog), set `--orz-background` there to the same
  colour: a viewer or a tag inside, left in its default look, draws on the ground it names. Your own
  look lists what each look hands down.
- Select a part only by its classes, never `[class*="orz-…"]`. Check a skin with
  `npx orzui skin lint --config vite.config.ts <file.css>…`, given all its files: it fails on a
  mistake, and names the parts of the looks turned off that the skin has no rule for, and the parts it
  fills without handing the colour down. Without a file it checks each skin in the config's `skins`. Draw
  the first where the app shows them. For the second set
  the token it names to the fill, or to `inherit` where the part is the colour of what it stands on.
- Production builds rename the classes in CSS, never in JS. In a script, take names from
  `@orz/ui/names`: `sel("orz-button")`, `cls(…)`, and `readPart(el, "button")` for a button's
  variant, size and intent, which no attribute carries. The parts of another package
  in that table have the same functions in its own `names` entry. Never look for a part by
  `data-slot`, in a script, a stylesheet or a browser test: a production build writes none, and
  fails on a stylesheet or a Tailwind variant that does (`has-data-[slot=card]:`; write
  `has-[.orz-card]:`).
- In a CSS Module, write `:global(.orz-button)`.

## Packages

<!-- generated:packages by scripts/readme.ts: run `pnpm fmt` after changing a package's description -->
- `@orz/query`: The grammar of a search box and a slash-command line
- `@orz/themes`: Theme palettes for the UI and for terminals, as plain data
- `@orz/ui`: React primitives, patterns, hooks and the theme store
- `@orz/ui-ansi`: Text with ANSI escapes, and logs by level
- `@orz/ui-asciinema`: Terminal recordings played in the page
- `@orz/ui-chart`: Charts in the theme's series colours: time series, categories, a calendar heatmap and sparklines
- `@orz/ui-code`: Highlighted code, diffs and a word differ
- `@orz/ui-codemirror`: CodeMirror 6 editors: prose, markdown, completion
- `@orz/ui-content`: The registry through which content packages draw one another
- `@orz/ui-hex`: A hex view, editor and data inspector
- `@orz/ui-json`: A JSON tree viewer: JSON, JSONC, JSON5, YAML and TOML, comments shown
- `@orz/ui-mail`: Mail messages (.eml): headers, body and attachments
- `@orz/ui-markdown`: GitHub-style markdown
- `@orz/ui-mermaid`: Mermaid diagrams in the active theme
<!-- /generated -->
