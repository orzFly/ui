# @orz/ui

React components, hooks and a theme store, built on shadcn's radix-nova primitives and Tailwind
CSS v4. The theme data itself lives in `@orz/themes`.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui @orz/query @orz/themes lucide-react radix-ui react react-dom sonner
# only for @orz/ui/fonts.css:
pnpm add @fontsource-variable/noto-sans
# only for @orz/ui/hooks/use-overlay-scrollbars:
pnpm add overlayscrollbars
# only for @orz/ui/vite:
pnpm add vite
```
<!-- /generated -->

`radix-ui`, `sonner`, `lucide-react` and React are peer dependencies. They have to be the app's
own copies, because radix's dismissable-layer and focus stacks and sonner's toast store are module
state. If a second copy sat beside the app's, Escape and outside clicks would stop working between
a dialog from one copy and a menu from the other, and `toast()` would not reach `<Toaster />`.

`@orz/themes` and `@orz/query` are dependencies of `@orz/ui`, installed beside it because the app
imports them as well: the themes it hands the theme store, and the schema a `QueryBox` parses with.

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

An app imports one stylesheet, whichever fits how it is built:

| The app | Imports | Which holds |
|---|---|---|
| uses Tailwind | `@orz/ui/tailwind.css` | the tokens, `tw-animate-css`, shadcn's Tailwind variants and the page's own rules |
| does without Tailwind, its bundler taking each component's stylesheet | `@orz/ui/page.css` | the layer order, a reset, the tokens and the page's own rules, as plain CSS |
| loads its stylesheets itself, and not through the components' imports | `@orz/ui/styles.css`, and that of each other `@orz/ui-*` package it uses | `page.css` and every look |
| draws inside someone else's page | `@orz/ui/theme.css` with Tailwind, `@orz/ui/tokens.css` without, and `@orz/ui/embed.css` beside either | the tokens, without the page's own rules, and a reset the host's rules for tags do not get past |

A component imports the stylesheet of its own look, so an app on `tailwind.css` or `page.css` has
the look of every component it uses, and Tailwind has nothing of the package's to scan. Such an app
does not import `styles.css` as well: that brings every look into the bundle, and those `unstyled`
turned off come back.

The page's own rules belong to no component: the border and outline colours of `*`, the colours of
`body`, the font of `html` and of an element with a `lang`, the page's colour scheme, the colours of
selected text, the scroll bars, the overlayscrollbars theme, `revealBlock`'s `.anchor-flash` and what
keeps a menu or a dialog from restyling the whole page as it opens and closes. For that last one
`--removed-body-scroll-bar-size`, the width of the scroll bar an open overlay takes away, is set on
`<body>` and inherited by nothing in it; an app that reads it further down registers it once more with
`@property` and `inherits: true`, after this file. The
reset in `page.css` is Tailwind's, which every look is drawn on. `theme.css` and `tokens.css` bring
none, so a surface on either takes it from `embed.css`, or its buttons show the browser's own fill.

`theme.css` and `tokens.css` leave the page around a surface as they found it: outside it they set
variables and nothing else, on `:root`, each named `--orz-*`, so none is a host's own
(`--background`, `--radius`). The surface takes its own colour scheme, edges, selection colours and
`lang` fonts from being a root of its own, the element its store is given as `root` (see below), and
has none of the four without one. Tailwind classes of its own take Tailwind's `prefix()`, as a host
may have a `bg-card` too, and a layer after the library's. They are built apart from the host's: in the
host's own Tailwind build, `theme.css` gives the host's `bg-card` and `rounded-lg` the library's values.
`tokens.css` holds no theme key, and may go there.

`embed.css` keeps the host's rules out of the surface. A host's rule in no `@layer`, as Bootstrap and
Tailwind 3 write theirs, beats every look, which is in one: `button { padding: 0 }` takes the padding of
each `Button`. The file resets the surface's root and what is in it, and undoes there every rule in no
layer that selects by tag, the surface's own among them; one by a class or a state still wins. A host's
rules in `@layer base` it cannot undo: they lose to a look where the host's stylesheet comes first, or
where the surface's opens with the host's layers and then the library's (`@layer theme, base, orz;`).

No file a surface loads names a layer that is not the library's, so the host's keep the order the host
gives them, whichever stylesheet comes first. `tailwind.css`, `page.css` and `styles.css` order a whole
page, and are for a page of your own.

Tailwind's classes keep its names: `bg-card` draws `--orz-card`, `rounded-control`
`--orz-radius-control` and `text-ui` `--orz-text-ui`. CSS of your own reads the variable, and sets it,
on `:root` or a part, to change what every class and component draws from it. On `:root` it does so in
no `@layer`, as one before the library's, `base` among them, loses to `theme.css`. In an `@theme` block
of your own, the name without `orz-` changes the class alone.

On `page.css`, an app writes its own CSS in `@layer components` or in no layer. Both come after the
library's layers; `@layer base` comes before them. Without the Vite plugin, `page.css` is imported
before any component, as the order of the layers has to load first.

`theme.css` also declares the style tokens every component draws its shape from: control and row
heights (`--orz-spacing-control`), corners (`--orz-radius-control`, `--orz-radius-surface`), shadows,
text sizes, fonts, the focus ring and overlay motion. Its shadows are mixed from the page's
`--orz-background`, so they take the theme's hue.

`--orz-font-ui` and `--orz-font-mono` name Atkinson Hyperlegible Next and OpenMono first, then the
system's faces. No other stylesheet loads them; to draw them, import `fonts.css` as well,
and install the optional fontsource package from the install block above for the scripts
Atkinson does not draw:

```css
@import "@orz/ui/fonts.css";
```

`fonts.css` loads Atkinson Hyperlegible Next for Latin, Noto Sans for Cyrillic, Devanagari,
Greek and Vietnamese, and OpenMono for monospace Cyrillic, Greek, Latin and Vietnamese. Its
Atkinson is the library's own build: what Atkinson lacks of Latin, such as ĉ, ḍ, ŋ and IPA, is
filled in from Noto Sans, scaled and weighted to match, and its arrows, ↵ and ⏎ with them, are
drawn to its own stroke. OpenMono draws every symbol one cell wide and no ligatures, and both
faces slash the zero the same way and write the 3 with a flat top. A browser fetches a script's
file only when a page draws its characters. Until Atkinson and OpenMono come, Arial (Roboto on
Android) and, on Windows, Consolas stand in for them, set to run as wide, so few lines break
elsewhere once they do. Firefox draws in a stand-in only when it is loaded already, so a page
rendered on a server calls `load()`, before its text, on each face in `document.fonts` whose
family ends in `Fallback`. Chinese, Japanese and Korean text takes the face its `lang` names from the system, or from a font your app loads. An app with fonts of its own
sets `--orz-font-ui` and `--orz-font-mono` and skips `fonts.css`, and then bundles none of these files.
The font files are under the SIL Open Font License 1.1, whose texts sit beside them in `fonts/`.

`useOverlayScrollbars` needs the library's own stylesheet, which you import yourself, before or
after `tailwind.css` or `page.css`: `@import "overlayscrollbars/overlayscrollbars.css";`. Its bars wear the
`os-theme-orz` theme from that file. A container that resizes them keeps that theme and adds a
class of its own in `scrollbars.theme` (`"os-theme-orz wide"`), then sets its `--os-*` sizes on
`.os-scrollbar.wide`, below that file. `.wide` alone loses to the theme, which is written with
two classes so that the library's `.os-scrollbar` cannot reset it.

`PageScrollbar` is the same bar for the window, and needs neither that library nor its stylesheet.
Render it once: `<PageScrollbar area={main} gap={5} className="top-16 bottom-2" />` comes up as the page
scrolls and while the pointer is over `main`. The window goes on scrolling by itself, with no `overflow` on
`<html>` or `<body>`, so sticky parts stay put when a menu locks the page. It hides the browser's bar by
`data-orz-page-scrollbar` on `<html>`; a page rendered on a server may carry the attribute from the start,
so a platform whose bars take room lays it out once.

### Pages read from the right

`dir="rtl"` on `<html>`, or on a part of a page, is all the components need: they turn with it, their
arrow keys too, and follow a change of it. A menu, a popover or a dialog is read as the trigger that
opened it stands. A component given a `dir` of its own, or in a `DirectionProvider` of Radix's, keeps
to that.

A page from a server is drawn right from its first frame, with one part to wait for: the thumbs of a
`Slider` come as the page hydrates, as they do on any page.

### Parts, layers and the Vite plugin

The components draw their parts against a contract, `@orz/ui/contract.json`: the parts, the
class each carries and one for each value of its variant, size and intent, their short names,
and the tokens a skin may read. A component there imports its own stylesheets, its look and its
base, which stays when the look is off (its sizes, and on touch its hit area and the room beside
it), so a bundle carries the look of the components it uses. Its element carries the part's
class and its values' classes, `orz-button orz-button--variant-ghost orz-button--size-sm`, then
the caller's `className`. The look is drawn in cascade layers that come before the app's
utilities, so a class the caller gives wins over it in every state. One layer, `orz-over`, comes after
them: there a few looks colour what the caller put inside a part, as a highlighted menu row's ink does a
muted count.

```ts
// vite.config.ts
import { orz } from "@orz/ui/vite";

