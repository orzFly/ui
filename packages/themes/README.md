# @orz/themes

Theme palettes for `@orz/ui` and for terminals, as plain data, with the pure functions that resolve,
render and compose them. The package has no React, no DOM and no dependencies. `@orz/ui`'s theme
store paints these themes; anything else can read them too.

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/themes
```
<!-- /generated -->

## Model

A theme has a palette per color scheme, and a palette can have variants:

```ts
const theme: Theme = {
  id: "solarized",
  label: "Solarized",
  light: { tokens: { … }, terminal: { … }, syntax: "solarized-light" },
  dark: {
    tokens: { … },
    terminal: { … },
    syntax: "solarized-dark",
    variants: { amoled: { label: "AMOLED", tokens: { background: "oklch(0 0 0)", … } } },
  },
};
```

- `light` and `dark` are the color scheme, the same axis as CSS `color-scheme`. A theme has at
  least one of them.
- Every palette carries two token groups. `tokens` are the UI custom properties `@orz/ui` paints
  with (`background`, `primary`, `sidebar-border`, …), as `oklch()` or hex. `terminal` holds a
  terminal's own background, foreground, cursor and selection and the 16 ANSI colours, as
  `#rrggbb` or `#rrggbbaa`, because terminal sources publish hex and xterm.js does not parse
  `oklch()`.
- A page is built of five layers: a shell (`sidebar`), the paper on it (`background`), the groove cut
  into the paper (`muted`), the block standing in a groove (`card`) and what floats (`popover`). A
  built-in theme names only the colours that are its own, and the rest are mixed from them in OKLab,
  in the same shares for each: on a light side the groove, the block, the rule and the ink, on a dark
  one the ink and one ground, its darkest, which is the shell. The fill of a highlight (`accent`,
  `secondary`, `sidebar-accent`) is a share of the ink too, so no theme has a highlight colour of its
  own. A palette written whole, an app's own theme or a custom one made from scratch, is drawn as it is.
- `syntax` is the shiki theme `@orz/ui-code` highlights with: the name of one in pierre's bundled
  collection, or a `TextMateTheme` object drawn for the palette, which `@orz/ui-code` registers
  under its `name`. `textMateTheme()` builds one from a page and a few role colours. Without
  `syntax`, code uses pierre's own colours. A theme object drawn for a built-in palette holds
  every colour to 4.5:1 on the page, cards and popovers code sits on, save a few
  `test/palettes.ts` lists; the library's own light palettes, on which pierre-light's colours fall
  short of that, draw pierre-light's own rules with each colour darkened, its hue kept, until it
  holds there and on a diff's changed lines.
- `skin` names a look of the app's own that `@orz/ui`'s theme store draws the side in, with the
  address of its stylesheet: `{ name: "retro", href }`. It is the same under every variant and in
  AMOLED, and `composeTheme` gives a custom side the skin of its base. No built-in theme has one, and
  a theme file carries none.
- A variant is a partial override of one palette's tokens, and it is chosen for the whole theme:
  a palette without it shows its default. An id means the same on both sides of a theme, so both
  palettes give it the same label. A picker lists `default` first, under the theme's
  `defaultVariantLabel` or "Default".
- AMOLED is part of the pick rather than a variant, and every dark side can be shown in it, under
  any variant: `amoled()` derives it from the variant shown. A dark palette may declare its own,
  tuned form under `variants.amoled` (`AMOLED_VARIANT`), as above, which its default variant then
  shows instead.
- A **terminal-only theme** (`TerminalTheme`) has terminal tokens and no UI tokens. It can be
  picked for a terminal, and it can be used before a UI mapping for it exists. Every `Theme` is
  also a `TerminalTheme`, so a terminal can follow any UI theme.

Themes are plain JSON with no functions or classes, so a theme built by hand, imported or composed
can be stored, sent and compared like a built-in one.

## Themes

`builtinThemes` lists every built-in theme. Each one is also its own module, so an app that ships
three themes bundles three:

```ts
import { dracula } from "@orz/themes/themes/dracula";
import { github } from "@orz/themes/themes/github";
```

