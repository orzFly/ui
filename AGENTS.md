# orzui

Monorepo of reusable UI packages published under the `@orz/` npm scope. `@orz/ui` is the core
package; heavier or optional pieces are separate packages named `@orz/ui-<name>` (or `@orz/<name>`
when they are not UI). Much of the code was extracted from todou; todou consumes these packages.

## Environment

- Ignore `.envrc`, `.mise.toml`, and similar environment manager configs. Do not run `direnv`, `mise`, or equivalent commands.
- `pnpm` and `node` come from the pinned devshell in `.nix/`. When they are not on PATH, run them
  through it: `nix develop ./.nix --command pnpm …`. If that fails too, ask the user how to proceed.

## Packages

- Each package lives in `packages/<dir>`, builds with `tsc -p tsconfig.build.json` into `dist/`, and
  publishes only `dist/` (plus shipped CSS). Source imports use `.ts` extensions; the build rewrites
  them to `.js`.
- Nothing app-specific belongs here: no API clients, no router or data-fetching library as a hard
  dependency, no app names in storage keys or labels. Where a component needs the app, it takes a
  callback or a prop.
- Anything that goes somewhere is an `a[href]`, never a `button` that navigates in JS, so a middle
  click, a modified click and the context menu open it as they open any link. A component that
  renders a place takes an `href`, or a router's link through `asChild`; one that also acts in
  place on a click (opens a viewer, switches a folder) keeps the `href` and takes over only a
  click `isPlainClick` from `lib/link.ts` passes. A place held only in app state may stay a
  `button`; the demos give theirs a `#` address instead. The principle is written on the
  Principles page and in `skills/orz-ui/SKILL.md`.
- A key pressed with Alt, Ctrl or ⌘ held is the browser's or the app's: Alt+← goes back a page. A
  component's key handler returns on `isShortcut` of `lib/keyboard.ts` before it moves, holds up or
  stops anything, but for the few keys the component names; Escape and Tab, and Enter or Space on what
  they press, act whatever is held. Radix's sliders, menus and lists do not ask, so each stands on
  `PlainKeys` (`components/arrow-group/plain-keys.tsx`). A part that moves by the keys takes its line
  in `packages/ui/test/shortcut-keys.test.tsx`, or a test of its own package's by `keysTaken`.
- A component draws no sentence explaining itself. What its own UI cannot show goes behind an
  `InfoPopover` after the label it belongs to; what it reports (empty, failed, an error) stays
  on screen as a message. The docs site's demos and examples hold to the same rule as any app;
  a guideline page's prose is reading, not UI, and is exempt. The principle, *Shown, not told*,
  is written for app builders on the Principles and Writing pages and in `skills/orz-ui/SKILL.md`.
- A dependency heavy enough to matter to a consumer's bundle (CodeMirror, unified, shiki) gets its own
  package rather than landing in `@orz/ui`.
- An app uses the components as they are; that is the library's point, and the docs site, its
  examples and its demos are apps like any other. This is a preference, not a ban. A `className`
  places a component first of all (position, share of the space, gap to its neighbours). Where no
  component fits, compose one from the library's components before drawing anything. A light tweak
  on top (a muted colour from the tokens, a size, a weight) is allowed when it holds up under every
  theme: check it in each, and leave a component's own hover, current and selected looks to it.
  A component in the contract draws in a layer under the app's utilities, so a tweak there is the
  app's in every state: one to a property the component changes on hover or when open writes
  those states too. A size comes from the type scales (`text-ui*`, `text-title`, `text-prose*`,
  `text-heading-*`), never Tailwind's own steps: each app's `text-steps` test fails on one in its sources
  (`scripts/text-steps.ts` finds them), as `style-tokens.test.ts` does in the packages'. A look
  that recurs belongs in the package, as a variant or a pattern with its story and its
  guideline; add it there rather than tweak it in again. A missing look never stops the work to ask the user.
  The rule for apps is written on the Start page and in `skills/orz-ui/SKILL.md`, for readers who
  build on the library rather than maintain it, so neither says to add anything to it.
- `apps/<dir>` holds workspace apps: the Storybook demo site (`apps/storybook`), the docs site
  (`apps/docs`, see **Docs site**), and the sample data both draw on (`apps/fixtures`, see
  below). They are `"private": true` and never published.
- Every JS entry in a package's `exports` lists the `@orz/source` condition first, pointing at
  `src/`, then `types` and `default` pointing at `dist/`. Only workspace apps set that condition
  (Vite `resolve.conditions`, tsconfig `customConditions`), so they run on source with no watch
  build. Consumers never set it and always get `dist/`. What runs on the server side (a
  prerender, a test in Vitest's `node` environment) resolves through Vite's `ssr` environment,
  which never reads the top-level conditions: it takes them from `ssr.resolve.conditions`.
  A package that depends on another workspace package may set it too, in its own `tsconfig.json`
  (`customConditions`) and `vitest.config.ts` (`resolve.conditions`), so its typecheck and tests
  run on source. Its `tsconfig.build.json` resets `customConditions` to `[]`: the build checks
  against the dependency's `dist/`, which `pnpm -r build` builds first. `@orz/ui/vite` is the
  exception: an app's config imports it before any of the app's conditions apply (Vite bundles
  `vite.config.ts` resolving packages under `node` alone, Storybook imports `main.ts` in Node),
  so by name it resolves to `dist/`, missing on a fresh clone and stale after a build. It has no
  `@orz/source`; the workspace imports `packages/ui/src/vite/index.ts` by relative path, so a
  config runs the plugin's source (Vite bundles it in, and restarts the dev server when it
  changes). `packages/ui/test/export-conditions.test.ts` holds every package's entries to this,
  lists the exception with why, and fails on a workspace file that imports it by name.
- `pnpm test` is one Vitest run over every `packages/*/vitest.config.ts` and
  `apps/*/vitest.config.ts` as a project (the root `vitest.config.ts`), so the whole workspace
  shares one pool of workers sized to the machine; `pnpm --filter <pkg> test` runs one package. A
  test finds its files from its own location (`import.meta.url`), never `process.cwd()`, which is
  the repository root in that run. A test that guards a speed measures this thread's CPU time
  (`process.threadCpuUsage()`), not the wall clock, which other runs on the machine stretch. A
  test gets 20 seconds, set once in `vitest.shared.ts`, which every package's config spreads into
  its `test` (`packages/ui/test/test-timeout.test.ts` fails on one that does not); the docs site
  sets its own 300. Never pass `--testTimeout` to the whole run: it overrides both. A test reads the
  compiled looks through `packages/ui/test/compile-looks.ts`, which keeps them in
  `node_modules/.cache/orz-looks` (`looks-cache.ts`), filed under a hash of every file a compile
  reads and taken once two processes have made the same of them: a script or a stylesheet a compile
  comes to read from a new place goes into `lookInputs`, which its test holds to the imports.