export default defineConfig({ plugins: [orz(), tailwindcss()] });
```

`orz()` writes the page's layer order first in `<head>` (`layers` sets another, `false` none),
turns a look off by its name (`unstyled: ["button"]`, or `true` for every look) by resolving the
component's import of it to an empty module, turns looks off for one theme at a time (`skins`,
[below](#a-look-for-one-theme)), and in `vite build` gives every class a short name,
the same in the components and in the app's CSS, writing the map to `.vite/orz-class-map.json`
in the build (`hash: false` keeps the readable names). It renames nothing in JavaScript, so a
script takes a name from `@orz/ui/names`. That build also leaves out the `data-slot` each part
carries in development and in tests, which `hash: false` keeps as well: a script finds a part by
its class, `sel("orz-button")`. It goes by the contracts of every `@orz/*` package the
app's package.json leads to, each package's own `contract.json`; `contracts` gives one outright.
It fails on a stylesheet that names an `orz-` class no contract holds or reads one by its text
(`[class*="orz-…"]`), and, in a hashed build, on one that uses a short name for a class of its own
or finds a part by its `data-slot` (`[data-slot="card"]`, unless a module of the app or of another
library writes that slot itself). Where Vite does not write the page's HTML, or without Vite,
`layerStatement()` gives the statement to put first: `@orz/ui/css/layers.css` holds the
library's four layers in their order, without the page's.

`orzui skin lint [--config <path> | --unstyled <looks>] [--contract <path>]… [<file.css>…]`, the
package's command, checks a skin the same way, and also each `var()` it reads without a fallback and
each hit area it paints, a `::before` or `::after` the part's base draws clear, against the contracts it finds as the
plugin does, or those `--contract` gives; it exits non-zero on a problem. It also names each part the
skin fills without setting the token its look hands the fill's colour down as (`--orz-background`), so a
viewer inside would draw on the page's; and, told which looks are off, by the app's Vite config or a
list, their parts that no file has a rule for. Neither fails it. Given `--config` and no file, it
checks each skin the config names in `skins`. `@orz/ui/css/<name>` are the
compiled files: each component's look, `<look>.css`, and `<look>.base.css`, `properties.css` with the
`@property` rules they read, and `all.css` with every look and its base, which `styles.css` imports.

## Theme

Importing anything from `@orz/ui` has no side effects. Creating a theme store does: it reads the
stored pref, paints it, and starts following the OS and other tabs. The store takes its themes as
input, so an app ships only the themes it passes.

```tsx
import { builtinThemes } from "@orz/themes";
import { Toaster } from "@orz/ui/components/sonner";
import { createThemeStore, ThemeProvider } from "@orz/ui/theme";

const themes = createThemeStore({
  storageKey: "app-theme",
  themes: builtinThemes,
});

createRoot(root).render(
  <ThemeProvider store={themes}>
    <App />
    <Toaster />
  </ThemeProvider>,
);
```

The store has two slots, and an app enables either or both by handing over a list for it:

- `themes` is the UI slot. Its pick paints the page.
- `terminalThemes` is the terminal slot. It may also hold terminal-only themes from
  `@orz/themes`. Without a terminal pick, the terminal follows the UI pick: same theme, color
  scheme and variant.

A store with only a UI slot still writes the UI pick's terminal tokens, so an ANSI-escape renderer
anywhere on the page works without a slot of its own. A store with only a terminal slot writes the
terminal tokens alone and leaves `color-scheme`, `.dark` and `data-theme` to the page.

The pick is one theme, a mode, an optional variant and AMOLED per slot:

```ts
store.setPref({
  ui: { theme: "catppuccin", mode: "system", variant: "frappe" },
  terminal: { theme: "dracula", mode: "dark", amoled: true },
});
```

- `mode` is `"system"`, `"light"` or `"dark"`. A theme with one palette shows that palette's side
  whatever the mode says. The pick keeps the mode asked for, so Auto is back with the next theme that
  has both; `getResolved().pick` and `useTheme().pick` say what shows.
- `variant` names one variant for the whole theme. A palette that does not define it shows its
  default, so Catppuccin Frappé under `system` is Latte by day and Frappé at night.
- `amoled: true` draws the dark side in true black wherever the pick shows it: always under
  `"dark"`, at night under `"system"`, over any variant. A theme with no dark side shows none of
  it, and picking another theme or variant keeps it, as the mode is kept.
- Every read and write normalizes the pref against the current lists: an unknown theme falls back
  to the first theme of the list the app passed, under `system`, or to following for a terminal
  pick.
- `setThemes(list)` and `setTerminalThemes(list)` replace those lists at runtime. A pick whose theme
  leaves the list comes back when the theme returns.

The store paints through one `<style data-orz-theme>` element in `<head>`, holding a single
`:root { … }` rule rendered from the data. It also toggles
`.dark` and sets `data-theme`, `data-variant`, `data-skin` and `data-terminal-theme` on the root. Given a `root` other than `<html>`, the store
keeps an element of its own, sets `data-orz-theme-root` on that root to an id unique to the store,
and scopes the rule to it, so stores on different roots never repaint each other. The rule has
plain `:root` specificity, so a stylesheet loaded later, or a `:root:root` selector, can still
retune a token for every theme.

A pick fades the page over to its theme: the browser lays a picture of the page as it was over the new
one, and the picture goes. What lies under it is the page itself, which takes presses, keys and the
wheel all the while, and none of its parts eases its own colours beside.

- The pick is in `getPref()` and in storage at once, and subscribers are told. The rule, the marks on
  the root, `getResolved()`, `getTerminal()` and the hooks' theme follow a frame or two later, when the
  browser has its picture, and subscribers are told again. So read a colour from a subscription or a
  hook, not in the line after `setPref`.
- It changes at once, with no fade, for `preview`, as the store starts and while the page loads, on a
  `root` other than `<html>`, in a frame, in a page out of sight, for a reader who asked the system for
  less motion, where a transition of the app's is on, and in a browser without view transitions or
  slow with the first: it takes Chrome 125, Safari 18 or Firefox 144.
- A part the app gives a `view-transition-name` fades with the page. It goes without its name for the
  frame or two in which the browser takes its picture, so that it is not lifted over the menu the
  theme is picked in; a transition of the app's has it, whenever it starts.
- An app that wants none sets `:root { view-transition-name: none }`.

A store with a UI slot makes its own `root` a root of its own: what is inside it wears that store's
theme, whatever the page wears, nested to any depth. The look a theme's skin draws has one exception,
[below](#a-look-for-one-theme).

- `dark:` follows the nearest root, not any ancestor's `.dark`. It is a container style query on
  `--orz-scheme`, which `<html>`, each root and `.dark` declare: Chrome 111, Safari 18 and
  Firefox 151 run it, and an older browser draws no `dark:` class at all.
- The root takes the style tokens afresh, rather than inheriting the page's, and works its shadows
  out from its own background.
- It is drawn as `<body>` is: its background, text colour, font and text size, in the base layer,
  so a class on it still wins. Classes on the root element itself answer to the page around it, so
  give the store a wrapper element and draw the box inside it.
- Overlays opened inside it portal into `store.getPortalContainer()`, an element at the end of
  `<body>` that the store marks and paints as it does the root, where nothing the root sits in
  clips them. `ThemeProvider` hands it to every `@orz/ui` overlay; one of the app's own takes it
  from `usePortalContainer()` in `@orz/ui/lib/portal-container`. A given `container` still wins.

- `useTheme()` returns `{ pref, themes, theme, colorScheme, variant, amoled, pick, skin, setPref,
  prepare }`: the UI slot's normalized pref and list, the resolved theme object, the color scheme on
  screen, the variant that side shows, whether it is drawn in AMOLED, the pick on screen (`pref.ui`,
  or a preview's, fitted to its theme), and the name of the skin on screen, `null` for the default
  look. Outside a provider it reports the default theme, light, and ignores `setPref` and `prepare`.
- `useTerminalTheme()` returns `{ following, themes, theme, colorScheme, variant, amoled, tokens }`
  for the terminal slot.
- Both also return `preview`, `customThemes` and `setCustomThemes` (below). Outside a provider the
  list is empty and the two calls are ignored.
- `useThemeSlots()` returns `{ ui, terminal }`: which slots the store has. The two hooks fall back
  where theirs is missing, so they cannot tell you.

### A look for one theme

A side of a theme may name a skin, a look of the app's own that is drawn while the side is on screen:

```ts
// vite.config.ts
orz({ skins: { retro: { unstyled: ["button", "dialog"], css: "src/retro/skin.css" } } });

// the theme
import href from "./skin.css?url";
const light = { skin: { name: "retro", href }, tokens, terminal };
```

`unstyled` lists the default looks the skin draws instead, `css` is its stylesheet, from Vite's root,
and the name is the same in both places. The plugin adds a condition on `data-skin` to the rules of
both, so the selectors of the skin say nothing about the theme. An app that names no skin gets the CSS
it had. The condition is added in Vite alone.

- The store loads `href` once for the page, the first time it is needed. Until it is there, the page
  keeps the last theme whole: `getPref()` is the new pick at once, and `getResolved()`, a following
  terminal and the hooks change when the page does. A theme without a skin shows at once, as before.
- Without `href`, the app has the stylesheet on the page already, imported from a script.
- A stylesheet that does not load leaves the theme's colours in the default look, with a warning in the
  console. The next pick or preview of the theme loads it again.
- `prepare(next)` loads what `preview(next)` would need, and shows nothing.
- A root of its own and its portal container always carry `data-skin`, empty for the default look. The
  condition reads the nearest one, and one more around it: a skin inside another look inside that same
  skin draws in the default look.

**Your own look** on the docs site has the whole of it, with a look for one part of the page.

### Theme menu

`<ThemeMenu />` from `@orz/ui/components/theme-menu` is a ready-made picker: an icon button opening
a filter box, an Auto / Light / Dark switch with Use AMOLED behind its ▾, and the themes, a theme's
variants under it once its ▾ opens them, the picked theme's open already. ☀ and ☾ after a row mark
the sides it has, the moon filled under Use AMOLED. What the pointer rests on, a row or one of its
marks (which shows that side), previews on the whole page after 500 ms; once a preview shows, the
next follows after 80 ms, and the arrow keys preview after 80 ms from the start. The pointer away
from the list for 300 ms shows the commit again. A pick commits it, as the mode row and Use AMOLED
do at once.

```tsx
<ThemeMenu />                                  // the UI pick
<ThemeMenu slot="terminal" />                  // the terminal pick, e.g. on a terminal pane
<ThemeMenu onCustomize={(id, slot) => openEditor(id, slot)} />
```

- `slot` is `"ui"` (default) or `"terminal"`. A picker whose slot the store lacks renders nothing.
  The terminal picker adds a "Same as UI" row and a Terminal only group.
- `onCustomize` adds a "Custom themes…" row, which calls it with no id, and an edit button on each
  custom theme's row, which calls it with that theme's id. The second argument is the menu's slot,
  so a new theme opened from the terminal menu is a terminal theme; a callback that takes only the
  id still fits. The app brings the editor, such as `ThemeEditor` below.

`trigger` replaces the icon button, for a toolbar with buttons of its own look. It gets the icon
the default button would show (it follows the mode in the UI picker) and the menu's name, "Theme"
or "Terminal theme", which the element should carry as its accessible name. The element goes
through Radix's `PopoverTrigger asChild`, so it must take a ref and spread the props it is given
onto a DOM element.

```tsx
<ThemeMenu
  trigger={({ Icon, label }) => (
    <button type="button" aria-label={label} title={label} className="…">
      <Icon className="size-3.5" />
    </button>
  )}
/>
```

### Custom themes

The store keeps the user's custom themes from `@orz/themes` in one list of two kinds, and lists the
ones that compose ahead of each slot's own list, in list order:

- a `CustomTheme` (no `kind`) is composed with `composeTheme` and goes into both slots. In a store with no UI slot it stays in the list and shows nowhere;
- a `CustomTerminalTheme` (`kind: "terminal"`), made of terminal colours alone, is composed with
  `composeTerminalTheme` and goes into the terminal slot only. In a store with no terminal slot it
  stays in the list and shows nowhere.

```ts
const { customThemes, setCustomThemes } = useTheme();
setCustomThemes([...customThemes, draft]);
```

- `getCustomThemes()` / `setCustomThemes(list)` on the store, typed `AnyCustomTheme`.
  `setCustomThemes` throws on an id that repeats across both kinds or that a theme in either list
  already has.
- `setThemes` and `setTerminalThemes` replace the app's own lists; the custom themes are composed
  again against them.
- A custom theme whose bases are gone stays in `getCustomThemes()` but out of the lists, so an
  editor can still show and repair it.
- The list is stored as JSON under `customStorageKey` (default `` `${storageKey}-custom` ``) and
  follows other tabs. Entries that do not have the shape of either kind, or carry a `kind` this
  version does not know, are dropped on read, and the key is only written by `setCustomThemes`.
- `persistCustomThemes: false` keeps the store away from that key altogether. The app then loads its
  list with `setCustomThemes` and saves it from `subscribe` and `getCustomThemes`, for example to its
  server.
- `persistPref: false` does the same for the pref under `storageKey`: the store never writes the
  pref and ignores other tabs' writes to it. The app then commits picks itself with `setPref`, for
  example from a URL. Until it does, the store shows the pick the paint cache last painted (the
  first theme when there is none), so it does not repaint over the [paint guard](#paint-guard).
  An app whose source holds no pick, such as a bare URL, commits its default with `setPref` rather
  than relying on the store's. The paint cache and the custom themes are unaffected.

### Custom theme editor

`<ThemeEditor />` from `@orz/ui/components/theme-editor` is the editor `ThemeMenu`'s
`onCustomize` opens: a panel docked to the right, with the page left visible and repainted with the
draft as it changes. Each side of a theme is based on a theme from the store's lists with
overrides, fully custom, or absent; its terminal colours follow the base or are edited the same
way.

A store with a terminal slot also gets terminal themes, in a layout of their own: Light and Dark
tabs, each side None, based on a palette (with its scheme and variant) or fully custom, over the
terminal colours. A terminal theme with one side serves both modes. A terminal-only store edits
terminal themes only; a store with both slots lists the two kinds in two groups, and **+ New** asks
which to make.

```tsx
const [editing, setEditing] = useState<{ id?: string; slot: "ui" | "terminal" } | null>(null);

<ThemeMenu onCustomize={(id, slot) => setEditing({ id, slot })} />
<ThemeMenu slot="terminal" onCustomize={(id, slot) => setEditing({ id, slot })} />
<ThemeEditor
  open={editing !== null}
  themeId={editing?.id}
  kind={editing?.slot}
  onOpenChange={(open) => { if (!open) setEditing(null); }}
/>
```

- `themeId` opens that custom theme; without one, with an id the store does not hold, or with a
  theme of a kind the store cannot show, the editor starts a new theme from what the page shows (a
  terminal theme from what the terminal shows).
- `kind` is the kind of that new theme. Unset, or naming a slot the store lacks, it is a UI theme
  when the store has a UI slot, else a terminal theme.
- It reads and writes the store's custom list (`customThemes` / `setCustomThemes`), so the themes
  are stored wherever the store keeps that list: under `customStorageKey`, or wherever the app saves
  it with `persistCustomThemes: false`. A kind the store cannot show is left out of the editor and
  written back untouched. Save also makes a UI theme the UI pick, and a terminal theme the terminal
  pick, leaving the UI pick alone.
- `onOpenChange(false)` comes after Save, or after the unsaved-changes prompt resolves to Discard.
  While the draft has unsaved edits it is registered with `@orz/ui/lib/unsaved-guard`, so the app's
  leave-page guard covers it. It reads clean from `onOpenChange(false)` on, so an app that navigates
  there (clears the theme from the URL, say) is not asked again.

Import… and Export carry themes as JSON files (`format: "orz-themes"`, `version: 1`). UI themes go
in `themes`, always written; terminal themes in `terminalThemes`, written only when there is one. An
entry is a custom theme without its id or kind, and every based side or terminal also carries the
colours it showed at export, so a theme whose base the importing app lacks arrives as fully custom
instead of being lost. Import follows the store's slots: a terminal theme is refused where there is
no terminal, and a UI theme arrives in a terminal-only store as a terminal theme made from the
terminal colours each side shows. `serializeThemeFile`, `parseThemeFile` and `uniqueLabel` in `@orz/ui/lib/theme-file` read and
write the format with no React or DOM, for example to validate uploads on a server.

### Preview

`preview(next)` shows a pick without committing it, and `preview(null)` shows the committed pick
again. It is what `ThemeMenu` calls on a highlight.

```ts
store.preview({ ui: { theme: "dracula", mode: "dark" } });
store.preview({ terminal: "follow" });                              // the terminal following the UI
store.preview({ ui: { theme: composeTheme(draft, themes), mode } }); // an unsaved theme
```

- A slot left out of `next` shows its committed pick. A theme passed as an object need not be in
  any list; for `ui` it must be a UI theme (`isUiTheme`), or `preview` throws.
- It paints exactly what `setPref` paints, and writes neither `storageKey` nor the paint cache, so
  other tabs and a reload see only the committed pick.
- While it is active, `getResolved()`, `getTerminal()` and the hooks report what is shown, so
  everything themed follows the preview; `getPref()` and the hooks' `pref` stay the committed pick.
- `setPref` and `dispose` clear it. A previewed theme that leaves its list falls back to the
  committed pick.

### Terminals

The terminal tokens are CSS variables (`--orz-terminal-background`, `--orz-terminal-foreground`,
`--orz-terminal-cursor`, `--orz-terminal-selection`, and `--orz-ansi-black` through `--orz-ansi-bright-white`), and
Tailwind classes such as `bg-terminal-background` and `text-ansi-red`. An ANSI-escape renderer can
use the classes directly. While the user has a terminal theme picked, the UI theme's own sixteen are
there as well, `--orz-page-ansi-black` through `--orz-page-ansi-bright-white`, for what is drawn on the
page rather than in a terminal, as a log is: `var(--orz-page-ansi-red, var(--orz-ansi-red))`. xterm.js
takes the resolved tokens:

```tsx
import { xtermTheme } from "@orz/themes";
import { useTerminalTheme } from "@orz/ui/theme";

const { tokens } = useTerminalTheme();
useEffect(() => {
  terminal.options.theme = xtermTheme(tokens);
}, [terminal, tokens]);
```

### Storage

`storageKey` holds the pref as JSON:
`{"ui":{"theme":"github","mode":"system","amoled":true},"terminal":{"theme":"dracula","mode":"dark"}}`.
A default variant, `amoled` when it is off, and a following terminal are left out.

Prefs stored by earlier versions of `@orz/ui` are read and rewritten in this shape on the next
write. A plain slug such as `solarized-dark` becomes `{ theme: "solarized", mode: "dark" }`, and
`system`, `light` and `dark` map onto the `default` theme. A pick whose variant was `amoled`
becomes `amoled: true` with no variant. An app that keeps
its old `storageKey` keeps its users' themes.

When the app keeps the pick on its server, keep `persistPref` on and hand the server's answer to
`setPref` when it arrives. Until then the store shows the copy in `storageKey`, so a reload paints
the last pick at once, and the server's answer repaints only when another device changed it. Save
the user's picks from `subscribe` and `getPref`. `persistPref: false` is for an app whose pick must
not have a second source, such as one held in the URL.

### Paint guard

Without a guard, a page in a dark theme flashes white before the bundle runs. The store caches
the declarations it painted under `paintKey` (default `` `${storageKey}-paint` ``), one per side the
slot's mode can show. `themePaintGuardScript()` returns a script that replays them before
the bundle loads, choosing the side from the OS when both are cached. The store adopts the guard's
`<style>` element when it starts. Put it in `<head>`, inline or, where
[a policy forbids that](#paint-guard-under-a-content-security-policy), in a file, and give it the same
keys and the same lists as the store:

```ts
// vite.config.ts
import { builtinThemes } from "@orz/themes";
import { themePaintGuardScript } from "@orz/ui/theme";

export default defineConfig({
  plugins: [
    {
      name: "theme-paint-guard",
      transformIndexHtml: () => [
        {
          tag: "script",
          children: themePaintGuardScript({
            storageKey: "app-theme",
            themes: builtinThemes,
          }),
          injectTo: "head-prepend",
        },
      ],
    },
  ],
});
```

There is no cache on a first visit, nor in a browser that keeps no storage. The guard then paints
what the store will: the first theme of `themes`, or of `terminalThemes` for a store with a terminal
slot alone, on the OS's side. Only that theme's colours go into the script, less those `theme.css`
already says, so the default theme adds next to nothing. Without a list the guard cannot tell, and
the page is as the stylesheet has it, light, until the store starts. It paints `<html>` alone: a store
on a `root` of its own starts with the app's script.

On the first load after an upgrade the pick is there and the cache is not. The guard then sets `.dark`
from the `` `${storageKey}-kind` `` value earlier versions stored, and the store writes the cache.

Under a theme with a [skin](#a-look-for-one-theme), the guard also sets `data-skin` and adds the skin's
stylesheet, and the first frame waits for it. This takes a script the page is parsed with, inline or a
plain `<script src>`: a later one adds the stylesheet too, and the page may be drawn before it is there.
The address is the one the store last loaded. `skins: { retro: href }` gives the current build's, for a
server that renders `<head>`, as a deploy may have removed the old file.

Under a UI pick, the guard's rule also sets `background-color: var(--orz-background)` on `<html>`, so
frames painted before the stylesheet loads already show the theme's background. The store's rule
leaves it out, so once the store starts, `body`'s background reaches the canvas as usual.

#### Paint guard under a Content Security Policy

A policy whose `script-src` leaves out `'unsafe-inline'` blocks the script above, and the page flashes
again. Either of these brings it back, with the policy as strict as it was:

- **A file of your own origin,** in `<head>` as a plain `<script src>`. The page waits for it as for a
  stylesheet. With `async`, `defer` or `type="module"`, or when another script adds it, the page may be
  drawn first. Have the build write the file, as below: a copy made by hand falls behind the library
  and your themes. An app that works offline caches it with the rest.
- **Inline, with its hash or a nonce.** `script-src` takes `'sha256-…'` with
  `createHash("sha256").update(guard).digest("base64")`, which changes whenever the script does, or
  the nonce of the response, which goes on the tag as well.

```ts
// vite.config.ts
import { createHash } from "node:crypto";
import { builtinThemes } from "@orz/themes";
import { themePaintGuardScript } from "@orz/ui/theme";

const guard = themePaintGuardScript({
  storageKey: "app-theme",
  themes: builtinThemes,
});
// Named by its contents, so no cache answers with the last version's.
const hash = createHash("sha256").update(guard).digest("hex").slice(0, 8);
const file = `theme-guard-${hash}.js`;

export default defineConfig({
  plugins: [
    {
      name: "theme-paint-guard",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: file, source: guard });
      },
      configureServer({ middlewares }) {
        middlewares.use(`/${file}`, (_request, response) => {
          response.setHeader("Content-Type", "text/javascript");
          response.end(guard);
        });
      },
      // An app under a `base` puts it before this address and the dev server's.
      transformIndexHtml: () => [
        { tag: "script", attrs: { src: `/${file}` }, injectTo: "head-prepend" },
      ],
    },
  ],
});
```

**`style-src` needs `'unsafe-inline'`,** for the store as much as for the guard: a theme's colours are
in a `<style>` they write, which no hash covers, as it changes with the pick. Without it the page has
the default theme's light and dark, which `theme.css` holds, and no other theme shows its colours, with
the app running or not. Browsers ignore `'unsafe-inline'` beside a nonce or a hash, so `style-src` takes
neither. A skin's stylesheet is a file, allowed as the app's own are.

A page that can run the script in none of these ways can have its server paint the background
instead. Given `paintCookie: "app-theme-paint"`, the store also writes the committed UI pick's
background for each side it can show to that cookie (path `/`, one year, `SameSite=Lax`).
`themePaintCookieStyle(value)` turns the cookie's value, URL-encoded or not, into CSS for a `<style>`
in `<head>`: the background and `color-scheme` on `html`, with the dark side under
`@media (prefers-color-scheme: dark)` when both are stored. A side whose colour could break out of the
rule is dropped, and a missing or malformed value gives `""`.

```ts
// a server template
const css = themePaintCookieStyle(request.cookies["app-theme-paint"]);
html`<html><head><style>${css}</style>…</head>`;
```

## For agents

The package ships its agent skill, beside every page of the docs site as Markdown, written for
this version: `node_modules/@orz/ui/skills/orz-ui/SKILL.md`, and the `docs/` next to `skills/`.
One line in your project's `AGENTS.md` points a coding agent at them:

```md
Before changing UI, read node_modules/@orz/ui/skills/orz-ui/SKILL.md and follow it.
```

`npx @tanstack/intent@latest install` can write that into your agent's configuration for you.

## Query input

A search box that colours its own query and completes it, driven by an `@orz/query` schema.
`@orz/query` is a dependency of this package, so it is installed with it; import the schema
helpers from it directly.

| Import | Contents |
|---|---|
| `@orz/ui/components/highlighted-input` | `HighlightedInput`: a one-line input whose text is painted by a mirror layer underneath, so it can be coloured while selection, undo, autofill and IME composition stay native |
| `@orz/ui/components/query-highlight` | `highlightQuery(text, parts, schema, providers)`: the spans `HighlightedInput` paints, with keys, punctuation and values coloured by verdict; `highlightCommand` for a command line; `highlightMark(kind, verdict)`: the class and attributes that make an element of your own look as a key or a value does |
| `@orz/ui/hooks/use-query-completion` | `useQueryCompletion({ schema, value, caret, providers, enabled })`: key and value completions at the caret; a `search` provider is asked after 150 ms of quiet, and its answers are cached per prefix |
| `@orz/ui/hooks/use-query-history` | `useQueryHistory({ storageKey, scope })`: past queries in localStorage, one bucket per scope, following other tabs; `record` a query where a search really ran |
| `@orz/ui/components/query-box` | `QueryBox`: the above as a combobox, with its own rows of past queries (`history`, from `useQueryHistory`) and the app's rows (jumps, words it finishes) as `RowSource`s |

```tsx
import { defineQuerySchema } from "@orz/query";
import { QueryBox } from "@orz/ui/components/query-box";
import { useQueryHistory } from "@orz/ui/hooks/use-query-history";
import { SearchIcon } from "lucide-react";

const schema = defineQuerySchema({
  qualifiers: {
    is: { value: { kind: "enum", values: ["open", "closed"] }, hint: "open or closed" },
    label: { value: { kind: "named", source: "label" }, hint: "a label name" },
  },
});

const resultsHref = (query: string) => `/search?q=${encodeURIComponent(query)}`;
const history = useQueryHistory({ storageKey: "app:search-history", scope: project.id });

<QueryBox
  schema={schema}
  providers={{ label: { options: labels?.map((name) => ({ value: name })) } }}
  value={value}
  onValueChange={setValue}
  history={history}
  queryHref={resultsHref}
  onSubmit={(query) => {
    history.record(query);
    navigate(resultsHref(query));
  }}
  renderSubmitRow={(query, option) => <div {...option}>Search for “{query}”</div>}
  leading={<SearchIcon />}
  inputProps={{ "aria-label": "Search", placeholder: "Search…" }}
/>;
```

Nothing in the panel is preselected, so Enter submits the query as typed unless the reader arrowed
onto a row; in an empty box it submits nothing, but picking the submit row there submits `""`, so
draw that row as wherever an empty query goes. Tab takes the highlighted completion, or the first
one. A `RowSource` that `completes` finishes words the schema cannot: Enter and a click take its
row's `apply` as they take a completion, and submit nothing. Escape closes the panel, and a second
Escape goes to `onEscape`. `busy` marks the input `aria-busy` while the app waits on a query it was
given. Pass `options: undefined` for a list that has not loaded: its values paint as valid rather
than flashing amber, and `onOpenChange` tells you when the box is in use, so loading can wait until
then.

A value row is its value in monospace and its hint. `renderValue` draws it as the app draws that
value elsewhere: given the option as its provider gave it, with the key and spec it is a value of,
it returns a `leading` mark for the icon's place (an avatar, centred on the icon so every row's
text still starts at one edge) and a `body` for the text (a label's chip); the hint still follows.

Past queries follow everything else in the panel: Tab loads one, Enter submits it
`from: "history"`, and Shift+Delete or its × forgets it. The box records nothing itself; `record` a
query in `onSubmit`, where the app knows a search ran.

`onSubmit` returning `false` refuses a submission: the box stays as it was, panel, highlight and
value. A box with nothing to search, one that only jumps to what a query names, leaves out
`renderSubmitRow`. Its panel then holds only its rows and opens only when there are some; Tab
still takes the first matched completion, and Enter on nothing still reaches `onSubmit`, which
refuses text that names nothing.

## Filter menu

`@orz/ui/components/filter-menu` exports `FilterMenu`: a popover with a filter box over a list of
sections, for a pick from more rows than a menu should make anyone scroll through. Focus stays in the
box, so typing always filters; ↑↓, Home and End move a highlight that `aria-activedescendant`
follows, Enter picks, Escape closes, and Tab closes and moves on. The caller does the filtering and
passes the sections in, so it decides what a match means (aliases, ids, other fields);
`@orz/ui/components/matched-text` helps with it: `matchText(text, query)` and `MatchedText` fold
case and diacritics, and mark the hit, here or in any list a query narrows.

```tsx
import { FilterMenu } from "@orz/ui/components/filter-menu";
import { MatchedText, matchText } from "@orz/ui/components/matched-text";
import { SelectButton } from "@orz/ui/components/select";

const [query, setQuery] = useState("");
const rows = FRUIT.filter((fruit) => matchText(fruit.label, query));

<FilterMenu
  query={query}
  onQueryChange={setQuery}
  sections={[{ id: "fruit", label: "Fruit", rows }]}
  selectedId={fruit}
  onSelect={(row) => setFruit(row.id)}
  renderRow={(row) => <MatchedText text={row.label} query={query} />}
  inputLabel="Filter fruit"
>
  <SelectButton placeholder="Pick a fruit">{label}</SelectButton>
</FilterMenu>;
```

The trigger that shows the pick is a `SelectButton`, from `@orz/ui/components/select`: a button
drawn as a `Select`'s trigger, so in a form it lines up with the fields beside it.

On opening, the query is cleared and the highlight rests on `selectedId`. `onHighlight(row)` reports
each highlight the user moves to, and `onHighlight(null)` a return to the committed state (the
highlight resting on `selectedId`, the pointer leaving the list, the menu closing), which is what a
live preview needs. Its second argument, `{ by }`, says what moved it: `"pointer"`, `"keys"`
(arrows and typing), or `"reset"` (opening and closing, the query clearing, `resetHighlight()`), so
a preview can wait for the pointer to rest and follow the keys at once. A control in `header` that
commits at once puts the highlight back through the `ref`'s `resetHighlight()`. Short of room, only
the list scrolls: `header` keeps its height.

Rows can carry a submenu: `getSubmenu(row)` returns its rows (ids unique across the whole menu), and
`selectedSubmenuId` checks one of them. The submenu opens beside a row the user highlights, by
pointer or keys, but not for the highlight resting on `selectedId` or on the query's first hit. →
with the caret at the end of the query enters it, ← and Escape come back, and `onHighlight` and
`onSelect` receive its rows like any other. Where the menu is read from the right, the submenu opens
on its left, and ← and → change places. The pointer can cut across other rows on its way to the
submenu without moving the highlight. A row with a submenu is a split button: clicking the row picks
it, and clicking its chevron, past the divider, opens the submenu instead. `submenuLabel(row)` names
the submenu's listbox. `openSubmenuOn="click"` opens a submenu only from its chevron or →: a
highlight then only highlights, the chevron takes a hover of its own, and moving the highlight to
another row, ← or Escape close the submenu again. The default, `"highlight"`, is the behaviour above.

A row that is a place (a project in a switcher, a page) goes by a link. `rowLink(row)` returns its
`href`, and the row is drawn as an `a` to it; or a router's link with no children, and the row is
drawn as that link. Either way it is still an option of the listbox, and a row it returns nothing
for stays a plain option.

```tsx
<FilterMenu rowLink={(page) => page.href} … />
<FilterMenu
  rowLink={(project) => <Link to="/projects/$slug" params={{ slug: project.slug }} />}
  …
/>
```

A plain click or Enter goes there and closes the menu, and `onSelect`, optional here, only hears of
it. A click with a modifier, a middle click or a right click is the browser's (a new tab, a window,
the link's own menu), and the menu stays open for the next; a row can be dragged out, onto the
bookmarks bar, as any link can. Submenu rows take links the same way.

Rows that a server answers with arrive later than the query. Pass `loading` until they are in:
after any rows already given, the list draws placeholder rows as tall as a row of text, which wait
as a `DelayedSkeleton` does, so a quick answer shows none; the list is
`aria-busy`, `empty` waits for the answer, and once typing rests a screen reader hears
`loadingLabel` (`Loading…` by default) where it would hear the count.

```tsx
<FilterMenu
  query={query}
  onQueryChange={setQuery}
  sections={[{ id: "issues", rows: issues.data ?? [] }]}
  loading={issues.loading}
  loadingLabel="Looking up issues…"
  …
/>
```

`onSelect(row, event)` closes the menu after it returns unless it calls `event.preventDefault()`:
a pick whose result comes later, where the caller closes the menu through `open` once it has, or a
row that only completes the query. The menu then keeps its focus, its query and its highlight,
which stays on the picked row until the query changes. A row marked `action: true` does something
rather than being one of the choices (`Create “…”`, a completion): it is never checked and wears no
mark.

With `selection="multiple"` each row is on or off by itself, drawn with a checkbox's look, and the
menu stays open as rows are picked. `selectedIds` lists the picked rows, the submenus' included, and
`mixedIds` the rows partly picked, a label on some of the items being edited, which draw a dash.
The component keeps no selection of its own: `event.selected` says what the pick asks the row to
become (false for a picked row, true for any other, a mixed one included), and the row changes once
the ids passed in do. A row that was in `mixedIds` as the menu opened goes mixed, picked, unpicked
and round again: on the way back `event.mixed` is true, and the caller puts it back on just the
items it was on. The highlight rests on no row until the user moves it or types, so an Enter on
opening picks nothing; after a pick by the mouse or a key it stays on that row, and after a touch or
a pen, which hover nothing, on none. Link rows are picked as actions are.

```tsx
<FilterMenu
  selection="multiple"
  selectedIds={labels}
  mixedIds={onSome}
  query={query}
  onQueryChange={setQuery}
  sections={[{ id: "labels", rows }]}
  onSelect={(row, event) => {
    setLabels((ids) =>
      event.selected ? [...ids, row.id] : ids.filter((id) => id !== row.id),
    );
    setOnSome((ids) =>
      event.mixed ? [...ids, row.id] : ids.filter((id) => id !== row.id),
    );
  }}
  renderRow={(row) => <MatchedText text={row.label} query={query} />}
  inputLabel="Filter labels"
>
  <Button variant="outline">Labels</Button>
</FilterMenu>
```

In a `Toolbar` its trigger is a `ToolbarMenuButton`, the button a `ToolbarMenu` draws (an icon, its
words, its `value` and a ▾), whose words hide to fit while it keeps its size:

```tsx
<FilterMenu … listLabel="Assignee" toolbarValue={assigned}>
  <ToolbarMenuButton icon={<UserIcon />} label="Assignee" value={assigned} />
</FilterMenu>
```

Opening a `FilterMenu` in a `Toolbar` moves nothing, and an open one stays where it stood, on the bar
or in the `⋯`, however its picks change its trigger's width, and is laid out again once it has
closed. Its surface stays put while
the pointer is on it or near it, so a pick that moves the trigger (the bar folding a part before it,
a row of badges before it growing) moves no row out from under the pointer; once the pointer has
gone, it slides over to the trigger. The hold is `usePointerHold` from
`@orz/ui/hooks/use-pointer-hold`, for a part of an app's own that moves as it is used.

## Jumps under pinned bars

`useScrollInsets` from `@orz/ui/hooks/scroll-insets` is told which bars are pinned over the page, and
every `scrollIntoView`, anchor and `revealBlock` then lands clear of them, and of an on-screen
keyboard. Typing in a bar, or selecting text in it or right beside it, does not scroll the page. It
writes the page's `scroll-padding`, and measures the bars itself as they come, go and grow. What an
editor of `@orz/ui-codemirror` opens beside the caret keeps clear of them too.

```tsx
import { useScrollInsets } from "@orz/ui/hooks/scroll-insets";

useScrollInsets({
  top: [header, { ref: toolbar, gap: 20 }],
  bottom: [composer],
});
```

An entry is a bar's ref, or `{ ref, gap }` where the bar fades out the text beside it: `gap` is how
far the fade runs past the bar, in pixels, below one at the top and above one at the bottom. Add no
element of the fade's own. A `StickyTitle` is given by its ref alone.

A field in such a bar that takes the focus moves no page either. Safari on an iPhone would scroll the
page behind to it, and leave it there: `useVisualViewportInsets` keeps it from that in every bar that is
marked `data-vv-follow` or pinned near the top of the window, and `SearchInput`, `QueryBox`,
`ToolbarSearch`, a `Dialog`, a `Sheet` and a `Popover` do for themselves. `useFocusInPlace` from `@orz/ui/lib/focus-in-place` does it for a
field of an app's own without that hook.

## A picture the reader chose

`usePictureUrl(file)` from `@orz/ui/hooks/use-picture-url` is the address to draw a chosen, dropped or
pasted file from:

```tsx
const [file, setFile] = useState<File>();
const src = usePictureUrl(file);

<FileDrop accept="image/*" onFile={setFile}>
  <Avatar>
    <AvatarImage src={src} alt="Your avatar" />
  </Avatar>
  <FileDropTrigger>Upload…</FileDropTrigger>
</FileDrop>;
```

The address is only a picture wherever it is opened, from the browser's own menu or in a tab, whatever
the file is and whoever made it: an SVG's scripts do not run there and nothing it names is fetched. It
is given back when the file changes or the component goes, and is undefined until it is there: an SVG
is read first. A file that no browser draws fails in its `<img>`, as it would anyway. Outside a
component, `pictureUrl(file)` from `@orz/ui/lib/picture` returns the `url`, a promise for an SVG, and
a `revoke`; `svgPicture(bytes)` is the address of an SVG already read. An app with a content policy
allows `blob:` and `data:` in `img-src`.

## A control at a link's end

`LinkChip`, from `@orz/ui/components/link-chip`, takes an `action`: one control of its own at the
chip's end, a `LinkChipAction` or a menu whose trigger is one. A press on the words goes to the place,
a press on the icon does the other thing.

```tsx
import { LinkChip, LinkChipAction } from "@orz/ui/components/link-chip";

<LinkChip
  href="/files/guide.md"
  icon={FileTextIcon}
  action={
    <LinkChipAction asChild aria-label="Download guide.md" tooltip="Download">
      <a href="/files/guide.md?raw" download>
        <DownloadIcon />
      </a>
    </LinkChipAction>
  }
>
  guide.md
</LinkChip>;
```

- With a pointer that hovers, the action slides out over the words after the link while the pointer or
  the focus is on either, and while a menu it opens is open. At the end of a line with no room for it,
  it stands over the end of the link's own words. It moves nothing, and scrolls nothing.
- It covers those words with `--orz-background`, so a surface of the app's own that fills itself hands
  its colour down in that variable, as the library's do.
- On touch it stands in the line after the link, always there, and goes to the next line with the
  link's last word.
- `className`, `ref` and every other prop stay the link's. With no `action`, or `null`, the chip is the
  link alone.

## Colour picker

`ColorPicker` is the panel, rendered inline; `ColorPickerPopover` puts it behind a trigger that
shows the value, or behind your own trigger passed as `children`. Its own is as tall as an `Input`;
`size` takes another of a `Button`'s text sizes, `sm` for one on every row of a list. Both come from
`@orz/ui/components/color-picker`. The colour maths they use is `@orz/ui/lib/color`: `parseColor`,
`formatColor`, `gamutOf`, `mapToSrgb`, `maxChroma` and `contrastRatio`, on oklch values.
`maxChroma(l, h, gamut)` is the largest chroma at a lightness and hue that stays inside `"srgb"` or
`"p3"`.

```tsx
import { ColorPickerPopover } from "@orz/ui/components/color-picker";

<ColorPickerPopover
  value={token}
  onValueChange={preview}
  onValueCommit={save}
  format="oklch"
  contrastWith={background}
  contrastLabel="background"
  swatches={[{ label: "This theme", colors: tokens }]}
/>;
```

- `value` is any CSS colour. The panel follows it, except that the parent echoing the panel's own
  output changes nothing, so the panel keeps full precision between strings.
- `onValueChange` fires on every drag frame and every keystroke that parses; `onValueCommit` when
  an interaction ends (pointer release, a keyboard step, Enter or blur, a swatch, the eyedropper).
  Preview on change, save on commit.
- The output keeps the incoming value's format when that is oklch, hex, rgb or hsl, and is oklch
  otherwise; `format` pins it. hex, rgb and hsl cannot leave sRGB, so they are gamut-mapped.
  `alpha={false}` makes every output opaque.
- Three picking surfaces, all at the current hue:
  - `oklch`: lightness up, and across, chroma as a share of the largest chroma the `gamut` holds at
    that lightness, so every point is a colour inside it. A colour beyond the gamut sits pinned to
    the right edge with a dashed ring, and keeps its value until the area is touched.
  - `absolute`: lightness up, and across, chroma itself, the axis fitted to the hue's Display P3
    wedge. The sRGB and P3 edges are drawn, and past P3 is a faded veil. It is the surface for exact
    chroma and for colours outside sRGB.
  - `hsv`: the HSV square.

  The default is `oklch` when the output is oklch and `hsv` otherwise; `surfaces` limits them, and
  `surface` with `onSurfaceChange` controls the choice if you want to persist it.
- `gamut` (`"srgb"`, the default, or `"p3"`) bounds the `oklch` surface and the chroma lock.
- `resetValue` shows a reset button beside the text field that commits that value. The prop is not
  `defaultValue`, which React reads as an uncontrolled input's initial value.
- The chroma lock, a toggle beside the hue slider on the oklch surfaces, keeps chroma's share of
  the gamut's maximum while the hue slider or the L and H fields move, so a vivid colour stays
  vivid instead of falling out of the gamut. `chromaLock` / `defaultChromaLock` /
  `onChromaLockChange` control it.
- `extra` renders at the bottom of the panel, for a consumer's own controls.

Importing either entry point brings in [culori](https://culorijs.org) (about 9 KB gzipped, only the
modes the picker uses); nothing else in `@orz/ui` does.

## Media controls

`MediaControls`, from `@orz/ui/components/media-controls`, is the control bar under a media frame:
play, time, seek, volume, speed, picture-in-picture and fullscreen, in that order. It plays nothing
itself; the player passes the values in and acts on the callbacks. `@orz/ui-asciinema`'s cast
player and `@orz/ui-content`'s `VideoPlayer` and `AudioPlayer` draw it.

```tsx
import { MediaControls } from "@orz/ui/components/media-controls";

<MediaControls
  playing={playing}
  time={time}
  duration={duration}
  speed={speed}
  onToggle={toggle}
  onSeek={seek}
  onSpeed={setSpeed}
  buffered={[[0, 42]]}
  volume={{ level, muted, onLevel: setLevel, onMute: toggleMute }}
  fullscreen={{ active: fullscreen, onToggle: toggleFullscreen }}
  portal={fullscreen ? frame : undefined}
/>;
```

- `time` and `duration` are seconds. A `duration` that is not finite, as a recorded WebM reports
  until it has been read to the end, disables the seek track and shows the time alone.
- Dragging the seek track moves only the time shown; `onSeek` fires once, on release, and a value
  within a step of the end snaps to the end.
- `markers` are ticks over the track: a press on one seeks to its time, and a drag that starts on
  one drags the progress, as it does from anywhere on the track. `buffered` ranges are shaded behind
  the played range.
- `volume`, `fullscreen` and `pictureInPicture` are each one object of value and handler; leave one
  out and its control is not drawn. `onLevel` only reports a level: whether dragging a muted
  volume unmutes is the player's call.
- Narrow, the bar folds rather than run past its end: volume first becomes one button that opens a
  popover with a vertical slider and the mute button; then the speed and picture-in-picture move
  into a ⋯ menu before full screen, which stays; last, the length after the time drops. Each switch
  is a container query over both forms, so nothing is measured.
- `portal` is where the popover, the speed list, the ⋯ menu and the tooltips render: the frame,
  while it is fullscreen, or they would open outside it. `MEDIA_SPEEDS` lists the speeds offered, and a speed
  outside it joins the list. `formatTime(seconds, long?)` writes `m:ss`, or `h:mm:ss`.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui/components/<name>` | `avatar`, `badge`, `banner`, `board`, `breadcrumb`, `button`, `card`, `checkbox`, `color-picker`, `confirm-dialog`, `copy-button`, `description-list`, `dialog`, `dropdown-menu`, `empty-state`, `field`, `file-drop`, `file-tree`, `filter-menu`, `frame`, `group-heading`, `highlighted-input`, `hover-card`, `info-popover`, `inline-code`, `input`, `kbd`, `label`, `link-card`, `link-chip`, `list`, `load-failure`, `load-more`, `masthead`, `matched-text`, `media-controls`, `meter`, `modal-page`, `nav-list`, `number-input`, `page-scrollbar`, `pane`, `password-input`, `popover`, `preview-card`, `query-box`, `query-highlight`, `radio-group`, `reorder`, `save-bar`, `search-input`, `segmented-control`, `select`, `selection-action`, `selection-bar`, `separator`, `sheet`, `skeleton`, `slider`, `sonner`, `split-button`, `sticky-title`, `switch`, `tab-nav`, `table`, `tabs`, `text-link`, `textarea`, `theme-editor`, `theme-menu`, `timestamp`, `toggle`, `toolbar`, `tooltip`, `tree`, `unsaved-changes-dialog`, `window` |
| `@orz/ui/hooks/<name>` | `scroll-insets`, `use-cloned-edge-room`, `use-element-height`, `use-media-query`, `use-overlay-scrollbars`, `use-paged-append`, `use-picture-url`, `use-pointer-hold`, `use-query-completion`, `use-query-history`, `use-selection`, `use-slash-shortcut`, `use-sweep-select`, `viewport-chrome` |
| `@orz/ui/lib/<name>` | `bidi`, `board-places`, `cell-width`, `cell-width-table`, `clipboard`, `collision-padding`, `color`, `direction`, `edge-scroll`, `file-tree`, `fine-pointer`, `focus-in-place`, `focus-return`, `keyboard`, `layout-viewport`, `link`, `open-state`, `open-word`, `other-window`, `page-hold`, `page-scrollbar`, `picture`, `pinned`, `platform`, `portal-container`, `read-layout`, `reorder-places`, `scroll-lock`, `scroll-map`, `selectable`, `slide-click`, `standing-direction`, `standing-listeners`, `steady-rect`, `tag-color`, `text-metrics`, `theme-file`, `toast-clearance`, `toast-region`, `tree-rows`, `tree-window`, `under-overlays`, `unsaved-guard`, `utils`, `viewport-strips`, `wrap-hang` |
| `@orz/ui/names` | `cls`, `sel`, `partClass`, `readPart`: the class names the components carry, as the build spells them (readable, or short in a hashed build); `namesOf`: the same four for another contract's parts; `slotOf`, `setSlot`: a part's `data-slot`, which a hashed build leaves out |
| `@orz/ui/vite` | `orz`, `layerStatement`, `OrzOptions`: the Vite plugin that orders the layers, turns a part's look off and gives the classes short names in a build |
| `@orz/ui/theme` | `createThemeStore`, `ThemeProvider`, `useTheme`, `useTerminalTheme`, `useThemeSlots`, `syntaxSlots`, `DEFAULT_SYNTAX`, `themePaintGuardScript`, `themePaintCookieStyle`, `normalizePref`, `parseStoredPref`, types (the theme data types re-exported from `@orz/themes`) |
| `@orz/ui/tailwind.css` | for an app on Tailwind: `theme.css` and the page's own rules |
| `@orz/ui/page.css` | for an app without Tailwind: the layer order, a reset, the tokens and the page's own rules, as plain CSS |
| `@orz/ui/styles.css` | for a page that loads its stylesheets itself: `page.css` and every look |
| `@orz/ui/tokens.css` | the tokens alone (the `default` theme), as plain CSS |
| `@orz/ui/embed.css` | for a surface on someone else's page: a reset for its own element, and the host's rules for tags undone there, as plain CSS |
| `@orz/ui/fonts.css` | Atkinson Hyperlegible Next, Noto Sans and OpenMono, the faces `--orz-font-ui` and `--orz-font-mono` name first |
| `@orz/ui/theme.css` | the tokens (the `default` theme) and custom variants, for Tailwind, without the page's own rules |
| `@orz/ui/css/<name>` | `all.css`, `avatar.base.css`, `avatar.css`, `badge.base.css`, `badge.css`, `banner.base.css`, `banner.css`, `board.base.css`, `board.css`, `breadcrumb.base.css`, `breadcrumb.css`, `button.base.css`, `button.css`, `card.base.css`, `card.css`, `checkbox.base.css`, `checkbox.css`, `color-picker.base.css`, `color-picker.css`, `copy-button.base.css`, `copy-button.css`, `description-list.base.css`, `description-list.css`, `dialog.base.css`, `dialog.css`, `dropdown-menu.base.css`, `dropdown-menu.css`, `embed.css`, `empty-state.base.css`, `empty-state.css`, `field.base.css`, `field.css`, `file-drop.base.css`, `file-drop.css`, `file-tree.base.css`, `file-tree.css`, `filter-menu.base.css`, `filter-menu.css`, `frame.base.css`, `frame.css`, `group-heading.base.css`, `group-heading.css`, `highlighted-input.base.css`, `highlighted-input.css`, `hover-card.base.css`, `hover-card.css`, `info-popover.base.css`, `info-popover.css`, `inline-code.base.css`, `inline-code.css`, `input.base.css`, `input.css`, `kbd.base.css`, `kbd.css`, `label.base.css`, `label.css`, `layers.css`, `link-card.base.css`, `link-card.css`, `link-chip.base.css`, `link-chip.css`, `list.base.css`, `list.css`, `load-failure.base.css`, `load-failure.css`, `load-more.base.css`, `load-more.css`, `masthead.base.css`, `masthead.css`, `matched-text.base.css`, `matched-text.css`, `media-controls.base.css`, `media-controls.css`, `menu-sheet.base.css`, `menu-sheet.css`, `meter.base.css`, `meter.css`, `modal-page.base.css`, `modal-page.css`, `nav-list.base.css`, `nav-list.css`, `number-input.base.css`, `number-input.css`, `page-scrollbar.base.css`, `page-scrollbar.css`, `page.css`, `pane.base.css`, `pane.css`, `password-input.base.css`, `password-input.css`, `popover.base.css`, `popover.css`, `preview-card.base.css`, `preview-card.css`, `properties.css`, `query-box.base.css`, `query-box.css`, `query-highlight.base.css`, `query-highlight.css`, `radio-group.base.css`, `radio-group.css`, `reorder.base.css`, `reorder.css`, `save-bar.base.css`, `save-bar.css`, `search-input.base.css`, `search-input.css`, `segmented-control.base.css`, `segmented-control.css`, `select.base.css`, `select.css`, `selection-action.base.css`, `selection-action.css`, `selection-bar.base.css`, `selection-bar.css`, `separator.base.css`, `separator.css`, `sheet.base.css`, `sheet.css`, `skeleton.base.css`, `skeleton.css`, `slider.base.css`, `slider.css`, `sonner.base.css`, `sonner.css`, `split-button.base.css`, `split-button.css`, `sticky-title.base.css`, `sticky-title.css`, `switch.base.css`, `switch.css`, `tab-nav.base.css`, `tab-nav.css`, `table.base.css`, `table.css`, `tabs.base.css`, `tabs.css`, `text-link.base.css`, `text-link.css`, `textarea.base.css`, `textarea.css`, `theme-editor.base.css`, `theme-editor.css`, `theme-menu.base.css`, `theme-menu.css`, `timestamp.base.css`, `timestamp.css`, `toggle.base.css`, `toggle.css`, `tokens.css`, `toolbar.base.css`, `toolbar.css`, `tooltip.base.css`, `tooltip.css`, `tree.base.css`, `tree.css`, `window.base.css`, `window.css` |
| `@orz/ui/contract.json` | the parts, their classes and short names, the pseudo-elements their bases draw, the parts their looks draw nothing on, the tokens their looks hand down, and the tokens a skin may read |

`UnsavedChangesDialog` only renders the prompt, and the blocker belongs to your router. Its JSDoc
shows the TanStack Router wiring. Register the work that can be lost with `useDirtySource()` from
`@orz/ui/lib/unsaved-guard`.