<!-- generated:themes by scripts/readme.ts: run `pnpm fmt` after changing a built-in theme -->
| Theme | Import | Light | Dark |
|---|---|---|---|
| Tessera | `defaultTheme` (`default`) | ✓; Blue, Indigo, Violet, Teal, Green, Amber, Vermilion, Crimson | ✓; Blue, Indigo, Violet, Teal, Green, Amber, Vermilion, Crimson |
| Warm Ink | `warmInk` (`warm-ink`) | ✓ | ✓ |
| Kabushiki | `kabushiki` | ✓; Ai, Enji, Tokiwa, Kaki, Edomurasaki | ✓; Ai, Enji, Tokiwa, Kaki, Edomurasaki |
| Picotera | `picotera` | Pico | Tera |
| Solarized | `solarized` | ✓ | ✓ |
| Visual Studio | `vs` | ✓ | ✓ |
| GitHub | `github` | ✓ | ✓ |
| Catppuccin | `catppuccin` | Latte; Mocha (Gray), Frappé (Gray), Macchiato (Gray) | Mocha; Frappé, Macchiato, Mocha (Gray), Frappé (Gray), Macchiato (Gray) |
| Gruvbox | `gruvbox` | ✓ | ✓ |
| Prohibitorum | `prohibitorum` | ✓; Nord, Sand, Matcha, Sakura, Lavender, Lagoon, Citrus | ✓; Nord, Sand, Matcha, Sakura, Lavender, Lagoon, Citrus |
| Dracula | `dracula` |  | ✓ |
| Nord | `nord` |  | ✓ |
| Tokyo Night | `tokyoNight` (`tokyo-night`) |  | ✓ |
| One Dark | `oneDark` (`one-dark`) |  | ✓ |
| Monokai | `monokai` |  | ✓ |
| Afterglow | `afterglow` |  | ✓ |

Every dark side can be shown in AMOLED.
<!-- /generated -->

Catppuccin has one light flavour and three dark ones, so its light side is always Latte and its
variants pick the dark flavour: Mocha (the default), Frappé and Macchiato, then each again as Gray,
where every background and text colour is the neutral grey of the same OKLab lightness, Latte
included. Every colour it names is the published one, with no value adjusted, so a few of its pairs sit below
the contrast floors the tests hold every other theme to; `test/palettes.ts` lists them.

Prohibitorum's variants are the colour schemes of [Prohibitorum](https://github.com/TundraWork/Prohibitorum)'s
console, in its order: Graphite (the default), Nord, Sand and Matcha, then Sakura, Lavender, Lagoon
and Citrus, each repainting both sides; as with Catppuccin's Mocha, only Graphite's dark side
declares its AMOLED form. They paint its colours as the browser resolves them, so Citrus's yellow primary is a fill
too light to read as text and Graphite keeps a light sidebar ring; the tests list both. The layers are
mixed from its colours as every theme's are, in place of its own page, sidebar and accent. Prohibitorum
draws a field's edge with its border, so `input` is the border mixed toward
the foreground until it clears 3:1. Prohibitorum has no code or terminal colours, so each
scheme carries its own syntax theme and ANSI colours, drawn for its page; Matcha, Nord and
Lavender, whose pages are Everforest's, Nord's and Catppuccin's, take that family's accents.
Every syntax colour clears 4.5:1 on the page, each normal ANSI colour 4.5:1 and each bright one
3:1. `src/prohibitorum.ts` holds the mapping and what it derives.