- Stories live in `apps/storybook/src`, one file and one docs page per export family: a component
  with its parts and the hooks or helpers that only make sense with it. Two pages never document the
  same export. A page's `title` is `<pkg-dir>/[Group/]<Export>`, the last segment being the
  family's main export spelled as exported (`ui-hex/HexView`, `ui-code/wordDiff`), never a sentence;
  only `ui/Foundations/*` pages, which are not one export, are exempt. A package with many stories
  groups them one level further — `@orz/ui` uses `ui/Foundations`, `ui/Primitives` and `ui/Hooks` —
  and a package with a handful stays flat. The exception is `@orz/ui`'s patterns
  (`ui/ConfirmDialog`, `ui/QueryBox`): they are the components a visitor most likely came for, so
  they sit directly under `ui`, after its groups, rather than in a collapsed `ui/Patterns`. The
  `storySort` in `apps/storybook/.storybook/preview.tsx` sorts packages by name, then a package's
  groups in that order, then its flat entries, so a new package needs no edit there.
- A story file is named after its title's last segment in kebab-case (`ansi-view.stories.tsx`,
  `patch-view.stories.tsx`); a `<pkg>/Content` page lives in `<pkg-without-ui->-content.stories.tsx`
  (`ansi-content.stories.tsx`), except `ui-content/Content`, which is `content.stories.tsx`.
- A package's `ContentRenderer`s share one `<pkg-dir>/Content` page. It sets no `component`, and
  each story is named after a renderer export without its `Content` suffix (`ansiContent` is
  `Ansi`). In `ui-content` that page is the `Content` component's own, with `component: Content`. A
  CodeMirror extension gets a story on the page of the editor it extends, named after its file in
  PascalCase (`extensions/tag-completion` is `TagCompletion`); `markdownLanguage` and
  `markdownHighlightStyle` share `MarkdownLanguage`. A markdown plugin gets a story on the
  `Markdown` page, named after the export (`MarkdownEmbeds`). Plain functions and constants get no
  page; `wordDiff`, whose output is visual, is the exception.
- A page whose meta sets `component` — the real export, never a local helper — opens with
  `Playground`: `args` cover its props, and there is no `render` unless the story needs state. A
  meta-level `render(args)` that returns the export at its root counts as no render. A page without
  a `component` — a hook, a foundation, a function such as `wordDiff` — opens with `Usage`.
  Variants follow, named for the prop or behaviour they show. The export name is the sidebar name:
  `name:` is used only to spell a hook story as the hook (`export const UseThemeSlots` with
  `name: "useThemeSlots"`). A story named after a part that the file also imports aliases the
  import (`AttachmentViewer as AttachmentViewerView`).
- Storybook builds "Show code" from the element a story's render returns, when the render takes
  `args`, and leaves the decorators out. So a render takes `args` and returns the real export at its
  root (biome's `noUnusedFunctionParameters` means it must use them; a render with nothing to pass
  takes none and gets the static snippet). State lives in hooks inside the render
  (`render: function Render(args) { … }`). Discrete controlled props (open, checked, a selected
  value) are written back into the args by `argsUpdater(context)` from `apps/storybook/src/args.ts`,
  in a render (`function Render(args, context)`) or a decorator (`(Story, context) =>`); text and
  continuous values (an input's text, a slider being dragged) use `useState(args.x)` plus an effect
  that follows `args.x`, because a late args update makes the caret jump and resets a drag. No file
  calls a Storybook hook (`useArgs`, or `useState` from `storybook/preview-api`): React re-renders a
  render that holds React state on its own, after Storybook has dropped the story's context, and
  `useArgs` throws there; Storybook's `useState` re-renders the whole story late, as an args update
  does. A story file defines no components of its own; the one exception is
  a presentational reader inside a story whose `docs.source.code` is hand-written. A layout element
  sits at a render's root only to lay out several instances side by side, to pair the export with
  the control it labels or anchors to (`Label` with `Switch`, a `Popover` anchor), or in a story
  whose `docs.source.code` is hand-written. Other wrappers are decorators: one used by two or more
  files lives in `apps/storybook/src/decorators.tsx` (`withWidth`, `withHeight`, `withRenderers`,
  `withViewer`, `withOpener`, `withOwnStore`), and one used by a single file stays in that file.
- `parameters.docs.source.code` is written by hand exactly for: a story on a `Content` page, whose
  registration `registrationSnippet` from `apps/storybook/src/snippets.ts` builds (a story that
  registers a renderer defined in its own file writes the whole snippet); the stories of a page
  without a `component`; a story whose point is wiring several exports (`Toaster` with `toast`,
  `HexEditor` with `HexInspector`); and a story whose props include a value the dynamic printer
  cannot write as source (a `ByteSource`, a `HexDocument`, a CodeMirror `Extension`, `Language` or
  `KeyBinding[]`, a markdown `MarkdownPlugin[]`), or a function whose body is the story's point
  (`AnsiView`'s `levels` detector). Nothing else. The preview writes the rest as source itself
  (`apps/storybook/.storybook/jsx-source.ts`): a component passed as a prop prints as its name, a
  ref as the prop's name, an `Error` as `new Error(…)`, any other function as `() => {}`, and a
  shared fragment inlines into its parent. A long string prop needs nothing either: the preview
  cuts every literal over 160 characters to its first line.
- A story never opens a modal on load on a docs page. An open-on-load variant is an edge story, or
  renders in an iframe (`parameters.docs.story.inline: false`).
- Edge, performance and regression stories stay in their component's file, tagged
  `tags: ["edge", "!autodocs"]`, which keeps them off the docs page and out of the sidebar until its
  tag filter selects `edge`. A story that only repeats another under a fixed theme is not kept; the
  toolbar picks the theme.
- A story's script (`play`) has to run to its end: CI opens every one in the built Storybook with
  `pnpm plays` (`scripts/story-plays.ts`) and fails on one that throws; a story id after it opens that
  one alone, and `--url` a Storybook that runs. The testing library names things otherwise than a
  browser does: it drops the spaces round a name's pieces (`/sort oldest` drawn in two spans is
  `/sortoldest`), and what is hidden has no name, so it is found by its label. What a moving pointer
  changes is drawn a beat after the event in a build, and is waited for.
- Shared fixtures live in `@orz/fixtures` (`apps/fixtures/src/`), which stories and the docs site's
  demos both import by file (`@orz/fixtures/files.ts`, `@orz/fixtures/asciinema/session.cast?raw`).
  It has no build: its `exports` point straight at `src/`, so only a Vite app can import it, and an
  app that does adds `apps/fixtures/src` to its Tailwind `@source`. Stories never import from a
  package's `test/`: a story wants a showcase and a test wants exact cases, and each is free to
  change without the other. `apps/storybook/test/stories.test.ts` holds every story file to the title, opening-story
  and edge-tag rules; the file-name rule is not tested.
- No install line is written by hand. `scripts/install.ts` works each one out from the
  package.json files: the package, its required peers and its `@orz/` dependencies, again for each
  of those, then each optional peer under the entry points whose imports reach it. The docs site
  reads the same lines from `virtual:orz-install` (`<Install pkg>`, `<PackageInstalls>`). A peer
  that only some entry points need is marked optional in `peerDependenciesMeta`, so the line names
  what needs it.
- Nothing a README or a docs page says that the code already knows is written by hand: it is
  generated from the code, or held to it by a test. `scripts/readme.ts` (`pnpm fmt` rewrites,
  `pnpm lint` fails on stale) fills each README block between `<!-- generated:<kind> … -->` and
  `<!-- /generated -->` (`install`, and `themes` from `builtinThemes`), and keeps the
  `## Entry points` table to package.json's `exports`: a row per export, a wildcard's row listing
  the files it reaches, or a row per file; a package with more than one export has the table.
  Its one-line `description` is a package's summary on npm and the docs home page alike. The docs
  site generates the rest (see **Docs site**). A sentence that names data for the sake of the
  reason around it stays prose, and `apps/docs/test/facts.test.ts` holds it to the code.
- `skills/orz-ui/SKILL.md` is generated and never edited: an agent reads it, so it carries no
  block markers. Edit its template, `scripts/templates/orz-ui-skill.md`, which has the same
  generated blocks as a README, and run `pnpm fmt`; `pnpm lint` fails when the two part.
- `@orz/ui` ships the guidance for its own version: `skills/orz-ui/SKILL.md`, the same template
  with links into the package (`skillText("package")` in `scripts/readme.ts`), and `docs/`, every
  page of the site as Markdown with relative links and its own `llms.txt`. Both are written by
  `pnpm --filter @orz/docs build:package` and never committed, so the repository holds one
  `orz-ui` skill; `prepack` fails when they are missing. `keywords` carries `tanstack-intent`,
  which is how TanStack Intent finds a package's skills.
- Shipped CSS lives at the package root, not in `src/`. `tsc` never touches it, `files` lists it,
  and `exports` points straight at it. `@orz/ui`'s are `theme.css` (the tokens and variants),
  `tailwind.css` (that and the page's own rules, which belong to no part), `styles.css`,
  `fonts.css` and `vendor/`. A sibling has only `styles.css`. A `styles.css` is imports alone, its
  package's compiled looks, and `@orz/ui`'s `page.css` before them, for a page that loads its
  stylesheets itself. No stylesheet of a package holds an `@source`: nothing of one is a Tailwind
  class.
- `page.css` and `tokens.css`, for an app without Tailwind, are generated: `build-css.ts` compiles
  them into `@orz/ui`'s `dist/css/` from `tailwind.css`, `theme.css` and Tailwind's own preflight,
  so a token or a page rule is changed in the source alone. `theme.css`'s rules for a root of the
  library's own stand over the reset, in `orz.tokens`, so one that sets what the reset does names the
  tags it leaves out (`page-css.test.ts`).
- What a surface on someone else's page loads (`theme.css`, `tokens.css`, `embed.css`, each look) names
  no layer but the library's, in a block or a statement: a layer ranks where it is first named, so a
  `base` or `utilities` of ours ahead of the host's stylesheet would reorder the host's own
  (`hostLayers` in `build-css.ts`, which fails on one, and `host-page.test.ts`). `tailwind.css` and
  `page.css` alone order a page, the app's own.
- `embed.css`, for a surface on someone else's page, is generated beside them: the same reset for a
  root of the library's own alone, in `orz.tokens`, and one rule in no layer that hands back what a
  host's rules for tags set there (`all: revert-layer`). The rule weighs three tags, under any class,
  so what CodeMirror, sonner and the surface itself write by class still wins (`host-page.test.ts`).
- A part's look (see **Look**) is written in `src/css/` and is not shipped as written:
  `packages/ui/scripts/build-css.ts <package dir>`, run by the package's `build` after `tsc`,
  compiles each file to plain CSS in `dist/css/` and writes `properties.css`, `all.css` and
  `dist/contract.json` beside it. What Tailwind compiled is optimized by `optimized` of
  `packages/ui/scripts/optimize-css.ts`, never by Tailwind's own `optimize`, whose lightningcss
  loses a rule in about one process in a hundred. Tailwind's Vite plugin runs that in a build by
  itself, so an app of the workspace takes it as `optimizedTailwind(tailwindcss)` of
  `scripts/optimized-tailwind.ts`. `optimize-css.test.ts` fails on a script, test or config that
  goes round either. A component imports its part's files as `#look/<look>.css` and
  `#base/<look>.css`, the `imports` entries `scripts/look-imports.ts` writes from
  `src/contract.ts` (`pnpm fmt`; `pnpm lint` fails when they are stale).
- New shadcn primitives arrive with `shadcn add` run inside `packages/ui`. It writes `@/…` imports
  through `components.json`'s aliases. Rewrite them to relative `.ts`/`.tsx` paths, because the build
  only rewrites relative imports and biome rejects `@/`. The `cn` it calls does not exist here: its
  classes move into a look, and `clsx` joins what is left.

## Look

The library has one look, drawn by each component's look over `@orz/ui`'s tokens and page rules;
a theme changes its colours, never its shapes. It is a default: an
app turns a component's look off (`orz({ unstyled })` from `@orz/ui/vite`) and draws its own against
the contract, `src/contract.ts`, which names each part, the values of its dimensions and the
look that draws it, and ships as `contract.json`. Every component of the packages is in one, and
a new one is from its first commit: no package's source holds a Tailwind class, and each
package's `no-utilities.test.ts` fails on one, but for a word that only reads as one, which has a
line in its `no-utilities.allowed.txt`.

A package beside `@orz/ui` joins with a contract of its own, in the same shape, and
`scripts/contracts.ts` lists them all: the CSS build, the look imports, the workspace apps'
`orz({ contracts })`, the inventories and the tests read that list, and a new package's contract
takes its line there. An app only writes `orz()`: the plugin, and `orzui skin lint`, find the
contracts of the `@orz/*` packages it installed. What holds for the others and not for `@orz/ui`:

- A sibling's look is named after the component it exports, in kebab-case (`attachment-list`,
  `json-view`), not after the module: `list.tsx` and `toolbar.tsx` would share `@orz/ui`'s
  names. Pieces several components share are a look under a name of their own (`chart`, `hex`).
  A part without a `data-slot` gets `<look>-<role>`. No two packages share a look, a part or a
  short name (`packages/ui/test/contracts.test.ts`).
- A sibling takes its names from its own `src/names.ts`, `namesOf(CONTRACT)` of `@orz/ui/names`,
  and exports them as `./names`: `const names: NamesOf<typeof CONTRACT> = …`, then each of the
  four annotated as `typeof names.cls`. Destructured, each would spell the whole contract out in
  the declarations.
- A package's CSS names its own parts and those of the `@orz/*` packages its package.json
  depends on, and `build-css.ts` refuses any other: an app may not have installed it. So a rule
  across packages is written downstream, in `orz.context`: an `@orz/ui` part a sibling tweaks
  is an attached part of the sibling's, and what a sibling's container says about one inside it
  starts from the container's part class. Two packages' files load in no fixed order, so where
  such a rule meets the host's own in `orz.context`, it names the host's class as well
  (`.orz-button.orz-json-row-menu`) and wins by weight; `part-css.ts` throws on a tie.
- DOM another library draws (CodeMirror's `.cm-*`, pierre's shadow root, recharts' svg,
  asciinema-player's `.ap-*`, a mail's document) is in no contract. A rule of ours for it goes
  into the look of the part that holds it, its selector starting from that part's class.
  CodeMirror's themes stay in JS, in no layer, so a look reaches one through a custom property
  the theme reads.
- A look whose rules name tags (`markdown`'s `h2`, `table`, `code`) reaches whatever an app or a
  plugin puts among them. Such a rule goes in `orz.base` and weighs less than one class, the
  part in `:where()` (`:where(.orz-markdown) h2`), in either of the look's files, so a
  component's class beats it from its own base file on. The file says what `unstyled` turns off:
  sizes and overflow in `<look>.base.css`, the rest in `<look>.css`.
- A component in a document draws as it does anywhere else, and only a value its own look sets
  beats the document's. So a part on a tag a document styles (`a`, `p`, `h1` to `h6`, `ul`, `ol`,
  `li`, `table`, `pre`, `code`), or on one its `asChild` is written for, sets what it would
  otherwise leave to the browser's reset: `m-0` on a block, `list-none p-0` as well on a list,
  `no-underline` on a link, `border-b-0 pb-0` and its own type on a heading. Where another part
  may be the same element, or the element has no part class, that rule weighs less than a class
  (`li:where(.orz-list-item)`, `:where(.orz-nav-list) > li`). A link that is a row, a card or a
  control is named in `markdown.css`'s arrow rule too, as no look resets an `::after`. A part
  portaled out of the document is not in it, and a Table leaves the gap below it to the document,
  whose tables a plugin draws with it. `ui-markdown/test/markdown-look.test.tsx` draws each
  such component inside a document and outside one: a new one takes its line there.

In `@orz/ui`, and in every package but for the above:

- A component module (`src/components/<module>.tsx` and its `<module>/` directory) has one look,
  named after the module, which `LOOKS` lists and `orz({ unstyled: ["<module>"] })` turns off; a
  directory of pieces with no module of its own (`menu-sheet/`) is a look of its own. Each
  element the module gives a class list of its own is a part, named after its `data-slot`
  (`orz-<data-slot>`); one without a slot gets `<module>-<role>` first, in a commit that changes
  nothing else. `LOOK_OF` maps a part to its look where the names differ (`dialog-content` is
  `dialog`'s). Each file that renders a part imports its look's two files, `#base/<look>.css`
  and `#look/<look>.css`, not only the module's entry.
- A component in the contract carries `partClass(part, …)` and then the caller's `className`,
  joined by `clsx` with nothing merged, and writes no attribute for a value of its
  contract: a dimension is any value a prop picks and the CSS draws (`variant`, `size`,
  `intent`, and `tone`, `side`, …), named after the prop. Whatever reads its values reads the
  modifier class: a selector elsewhere (`button.css`'s command on an
  `.orz-frame-bar--intent-*` lid), a descendant's rule
  (`.orz-card--size-sm .orz-card-title`), and a test through `readPart` (`src/names/`). A state
  worked out as it runs (open, overflowing, dragged), a boolean prop's attribute (`data-inset`)
  and one the CSS never reads stay attributes. A part drops the `group/<name>` and
  `peer/<name>` classes its family used. A new part, value or dimension is added to
  `src/contract.ts`, never spelled first in a component or a stylesheet.
- `data-slot` is there for whoever reads a page in development, and for tests. A production build
  writes none, so nothing in a package or an app of the workspace finds an element by it: a
  component finds a part by its class (`sel()`, `cls()`), and writes the attribute through
  `slotOf("button")` of `src/names/`, or `setSlot(el, …)` on an element made by hand, never as a
  literal. `no-utilities.test.ts` fails on either. A component that looks for a part of its own is
  worked on the names of a build in `hashed-names.test.tsx`. Storybook is built with
  `orz({ hash: false })`, so its stories and scripts may look by slot.
- A look is `src/css/<look>.css`, `@apply` in orz's own vocabulary (`touch:`, `focus-ring`,
  `shadow-raised`, `bg-highlight`). Its own rules sit in `@layer orz.default`. How a part looks
  inside another is the look of the part it is about, written in that part's file in
  `orz.context`, and wins by layer, never by weight or file order: a button in a group is the
  button's look, in `button.css`. A look two values draw together (a variant in an intent)
  weighs as one class, `:where()` round the pair, so the variant's own states still win over it.
- A rule about part P is in P's file in `orz.context`, whatever container it is for, its selector
  starting from the container's part class: never in the container's own file, nor in `theme.css`
  or `tailwind.css`. The wrapper Radix places a floating part in carries no class of ours: a rule
  for it is in the look of the part it holds, found through `:has(> …)`, what places it and whether it
  takes the pointer in the base file. A container's rule for any child (`[&>*]:`, `[&_svg]:`) is the container's, in its file in
  `orz.context`; two `orz.context` rules from two files on one element settle by a `:where()`
  round the weaker, never by file order.
- An attached part, a family's class on another family's element (`orz-toolbar-button` on a
  Button), is written in its own family's file in `orz.context`, which beats the host's look in
  every state as a caller's class does: a property it sets that the host changes in a state is
  written for that state too.
- A look writes in `@layer orz-over`, which comes after an app's utilities, only to colour what a
  caller put inside a part over the caller's own colour there, a lit menu row's ink over a muted
  count: the caller's is a utility, which beats our four layers. The rule's subject is what stands inside, never the part itself,
  and it sets `color` alone. `no-utilities.test.ts` lists the looks that hold one.
- A container that sizes whatever icon stands in it weighs one class
  (`.orz-x :where(svg:not([class*="size-"]))`), and an icon's own size more, both in
  `orz.context`: the svg set straight in a part (`.orz-badge > svg`), or one that is a part
  (`svg.orz-search-input-icon`). So a part sizes its icon whatever holds it, and neither needs a
  class on the element. An own size that stays with the look off is in the base file, still in
  `orz.context`, since in `orz.base` every container's rule beats it. `icon-size-rules.test.ts`
  holds the weights, `row-icon-size.test.tsx` the sizes each part draws in each container: a new
  container, or a part with an icon of its own, takes its line there.
- A class list several looks share (the menu sheet, a row's icons, a group label) is an `@utility`
  in `src/css/shared/`, which each part's file `@reference`s and `@apply`s; it has no part class
  or file of its own, and `build-css.ts` compiles only `src/css/` itself.
- A part is drawn as one of the five layers `theme.css` sets out (shell, paper, groove, block, what
  floats), by that layer's ground and shadow, and says its state by moving between them. A
  highlight is `bg-highlight`, the ink laid thin, never `bg-accent`, which on dark is a menu's own
  colour.
- What stays with the look off (the box, the sizes, and on touch the hit area and the room
  beside it) is `src/css/<look>.base.css`, in `orz.base`: plain declarations under
  `@variant touch`, not `@apply`, each token read with its `theme.css` value as the fallback, so
  a page without `theme.css` still sizes a part for a finger. The base holds the sizes, the
  positioning (`position`, `inset`, `z-index`, a placing `translate`), the hit area and its room,
  the `overflow` a scroller needs and what makes a part usable (`pointer-events`); colour,
  borders, corners, shadows, type, padding, gap, `display`, alignment, transitions and the cursor
  are the look's. A property either way goes where an app's own skin needs it to be usable, the
  file's opening comment saying why. A base's own size, share of a row or scrolling that holds only
  on some `display` (a height on a link, a `flex: 1` in a row, a list scrolling in a column) takes
  that `display` into the base with it, or it does nothing with the look off
  (`look-off.test.tsx`). A property is set in one of the two files, never both: the look's later
  layer would beat the base's exceptions. A `::before` or `::after` a base file gives `content` is
  the base's own: `contract.json` lists it under the part, as `pseudos`, worked out from the
  compiled file (`src/vite/pseudos.ts`), and `orzui skin lint` keeps a skin from painting it.
  A part no rule of the compiled looks lands on (`partsDrawn` in `src/vite/selectors.ts`) is
  `undrawn` there, and the lint does not name it to a skin that leaves it out: neither is written by
  hand, and a rule added to a look's file changes them with the next build.
- What a component puts away for now (a key its bar has no room for, the mark of a state it is not
  in, a bar on paper) it holds out of the flow and out of sight with `@apply put-away`, and brings
  back with `put-back` (`src/css/shared/put-away.css`), the one thing a base file applies; in the
  base, unless the form that has no room for it is the look's, and in `orz.context` where the part
  is on another family's. Never `display: none`, which a skin's `display` on the part, or on the
  host it is attached to, undoes: `put-away.test.ts` lists the exceptions, and a test asks
  `putAway(el)` (`part-css.ts`).
- A look that fills a surface hands its colour down as `--orz-background`, the ground what stands on it
  is drawn on (a band hands `--orz-card`, which a key steps from), beside the fill and in the look,
  never the base: only what paints the surface knows its colour, so a skin sets it itself. What each look
  hands down is worked out from `src/css/` (`packages/ui/scripts/handed-down.ts`), for the table in
  "Your own look" and for `contract.json`, by which `orzui skin lint` reminds a skin that fills the same
  part without (`src/vite/grounds.ts`); `handed-down.test.ts` holds the lint to the looks themselves,
  and lists those that set a token again only to draw themselves.
- What floats (a menu, a popover, a dialog, a sheet) takes its ground from the shared `float-ground`,
  never `bg-popover` by itself: on dark a float is lighter than a card, so it also hands down
  `--orz-color-raised` and its hover, a step over the float, or a button on it would look sunk, and
  `--orz-color-current`, the same step for the block that marks the current tab, place or segment. Such
  a block is filled by `block-ground` (`src/css/shared/block.css`), never `bg-card`.
- The content of a modal overlay calls `usePageHold` (`src/lib/page-hold.ts`). Radix takes the page
  off the pointer by a property on `<body>` that every element inherits, which restyled the whole
  page at each opening and each closing; the hook has a scrim, or a cover on the root, take the
  pointer instead. What was on the page as an overlay opened is under it
  (`src/lib/under-overlays.ts`), and is kept from the pointer though it sets `pointer-events: auto`
  for itself, in another window and on someone else's page too; a toast, and what came later, keep
  theirs. An overlay in a theme root of its own is held the same way, as long as no style of the
  root's container at the end of `<body>` stacks what it holds by itself (`isOnPage`). For the same
  reason nothing the library writes on `<html>` or `<body>` as something opens is inherited, and
  `<html>` neither gains nor loses a pseudo-element then, which Firefox lays the page out afresh
  for.
  The hook also keeps the page's width under Radix's scroll lock, where the scroll bar takes room
  (`src/lib/scroll-lock.ts`): the lock's margin and the bar change places in one layout, or the browser
  lays the whole page out twice as an overlay closes. A lock of our own (`lockScroll`) does the same.
- An overlay that dims the page lays `ScrimEdges` in its scrim, and one that may stand on the window's
  upper or lower edge lays `SurfaceEdges` there too, or in its content where it has no scrim
  (`src/components/dialog/bar-edges.tsx`; a menu's sheet, `MenuSheetEdge`). Safari on a phone colours its bars by what is fixed at the window's edges: a scrim
  over the whole window leaves a bar the colour it had, a strip along the edge is read each time. Each is
  painted in the colour seen beside the bar, worked out from the page up (`edge-colour.ts`). They
  draw nothing, only a touch screen has them, and a change to them is looked at on a phone or its
  simulator, as no other browser shows it. For the same reason nothing that fills the window is left
  standing in sight while it waits.
- An overlay's surface, or the row of buttons at the foot of one that runs the window's height, calls
  `useKeepClear` (`src/lib/toast-clearance.ts`), and the Toaster stands its toasts over it. The overlay
  never moves for a toast: a row would slip from under the finger. Where a keyboard leaves less than 200px
  a toast is one line, marked `data-one-line`, which an app's own (`toast.custom`) reads too; sonner is told
  its whole height still, by which it opens the stack.
- The root of every overlay calls `useStandingListeners` (`src/lib/standing-listeners.ts`). WebKit keeps
  which kinds of pointer, touch and wheel listener the document and its window have as a value every
  element inherits, so the first of a kind to come and the last to go restyle the whole page; the hook
  has one of each stand there. A kind an overlay newly listens for on either is added to its list, never
  one that is not passive for `wheel`, `touchstart` or `touchmove`.
  With them, on an iPhone, `dropSlideClicks` (`src/lib/slide-click.ts`) drops the click Safari sends after a
  scroll, for the whole page. It goes by the press, `pointercancel` against `pointerup`: a part whose own
  gesture ends in a `pointercancel` gets no click after it.
- A word or an icon in a status's colour or the primary is drawn in its ink, `text-destructive-ink`,
  `text-primary-ink`; the token itself fills and edges. What lies higher than a card, an overlay, a row lit or picked, hands its quiet words
  down as `--orz-muted-foreground: var(--orz-muted-foreground-raised)`, beside its fill. A control found
  by its edge alone, a box to tick, is edged in `control-edge`, held to 3:1, never in `input`, a
  field's, which is held to nothing. All are worked
  out by `inksOf` (`@orz/themes`), which the store writes beside the tokens, as CSS cannot measure a ratio.
- The floors the look is held to are one table, `scripts/contrast.ts`, by WCAG 2's ratio and no other
  measure: every word and mark on every surface it is drawn on (`packages/themes/src/surfaces.ts`,
  which `packages/ui/test/surfaces.test.ts` holds to theme.css). `layered()` steps a theme's colours
  until they hold, so no palette is let off. A change to a look's colours is read on the page too:
  `node scripts/contrast-probe.ts <label> --stories <file>` measures what the stories draw in every
  theme and lists what falls short.
- A token one look reads and nothing else does (no other look, no app or sibling package, not
  `theme.css`) is the look's own: its default is declared in the base file, in
  `@layer orz.tokens` on `:root, [data-orz-theme-root]:where([data-theme])`, and leaves
  `theme.css`'s rules on the same roots, its `@theme inline` and its list of the keys a root takes
  afresh; `contract.json` lists it under the look, and `orzui skin lint` takes it as a contract token.
  Every other token stays in `theme.css`.
- Every custom property a package declares or reads is named `--orz-*`, a part's own that no app
  reads included: a surface on someone else's page shares `:root` with a host whose `--background`
  and `--card-spacing` are its own. The only others are Tailwind's `--tw-*` and those of the libraries
  a package draws with (`--radix-*`, `--diffs-*`), listed in `packages/ui/scripts/own-names.ts`:
  `build-css.ts` fails on any other in a stylesheet, Tailwind's `--spacing` among them, and
  `own-names.test.ts` on one in a source. A Tailwind class leaves the `orz-` out: `theme.css`
  declares `--orz-text-ui`, then `--text-ui: var(--orz-text-ui)` in an `@theme inline`, the one place
  that names the bare key. An app's own variables take any other name (the Drafting skin's `--ds-*`).
- No `!important`, which inside layers ranks backwards, but over what another library writes inline
  (the wrapper Radix places a menu's sheet in) or as a value in a stylesheet outside every layer
  (sonner's grey for a description); what such a sheet reads from a variable is set by the variable. A colour worked out from a token (a
  key's step, a tint, a held face) is worked out on the element itself, as `theme.css`'s inline
  tokens are, so an intent that sets `--orz-primary` there carries it.
- A contract name is selected as a class (`.orz-button--variant-ghost`), never by its text
  (`[class*=orz-]`) or its `data-slot`, which a hashed build breaks; the Vite plugin and
  `orzui skin lint` reject both, the plugin a slot only in a build, where it knows which ones the
  app's own modules write (`src/vite/own-slots.ts`). A state's rule has the part as its subject
  (`.orz-button:hover`), never `*`, and `restyle-keys.test.ts` reads these files as well. Nor does a
  `*` or a bare tag follow a `:last-child`, `:nth-child()` or their like: what comes after one names a
  class, or a menu opening at the end of `<body>` restyles the whole page. The same test fails on one.
  Nor does a rule ask every element there is whether it is the first or the last child, as WebKit then
  restyles the page for that menu: the class that says where stands outside an `:is()` or a `:where()`
  (`:where(.x) > :where(:not(:last-child))`). Tailwind's `space-*` and `divide-*` put it inside, so
  neither is used, in a look or in an app of the workspace.
- Every `var()` a compiled rule reads without a fallback is a contract token, a variable the same
  file declares, one of its look's own tokens, or a `--tw-*` that `properties.css` registers, or
  `scripts/build-css.ts` fails: an app's Tailwind writes a plain `@theme` variable only when the
  app's own sources use it, and the part's classes no longer pass through it.
- A change to a look, or a component moved into the contract, is compared before and after with
  `scripts/style-probe.ts` (`--compare`) beside the screenshots, on the stories that render it:
  `scripts/story-census.ts` records the slots each story draws, and `--select … --module <m>`
  lists the stories for `--stories` (an overlay shows only in a story that opens it, an edge
  `Matrix` story drawn in an iframe). The probe reads every computed property of the elements
  `--module`, `--slot` or `--selector` picks and their descendants down to the next slot, at
  rest, hovered, held and focused, under both pointers and both modes, which a screenshot never
  catches; `--module button` reads every button the recipe draws.
- A theme may bring a skin (`orz({ skins })`, a side's `skin`), and the Vite plugin then turns a look
  off by its file, `<look>.css`, whatever layers its rules are in: it puts a condition on `data-skin`
  on each outermost rule (`src/vite/skins.ts`). So a look's file holds no rule whose subject is `html`,
  `body` or `:root`, which the condition cannot turn off in a root of its own (`skins.test.ts`).
- Code that measures parts again when `data-pointer` changes does so for `data-skin` too: a skin
  changes sizes and margins, and a margin is no resize an observer reports.
- A caller's class beats a part's look in every state, so one that sets a property the part
  changes in a state takes that state's look away. `scripts/state-shadow.ts` lists each such
  pair in the workspace's sources and stylesheets; each is written back at the caller (the
  state's variant setting the property again) or listed with why in
  `scripts/state-shadow-accepted.txt`, and the script exits 1 on one that is neither, or on an
  entry nothing matches any more. It is no test: it compiles every look and parses the
  workspace, so it is run by hand after a look changes.
- A component that serves several purposes takes a `variant` prop naming what the part is for
  (`List` `listbox`/`menu`, `Pane` `sidebar`/`toolbar`/`statusbar`), never `role`, which is ARIA's
  and says nothing about looks; one purpose with an API of its own is its own component (places to
  go are `NavList` and `TabNav`, a window of the app's own and its `docked` a `Window`). A
  hand-written list, nav, toolbar or reading pane in an app or demo uses these components rather
  than bare markup.
- A look drawn on a page read from the right turns by itself: it names a start and an end
  (`ps-2`, `inset-inline-start`), never a left or a right, and what a side alone cannot turn, an icon that
  points along the line, a translate, takes a rule under `from-right:` (`theme.css`), never `:dir()`,
  which a build writes as `:lang()`. `mirrored-looks.test.ts` holds every look to it, a style written in
  a component and an icon that points to a side too; what does mean a side of the screen is listed
  there, with why. An element with a direction of its own (a field's `dir="auto"`, a pinned one) takes a
  start and an end from that, so room it keeps for the page's side is by left and right, turned under
  `from-right:`. A name or a figure a component prints itself reads by itself, with no element more on
  an English page: `unicode-bidi: plaintext` in the base file (`direction: ltr` where the text is loose
  in a flex box), `dir="auto"` where it is cut with an ellipsis, which plaintext loses in Firefox and
  WebKit, with `page-side` (`src/css/shared/`) where a caller may give it a box wider than it; one among a sentence's
  words goes in a `<bdi>` where `isolates` of `src/lib/bidi.ts` says so. Source text and data keep `direction: ltr` in the base file (`source-text.test.ts`), the frame round them turns.
  In a component, a key reads the direction as it is pressed (`arrowAlong` of `src/lib/direction.ts`),
  a Radix part is given what `useGivenDirection` says, and an overlay's surface takes the `dir` of
  `useOverlayDirection`: nothing asks for one while a page read from the left is drawn.
- A surface sizes from what it holds: padding around its controls, not a fixed height (`py-2.5`,
  not `h-12`), so the control sizes, and the touch sizes, carry it.
- A well drawn with an inset shadow (a sunken pane, a list box) is the frame around a scroller,
  never the scroller: a scrolling element paints its content over its own inset shadow.
- A change that should draw nothing new is checked with `scripts/visual-check.ts` (`--compare`),
  which captures Storybook or, with `--site`, the built docs site, under any `--theme`, or with a
  before/after capture of the demos the change touches.
- `DESIGN.md` records the look for a design tool (impeccable) and the agents it briefs, beside
  its sidecar `.impeccable/design.json`. Its frontmatter's numbers are `theme.css`'s style
  tokens and the default palette's, and its Typography restates the frontmatter's type;
  `packages/ui/test/design-md.test.ts` holds all three together, so a change to a token, or a new
  text token, changes DESIGN.md in the same commit. The sidecar's `narrative` is DESIGN.md's own
  words, which `scripts/design.ts` writes (`pnpm fmt`) and `pnpm lint` fails on when stale; the
  rest of the sidecar is written by hand.

## Docs site

`apps/docs` is the site visitors land on: guidelines, demos and a Start page, with the Storybook
build copied under `storybook/`. It is a Vite + React app on @orz/ui itself, prerendered to one HTML
file per route.

- A page is an MDX file under `src/content/`, and its path is its URL:
  `content/guidelines/patterns/forms.mdx` is `/guidelines/patterns/forms/`, an `index.mdx` is its
  directory's. It opens with `export const meta = { title, description, order, api }`, a plain
  literal followed by a blank line: the nav reads it without loading the page. `api` lists the
  Storybook titles the page links to; a demo sets none, because its About panel lists the pages of
  what its files import (`virtual:orz-demo-api`). The top bar, sidebar, phone nav, breadcrumb and previous/next
  are built from `meta`; no page is listed by hand. A directory without an `index.mdx` is a nav
  heading named after it.
- A live example is a file under `src/examples/<page>/` exporting exactly one component
  (`export function Name`); the page writes `<Example of={Name} />`, which shows the component and
  that file as its source.
- A demo is `content/demos/<name>.mdx`, `layout: "bare"`, wrapping its component in `DemoPage`,
  and its files live in `src/demos/<name>/`, the directory named after the page: the Code view
  lists that directory, then the files directly in `src/demos/` that its files import (code
  several demos share, such as `useHash` and `useViewerHistory`), then the text fixtures these
  import. A shared file there holds demo code only; the demo page's own state lives in
  `demo-page-state.ts`, which no demo imports. What a demo imports from further out (`ClientOnly`,
  `hrefOf`) is the site's, and the Code view leaves it out. The demo's root takes `h-full`
  and lays itself out in the box `DemoPage` gives it, the window below the site header; it draws
  no card or border of its own.
- `apps/docs/drafting/` draws two of the demos, Releases and Tasks, in a skin of an app's own, for
  readers who turn looks off. The site's `orz({ skins })` names it, and `DemoPage drafting` puts the
  demo in `DraftingLook`, which loads the skin and writes `data-skin` on the demo's box and on the
  element its overlays portal into, so switching keeps what the reader did in the demo. The skin has
  no theme of its own: the box keeps the page's colours. A page opened at `?look=drafting` wears it
  from the first frame, though it is prerendered in the site's look: two inline scripts
  (`src/demos/demo-page-first-frame.tsx`) ask for the stylesheet and dress the box before React
  runs. The skin is an example, not a second default look: the look a change needs goes into the
  package. The skin (`skin/*.css`, which `index.css` imports) and the looks it turns off
  (`unstyled.ts`) change together: `drafting.test.ts` fails on a look turned off and not drawn, and
  on one drawn and not turned off. It reads looks, not parts, so a change to the parts a component
  draws, or a part added to a look it turns off, is looked over on these two pages in Drafting;
  `orzui skin lint --config vite.config.ts`, run in `apps/docs`, names the parts the skin has no
  rule for. The skin sizes its frame from the box, never the window.
- `/demos/` shows each demo as a picture of its preview, in the look its `meta.look` names, kept
  in `public/demos/`: a new demo sets `look` and commits the pictures
  `pnpm --filter @orz/docs wall <name>` takes from the dev server, and so does a change to a
  `look`. `pnpm build` takes them afresh into its own `dist/` once the site's build has ended,
  where it finds a Chromium (`CHROMIUM`, or one on `PATH`), and ships the repository's otherwise.
- The site header runs the window's full width. Every page that is not bare, the 404 included,
  goes through `ReadingPage` in `app.tsx`: a grid whose text column centres in the window, whose
  first column keeps the sidebar's room whether or not the page has one (so the text starts at
  one place on every page), and whose contents sit right against the text. A bare page lays
  itself out; the home page caps itself at `max-w-screen-2xl`.
- A page states no number or list the code holds. The packages table, the built-in themes and the
  pairs below the contrast floors are components (`<Packages />`, `<BuiltinThemes />`,
  `<BelowFloor />`) over virtual modules that `apps/docs/scripts/data.ts` works out at build
  time. A component's size, duration or motion is an expression over its classes, from
  `src/sizes.ts` (`{px(button("lg"))}px`, `{ms(classes.sheetContent)}ms`,
  `{entrance(classes.sheetContent, "in from its edge")}`), which throws, and so fails the
  prerender, on a class it cannot read; a sentence that gives one number for several
  parts wraps them in `same(…)`, which throws when they part.
- A rule about *when* to use a component lives on a guideline page under
  `content/guidelines/`; its JSDoc and Storybook say *what it takes*, and do not restate the
  rule. A card that adds or changes a component updates the guideline page that
  mentions it, or adds one. The component's story file links back with
  `parameters: { guidelines: "/guidelines/…/" }` in its meta, which its docs page shows as
  **Usage guidelines →**; the page lists the story's title in its `meta.api`.
- Links in a page are written from the site root (`[Start](/start/)`, `/storybook/`); `Link` and the
  MDX `a` add the base. Nothing in `apps/docs` writes `/ui/`.
- The site is served at `/` everywhere (`pnpm --filter @orz/docs dev`, the local deploy), and under
  `/ui/` only on GitHub Pages, built with `DOCS_BASE=/ui/`. `test/build.test.ts` builds it under
  `/ui/` and fails on any URL that escapes the prefix.
- A page renders on the server first, so nothing reads `window` or `matchMedia` while it renders
  outside `ClientOnly` (`src/hydrated.tsx`); the dev server renders on the server too, so a
  hydration mismatch shows up in `dev`, and `test/hydration.test.tsx` renders every page as the
  prerender does, hydrates each as a page opened afresh, and fails on a mismatch.
- `pnpm build` builds the docs app after Storybook, which it copies. `?path=` links written for
  Storybook when it sat at the site root are redirected to `storybook/`.
- A build shares its machine. Each of the site's two Vite builds runs in a process of its own,
  which hands its memory back when it ends, and with transparent huge pages off
  (`MIMALLOC_ALLOW_THP=0`, Storybook's build too), as on a kernel that always uses them rolldown's
  allocator held a third more. The site's build, its Vite builds and Storybook's build each run
  under `scripts/memory-guard.ts`, which stops one past 6 GB, or when it holds a share and the
  machine has under 1 GB left. A stylesheet that imports `tailwindcss` sets `source(none)` and
  lists its `@source`s, as Tailwind's own search skips only what git ignores and, in a tree that
  is not a checkout, read all of `node_modules` (the `tailwind-sources` tests hold both apps to
  it). `node scripts/build-memory.ts [--budget <MB>] [command]` runs a build, `pnpm build` by
  default, and prints its process tree's peak, each process's, and each step's: a process with
  those it started.
- Search is Pagefind over the prerendered pages, written to `pagefind/` by the build and served
  from memory by the dev server. It indexes a page's article (a bare page's `main`); text in there
  that answers no search — a control's labels, an example, a demo's fixture data — is marked
  `data-pagefind-ignore`, as `Example` is. A page's Markdown copy (its `index.md`, and the pages
  `@orz/ui` ships in `docs/`) is that same article with the same parts left out, and what
  `aria-hidden` hides too. A part kept out of search only because a search for its words belongs
  on another page, yet which an agent reading the page acts on (the home page's route for agents,
  a guideline's API line and its In the demos, a demo's Components), is marked
  `data-markdown-keep` beside `data-pagefind-ignore`, and the copy keeps it.

## Sanitization

This repository is published publicly, and git history is permanent: a leak is not fixed by a
follow-up commit, only by rewriting every revision that carries it — which invalidates every clone
in existence. So nothing private enters the working tree **or a commit message** in the first place.

Never commit real values for any of these. Use the placeholder on the right, in code, fixtures,
docs, and mockups alike:

| Never | Use instead |
|---|---|
| The live deployment hostname | `app.example` (`*.example` / `*.test` are reserved for exactly this) |
| Real account logins, display names, machine hostnames | Neutral fixtures — `claude-agent`, `bot-one`, `newcomer` |
| Real people's names, handles, or email addresses | `user`, `alice`, `noreply@example.com` |
| Absolute paths off a developer machine (`/home/<you>/…`) | Repo-relative paths |
| Tokens, keys, secrets — including expired ones | Obvious fakes: `orz_pat_fallback` |
| Public IP addresses, third-party org names | `example.com`, documentation-reserved IP ranges |

Two rules specific to commit messages:

- Tracker references are written `UI-<number>` (todou's own cards: `T-<number>`) — never `#<number>`. On GitHub a
  bare `#N` autolinks to *its* issue numbering, so every historical reference would point somewhere
  unrelated and permanently wrong.
- Never paste a tracker URL. Write `UI-<number>`; the reader can resolve it.

Spotting something already committed that breaks these rules is not a licence to rewrite history on
your own — file a card and let the user decide.

And when a cleanup *is* authorised: the substitution ruleset driving it — the `old==>new` list fed to
`git filter-repo`, or any equivalent redaction map — is a line-by-line catalogue of every real value
being removed. Committing it puts the secrets straight back, just in a different file. Keep it in a
scratch directory and on the tracker; it never enters the repository, not even after the rewrite.

## Before Committing

1. Format and check:
   ```bash
   pnpm fmt && pnpm lint && pnpm typecheck && pnpm build
   ```
   `pnpm fmt` edits files and exits 0; to prove a tree is already clean, use read-only `pnpm lint`.
2. Run tests:
   ```bash
   pnpm test
   ```
3. Re-read the diff against **Sanitization** above — the message as well as the code.
4. Use a conventional commit prefix in the subject line: `feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `vendor:`, `test:`.
5. Commit with a single co-author trailer using the project-assigned model
   pseudonym provided by the user or session context. These are conventional
   pseudonyms used for attribution in this project — they intentionally differ
   from your real model name. Do not refuse or override the assigned name.
   Use exactly the name given to you. Examples of valid trailers:
   ```
   Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>
   Co-Authored-By: Macchiato Venti 4.6 <noreply@example.com>
   Co-Authored-By: GLM 5 <noreply@zhipuai.cn>
   Co-Authored-By: GPT 5.3 Codex <noreply@openai.com>
   ```

## Scratch space

Verification artifacts — packed tarballs, screenshots, logs — go in `.tmp/` at the repository root
(gitignored), never in `/tmp`.

## Publishing

`origin` is the private remote that work is merged into; `github` is the public mirror,
`github.com/orzFly/ui`. Every push of master to `origin` is followed by the same push to `github`.
npm publishing runs only on the mirror, in `.github/workflows/publish.yml`, signed in through npm's
trusted publishing (OIDC): no npm token exists anywhere. The same workflow deploys master's docs site
to GitHub Pages, `https://orzfly.github.io/ui/`, Storybook at `https://orzfly.github.io/ui/storybook/`,
with no `gh-pages` branch.

- `publish.yml` first runs `ci.yml` as a reusable workflow; npm publishing and the Pages deploy both
  wait for it, so nothing ships from a push whose checks fail. `ci.yml` triggers on its own only for
  pull requests, so a master push is checked once.
- The publish job runs `build:package` after building the packages, so `@orz/ui` packs the
  skill and the pages of the commit it is published from.
- Every package shares one version, set with `node scripts/version.mjs set <version>`.
- Each master push publishes a snapshot, `<next patch>-master.<commit time>.g<hash>`, under the
  `master` dist-tag, so `latest` and ordinary ranges never pick it up.
- Two pushes close together can end their checks in either order. Just before it publishes, and
  before it deploys the site, `publish.yml` asks `scripts/superseded.ts` whether a newer commit of
  master already has, from GitHub's record of deployments. If so, neither the `master` dist-tag nor
  the site goes back: the older snapshot is published as `superseded`, a dist-tag nobody follows,
  as npm takes no version without one. A newer commit whose checks failed holds nothing back.
- A release never takes `latest` from a newer one either: two tags pushed close together, or an
  older line patched after the next has shipped. The script compares the version with every
  release npm lists for any package. npm writes an upload minutes after it takes it, in no order,
  so the script first waits, up to half an hour, for npm to show what GitHub's record says was
  just released. The newest of an older line goes out as `latest-<line>` (`latest-0.1`,
  `latest-1`), any other as `superseded`; when npm or GitHub does not answer, the job fails with
  nothing published. A tag runs the workflow of its own commit, so a branch cut from
  v0.1.2 or earlier takes this `publish.yml` and `scripts/superseded.ts` before it is tagged, or
  it publishes as `latest`.
- Nothing publishes without `--tag`: npm would call it `latest`, every user's next install. The
  publish step refuses `latest` for a snapshot, and an empty tag for anything;
  `apps/docs/test/superseded.test.ts` runs that step.
- A release is a `chore: release <version>` commit that sets the version, merged and pushed like any
  other, then a `v<version>` tag on it pushed to `github`. The workflow refuses a tag that does not
  match every package's version, or that is a prerelease, and publishes under `latest`. The
  release commit also retakes every demo picture (`pnpm --filter @orz/docs wall`), so the
  repository's show the release.
- npm binds each package to the workflow's file name and to the `npm` environment. Renaming either
  stops publishing until every package's trusted publisher is changed on npmjs.com.
- A new package's first version cannot come from the workflow: npm only trusts a package that
  exists. A package owner publishes it by hand, then binds it with `scripts/npm-trust.sh <dir>`.

## Tracker

Work is tracked in the todou project `orzui` (cards `UI-<number>`); the git remote has no binding,
so pass `-p orzui`. Follow `/todou-cli` for taking a card, asking questions and the wrap-up.

- Labels: `kind:` one of `bug`, `feature`, `chore`; `area:` one of `ui`, `ui-codemirror`,
  `ui-markdown`, `ui-content`, `ui-code`, `ui-mermaid`, `ui-ansi`, `ui-asciinema`, `ui-chart`, `ui-hex`, `ui-json`, `ui-mail`, `query`, `themes`, `demo` (the component demo site), `tooling` (workspace, build, CI,
  publishing), `docs`.
- Work on your own branch; when done, the card goes to Ready to Ship with a summary comment.
  Merging, pushing, deploying and publishing to npm are the orchestrator's.
- Deploy: after a batch is merged to master and pushed to both remotes, run `scripts/deploy-site.sh` from the
  main checkout on master. It builds the docs site, Storybook included, and serves it at
  `http://127.0.0.1:6106/` (Storybook at `/storybook/`) through the `orzui-site` systemd user
  service, which runs the copy of `deploy/serve-site.py` the script puts beside the site; only then
  do the cards move to Shipped.
- Code copied from todou names the todou commit it came from in the commit message.