Kabushiki dresses the page as a Japanese company's portal: a grey page with white cards and crisp
rules. Each variant's primary is a traditional colour at
its value in the [和色大辞典](https://www.colordic.org/w) list, save Kaki, darkened to read as text,
and the neutrals lean a trace toward its hue.

To add a theme, write a module in `src/themes/`, its tokens through `layered()` (`src/layers.ts`), whose
types say which colours a side names, and add it to `builtinThemes` in `src/builtin.ts`
and to the exports in `src/index.ts`. The tests check every palette's tokens, its contrast, its
syntax theme and its JSON round trip.

## Functions

- `resolvePalette(theme, scheme, variant?, { amoled? })` returns the palette with the variant
  applied, or null when the theme has no palette for that scheme. An unknown variant resolves to
  `default`. With `amoled: true` a dark side is shown in AMOLED: its own `variants.amoled` under the
  default variant, otherwise `amoled()` over the variant; the light side ignores it. The result's
  `amoled` says whether it was. `resolveTerminal` does the same for terminal tokens and accepts
  terminal-only themes; in AMOLED only its background goes black, unless the side declares its own
  form.
- `schemesOf(theme)`, `variantsOf(theme)` and `isUiTheme(theme)` describe a theme for a picker.
- `renderDeclarations(tokens, scheme)` and `renderTerminalDeclarations(terminal)`
  return the CSS declarations for a rule body (`color-scheme: dark; --orz-background: …;`). After the
  UI tokens come `--orz-ground-c` and `--orz-ground-h` from `groundOf(tokens)`: the page's OKLCh chroma and
  hue, which `@orz/ui`'s keys and wells take while stepping their lightness from the card, so a
  palette with a white card and a tinted page draws its keys in the page's hue. A page with no hue,
  or one written in a form other than hex or `oklch()`, gives `initial`, and the keys keep the
  card's own.
- `amoled(palette)` derives the AMOLED form of a dark palette, from `oklch()` and `#rrggbb` values.
  The page becomes pure black, and with it what lies under it, the shell round it and the groove cut
  into it. What stands on it (`card`, `popover`), its highlights, fills and opaque borders
  (`accent`, `secondary`, `border`, `marker`, …) keep their contrast with it
  instead, and the sidebar's with the sidebar as well, so a card or a hovered row reads as
  clearly on black as on the dark palette. Every token keeps its hue and chroma. Text, primary,
  chart, tag, diff and ring tokens, and values carrying alpha, stay as they are, and the terminal
  background becomes `#000000`. `resolvePalette` calls it for a side that declares no form of its
  own; a theme declares one with `variants: { amoled: amoled(palette) }`, spreading over the result
  to retune a token.
- `composeTheme(custom, themes)` turns a `CustomTheme` into a `Theme` against the current list.
  Each side either bases on a theme (`{ base: { theme, variant? }, tokens? }`) and overrides some
  tokens, or is detached (`{ tokens, terminal }`) and owns all of them. A side's terminal can base
  on any theme in the list, terminal-only ones included, with an optional `scheme`. A side whose
  base is missing is dropped, and the result is null when no side is left. Compose again whenever
  the list changes, so a custom theme follows its base.
- `composeTerminalTheme(custom, themes)` does the same for a `CustomTerminalTheme`
  (`kind: "terminal"`), a custom theme made of terminal colours alone. Each side is a
  `CustomTerminal`, resolved exactly as a UI side's terminal is, and the result is a
  `TerminalTheme` whose palettes carry `terminal` only. A `CustomTheme` has no `kind`, or
  `kind: "ui"`; `isCustomTerminalTheme(custom)` tells the two apart in an `AnyCustomTheme` list.
- `markerOf({ primary, muted, background })` is the marker fill, which a `marker` badge is drawn
  on, for a palette that names none: `primary` tinted into `muted`, as far as `primary` on it keeps
  4.5:1. A custom side saved before `marker` existed gets it this way.
- `selectionOf(tokens, seed?)` is the selected-text fill for a palette that names none: the seed
  (an editor theme's selection, `#rrggbbaa` included) or `primary` at 25% over the page, moved in
  lightness until it stands `SELECTION_APART` (an OKLab distance) off the page, a card, a popover,
  `muted` and the sidebar, as far as `foreground` on it keeps 4.5:1. A custom side saved before
  `selection` existed gets it this way, with `foreground` as its `selection-foreground`.
- `tagColorsOf({ background, muted, foreground }, scheme)` is the nine tag colours (`tag-red` …
  `tag-gray`) for a palette that names none. Every palette uses the same hues, `TAG_HUES`, so a
  `blue` tag is blue under every theme; the palette decides lightness and chroma. Each colour steps
  away from the page, on a dark side from the groove (`muted`), until its text reads at 4.65:1 on its
  own fill, which `tagFill(ink, ground, scheme)` mixes from the colour and that ground by the scheme's
  `TAG_FILL` share; `gray` takes the
  foreground's hue and at most a trace of its chroma. A custom side saved before the tag colours
  existed gets them this way. `TAG_COLORS` lists the names in order, and `tagBlend(hue, chroma)`
  says where any other colour falls among them: between two hue-adjacent names, then part of the way
  toward `gray`.
- `xtermTheme(terminal)` maps terminal tokens onto xterm.js's `ITheme` field names:
  `terminal.options.theme = xtermTheme(tokens)`.
- `contrastRows(tokens, scheme)`, from `@orz/themes/contrast`, measures a palette against
  `CONTRAST_CHECKS`: the token pairs this package's tests hold every built-in theme to, each with
  its WCAG floor (4.5:1 for text, selected text, a marker badge's text and a tag's text on its
  own fill, 3:1 for a field's edge, a focus ring, the bar on a highlighted row, the current tab's edge
  and a chart's series). `scheme` picks the share of a tag's colour in its fill, a surface written
  `tag-fill`. A row carries the pair, its ratio and its floor, so a theme editor or a test of your
  own palette can list what falls short.

## Entry points

| Import | Contents |
|---|---|
| `@orz/themes` | `builtinThemes`, each built-in theme, the functions above but `contrastRows`, `TOKEN_NAMES`, `TERMINAL_TOKEN_NAMES`, `LATE_TOKEN_NAMES`, `DEFAULT_VARIANT`, types |
| `@orz/themes/contrast` | `contrastRows`, `CONTRAST_CHECKS`, `ContrastCheck`, `ContrastRow`, `ContrastSurface` |
| `@orz/themes/themes/<name>` | `afterglow`, `catppuccin`, `default`, `dracula`, `github`, `gruvbox`, `kabushiki`, `monokai`, `nord`, `one-dark`, `picotera`, `prohibitorum`, `solarized`, `tokyo-night`, `vs`, `warm-ink` |

## Sources

The UI tokens were ported from `@orz/ui`'s earlier stylesheet. The terminal tokens come from each
theme's upstream terminal palette; `terminal-background` and `terminal-foreground` are the
background and foreground the theme publishes, so a terminal sits on the page, on a dark side a step
under it. Where upstream
sets no cursor, the cursor is the foreground (Monokai takes its editor cursor, `#f8f8f0`), and
where it sets no selection, the selection is VS Code's fallback.

Afterglow is a terminal scheme with no UI of its own, so its UI tokens were drawn here: its
neutral greys for the surfaces, its amber for the accent, and its red, green, orange and magenta
lifted in lightness until they clear the contrast floors as status text and chart series. Its code
colours are its Sublime Text theme's, the editor scheme the terminal one was made from.

A ported theme's selected text on the page is its editor selection, the terminal's, laid over the
page and darkened or lightened by `selectionOf` where it all but vanished into a fill: Solarized's
and One Dark's into `muted`. Catppuccin's is Mauve rather than Overlay 2, which on Latte matches
Surface 0, and Picotera's and Prohibitorum's are their own `primary` tinted into the page.

| Theme | Terminal palette | Licence |
|---|---|---|
| Tessera, Kabushiki, Warm Ink, Visual Studio | [VS Code Light+ / Dark+ defaults](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/terminal/common/terminalColorRegistry.ts) | MIT |
| Picotera | derived from its own hues (see the module) | — |
| Solarized | [Solarized](https://github.com/altercation/solarized) | MIT |
| GitHub | [primer/github-vscode-theme](https://github.com/primer/github-vscode-theme) 6.3.5 | MIT |
| Catppuccin | [catppuccin/palette](https://github.com/catppuccin/palette) 1.8.0, UI tokens too | MIT |
| Gruvbox | [morhetz/gruvbox](https://github.com/morhetz/gruvbox), medium contrast | MIT/X11 per its README; the repository has no licence file |
| Dracula | [Dracula spec](https://github.com/dracula/spec) | MIT |
| Nord | [nordtheme/alacritty](https://github.com/nordtheme/alacritty) | MIT |
| Tokyo Night | [folke/tokyonight.nvim](https://github.com/folke/tokyonight.nvim) "night" | MIT header on the generated extras; the repository is Apache-2.0 |
| One Dark | [One Dark Pro](https://github.com/Binaryify/OneDark-Pro) | MIT |
| Prohibitorum | none upstream; Tailwind CSS 4.3.3's palette, UI tokens from [Prohibitorum](https://github.com/TundraWork/Prohibitorum) `6d3bc42` (see `src/prohibitorum.ts`); code and terminal colours drawn here, Matcha's, Nord's and Lavender's from [Everforest](https://github.com/sainnhe/everforest)'s, Nord's and Catppuccin's accents | Apache-2.0, see `NOTICE`; Tailwind CSS, Everforest, Nord and Catppuccin are MIT |
| Monokai | [VS Code's built-in Monokai](https://github.com/microsoft/vscode/tree/main/extensions/theme-monokai) | MIT |
| Afterglow | [YabataDesign/afterglow-itermcolors](https://github.com/YabataDesign/afterglow-itermcolors) `acdd71f`, code colours from [YabataDesign/afterglow-theme](https://github.com/YabataDesign/afterglow-theme) `8af113f`; UI tokens drawn here | none stated upstream; credited in `NOTICE` |
