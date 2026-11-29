---
name: "@orz/ui"
description: "The default style, the module mosaic: white modules a gap apart on a grey page, each in its own 1px rule with a 2px corner and a light offset shadow; controls lit by one light, grey keys raised and value wells sunken; dense ink text; what the primary marks tinted, never reversed; colour left to status and tags."
colors:
  primary: "#3c3c39"
  primary-foreground: "#ffffff"
  primary-solid-hover: "#494946"
  primary-solid-held: "#2f2f2c"
  tint: "#e1e1e1"
  tint-hover: "#d4d4d4"
  tint-held: "#c8c8c7"
  tint-edge: "#a1a1a0"
  tint-ink: "#2e2e2c"
  fill: "#a1a1a0"
  canvas: "#f4f4f2"
  surface: "#ffffff"
  ink: "#161615"
  key: "#f2f2f2"
  key-hover: "#e8e8e8"
  key-held: "#cecece"
  key-held-edge: "#4b4b45"
  well: "#dbdbdb"
  quiet-fill: "#efefec"
  quiet-ink: "#5b5b57"
  state-fill: "#eaeae6"
  sidebar: "#fafaf8"
  sidebar-state-fill: "#e3e3de"
  rule: "#dcdcd6"
  field-edge: "#8a8a83"
  marker-tint: "#d5d5d3"
  destructive: "#c00e2c"
  success: "#116e37"
  warning: "#8a5200"
  tag-red: "#ad3232"
  tag-orange: "#964a00"
  tag-yellow: "#775a00"
  tag-green: "#006d25"
  tag-teal: "#006561"
  tag-blue: "#005ab3"
  tag-purple: "#7347af"
  tag-pink: "#a33371"
  tag-gray: "#5f5f5e"
typography:
  title:
    fontFamily: "Noto Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: "1.375rem"
  body:
    fontFamily: "Noto Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  body-sm:
    fontFamily: "Noto Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1.125rem"
  module-title:
    fontFamily: "Noto Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: "1.125rem"
  label:
    fontFamily: "Noto Sans Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: "1rem"
  data:
    fontFamily: "Noto Sans Mono Variable, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
rounded:
  control: "0.125rem"
  chip: "0.125rem"
  item: "0"
  frame: "0.125rem"
  surface: "0.125rem"
  overlay: "0.125rem"
spacing:
  control-xs: "1.375rem"
  control-sm: "1.5rem"
  control: "1.75rem"
  control-lg: "2rem"
  row: "1.75rem"
  row-head: "1.75rem"
  row-dense: "1.375rem"
  chip: "1.25rem"
  card: "0.75rem"
  card-sm: "0.5rem"
  module: "0.5rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "{spacing.control}"
  button-primary-hover:
    backgroundColor: "{colors.primary-solid-hover}"
  button-primary-held:
    backgroundColor: "{colors.primary-solid-held}"
  button-primary-tinted:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.tint-ink}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "{spacing.control}"
  button-primary-tinted-hover:
    backgroundColor: "{colors.tint-hover}"
  button-primary-tinted-held:
    backgroundColor: "{colors.tint-held}"
  button-outline:
    backgroundColor: "{colors.key}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "{spacing.control}"
  button-outline-hover:
    backgroundColor: "{colors.key-hover}"
  button-outline-held:
    backgroundColor: "{colors.key-held}"
  button-ghost-hover:
    backgroundColor: "{colors.quiet-fill}"
    textColor: "{colors.ink}"
  select-trigger:
    backgroundColor: "{colors.key}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 8px 0 10px"
    height: "{spacing.control}"
  toggle:
    backgroundColor: "{colors.key}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.chip}"
    padding: "0 8px"
    height: "{spacing.control-xs}"
  toggle-on:
    backgroundColor: "{colors.key-held}"
    textColor: "{colors.ink}"
  segment:
    backgroundColor: "{colors.key}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: "0 10px"
    height: "{spacing.control}"
  segment-chosen:
    backgroundColor: "{colors.key-held}"
  switch:
    backgroundColor: "{colors.well}"
    rounded: "{rounded.control}"
    width: "36px"
    height: "20px"
  switch-on:
    backgroundColor: "{colors.fill}"
  switch-knob:
    backgroundColor: "{colors.key}"
    size: "16px"
  slider-track:
    backgroundColor: "{colors.well}"
    height: "6px"
  slider-run:
    backgroundColor: "{colors.fill}"
  checkbox:
    backgroundColor: "{colors.surface}"
    size: "16px"
  checkbox-checked:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.tint-ink}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "4px 10px"
    height: "{spacing.control}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.surface}"
    padding: "{spacing.card}"
  card-header:
    typography: "{typography.body-sm}"
    padding: "2px 12px"
    height: "{spacing.row}"
  module-marker:
    textColor: "{colors.quiet-ink}"
    size: "16px"
  badge:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.chip}"
    padding: "2px 8px"
    height: "{spacing.chip}"
  badge-marker:
    backgroundColor: "{colors.marker-tint}"
    textColor: "{colors.primary}"
  tab:
    backgroundColor: "{colors.quiet-fill}"
    textColor: "{colors.quiet-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.item}"
    padding: "0 12px"
    height: "{spacing.control}"
  tab-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  nav-list-current:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.tint-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.item}"
    padding: "0 12px"
    height: "{spacing.row}"
  menu-item:
    typography: "{typography.body}"
    rounded: "{rounded.item}"
    padding: "4px 6px"
    height: "{spacing.row}"
  menu-item-highlighted:
    backgroundColor: "{colors.state-fill}"
    textColor: "{colors.ink}"
  table-head:
    backgroundColor: "{colors.quiet-fill}"
    textColor: "{colors.ink}"
    padding: "0 8px"
    height: "{spacing.row-head}"
  media-controls:
    backgroundColor: "{colors.quiet-fill}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    padding: "4px 8px"
---

# Design System: @orz/ui

## Overview

**Creative North Star: "The Module Mosaic"**

The default style tiles a tool's screen from modules: white cards a small gap apart on a grey page, each inside its own 1px rule with a gently squared 2px corner, lifted off the page by a light offset shadow. A module's header is clear, ruled off from its content by a faint line, its title in semibold ink after the module's icon. Depth comes from the step between page and card and from that shadow, never from a tinted band. An app's panes are modules too: what is read and worked on is a card on the grey ground, and the sidebar stands on the ground between them.

Controls are lit by one light from above, at two depths, inside their own box. What is pressed (a button, a select, a toggle, a segment, a knob) is a raised grey key, lit along its top and shaded along its foot; never white, which is for fields. What takes a value (a field, a box to tick, a track) is a sunken well, shaded under its top with a lit lip below its foot. Pressing sinks: a held key steps darker and loses its light. Keys and wells are steps of lightness from the card, so every palette parts its states the same distance.

Colour is near-monochrome: ink text and a graphite primary on white and warm grey, so the colour on screen is the colour that means something: a status, a tag, a chart's series, the user's selection. What the primary marks is tinted with it, never reversed: the primary's tint behind words in the primary. Where you are and what you can do is carried by weight and by a second channel, an ink tick or a primary edge, rather than by a hue alone. A theme repaints every role, and the default palette offers accents that give the primary a hue: Enterprise Ai keeps a navy accent on a blue-grey page, Warm Ink puts the modules on warm paper with an ink-green primary.

Density holds under every pointer. A coarse one draws nothing larger: it adds a 36px hit area around each control and keeps neighbouring targets 36px apart, rows and strips a finger taps grow to 36px, and fields take 16px text at 32px; that room outranks the style. Overlays fade in 100ms without moving, save a sheet, which slides 12px in from the edge it comes from as it fades; reduced motion strips that slide and any travel a style adds.

**Key Characteristics:**
- Grey page, white modules, ink text, a graphite primary; colour left to status, tags and charts.
- Modules 8px apart on the page, each in its own 1px rule with a 2px corner and a light two-part offset shadow.
- A clear header ruled off by a faint line, the module's icon before its semibold title.
- One light, two depths: raised grey keys for what is pressed, sunken wells for what takes a value; pressing sinks in place.
- What the primary marks is tinted, its words in the primary; only a hue-less primary's button and the default badge are solid.
- 13px body text, 28px controls and rows under every pointer; under touch, 36px hit areas and spacing, 36px tapped rows, and 16px field text at 32px.
- State cues in two channels: fill plus a 2px ink tick or a 2px primary top edge.

## Colors

A near-monochrome palette: ink on white modules over a warm grey page, a graphite primary, grey keys and wells stepped from the card, and colour only where it carries meaning. Dark mode keeps the roles in oklch at hue 286 with a trace of chroma, cards a step lighter than a near-black page; an AMOLED variant is derived from dark and offered on dark only.

### Primary
- **Graphite** (primary): the hue-less primary button's solid face, a default badge, the focus ring, the current tab's top edge, link text, and a `marker` badge's count. Light enough for a raised key's highlight and shade to show on it. Dark: `oklch(0.82 0.004 286)`, a light graphite a step under the ink, with near-black text on it. Hover lifts the solid face 0.05 L (0.04 on dark), held drops it 0.05 (0.06).
- **Accents**: the default theme's variants give the primary a hue (Blue, Indigo, Violet, Teal, Green, Amber, Vermilion, Crimson; the hue-less default is labelled Graphite), on light dark enough for white words on it, on dark light enough for the ink's. Each moves the ring, the sidebar's primary and the marker tint with it.
- **Primary Tint** (tint, tint-hover, tint-held): what the primary marks, a primary button with a hue, a ticked box, a chosen radio, a nav's current place, is the primary mixed into the card in OKLab at 14%, 20% under the pointer and 26% held. Dark: 18%, 24%, and 10% held, sinking back toward the card.
- **Tint Edge** (tint-edge): 45% primary into the card, the edge of a ticked box and a chosen radio.
- **Tint Ink** (tint-ink): words on a tint, the primary with 35% foreground mixed in, its lightness held to at most 0.4 on light and at least 0.86 on dark, so it reads on the tint in every palette.
- **Primary Fill** (fill): a run that must read from across the row, a switch that is on and a slider's track up to its thumb: 45% primary into the card (40% on dark).
- **Primary Solid**: a primary under 0.02 of chroma has no tint to show, so its button is drawn solid: a layer of the primary over the tint, opaque under 0.02 of chroma and gone over 0.03, its edge given up and its words the solid's (white on light, near-black on dark).

### Neutral
- **Warm Grey Canvas** (canvas): the page, a step under the modules so they read as laid on it. Dark: `oklch(0.17 0.004 286)`.
- **Module White** (surface): card, popover and field ground. Dark: `oklch(0.215 0.004 286)` for a card, `oklch(0.23 0.004 286)` for a popover, each a step up; a field on dark sits a step under its card, the card mixed with 22% black. A card hands its own ground to whatever inside paints the page's.
- **Dense Ink** (ink): all body text, and the colour of the 2px state tick. Dark: `oklch(0.94 0.003 286)`.
- **Key** (key, key-hover, key-held): a raised control's face, the card stepped in OKLCH lightness: -0.04 at rest, -0.07 under the pointer, -0.15 held or on. Dark: +0.07 and +0.10, so a key sits lighter than the card, and -0.06 held, under it.
- **Key Edge** (field-edge, key-held-edge): a key's edge is the field edge at rest and steps -0.22 toward the words when held or on. Dark: both sit 0.14 under the field edge, softened, and a held key keeps its edge rather than gain a light rim.
- **Well** (well): a track's sunken ground, a switch's or a slider's, the card stepped -0.11 (dark -0.06).
- **Quiet Fill** (quiet-fill): tab lists, table heads, a viewer's or a player's bar, hover fills and the secondary button. Never a card's header. Dark: `oklch(0.25 0.004 286)`.
- **Quiet Ink** (quiet-ink): secondary text, inactive tabs, a module's icon and a media length after the time played; held to 4.5:1 on the page and on the quiet fill.
- **State Fill** (state-fill): the highlighted or selected row's fill, always paired with the ink tick. A sidebar (sidebar), a shade lighter than the page, hands its rows **Sidebar State Fill** (sidebar-state-fill) as their accent.
- **Hairline Rule** (rule): every module edge and row divider; a card's header and footer, and a dialog's title, rule off at 60% of it. Dark: `oklch(0.31 0.004 286)`.
- **Field Edge** (field-edge): input, box-to-tick and switch borders, and a key's edge; held to 3:1 on the page, a card and a popover.
- **Marker Tint** (marker-tint): a `marker` badge's fill, about 12% primary over the quiet fill. A palette that names none gets `markerOf()`'s mix, stepped down until primary on it holds 4.5:1.
- **Terminal ground**: a log or a recording is read on the card, white on light, `#0f0f11` on dark.

### Status
- **Destructive** (destructive), **Success** (success), **Warning** (warning): status text held to 4.5:1 on the page, a popover, a row's state fill and a sidebar. A destructive button or menu item draws its text as destructive mixed with 65% foreground over a 10% destructive tint.

### Tag Colours
- **Tag Red** (tag-red) through **Tag Pink** (tag-pink), and **Tag Gray** (tag-gray): nine named colours a tag is drawn in, its name in the colour on a fill of it mixed into the page, 16% in light and 24% in dark. Every theme keeps each colour's hue (red 25, orange 55, yellow 88, green 148, teal 190, blue 255, purple 300, pink 350; gray takes ink's) and sets lightness and chroma so the name holds 4.5:1 on its own fill, and any blend of two neighbours does too: on the default palette's light side they run from red to gray as the frontmatter lists them, and on its dark side every one sits at oklch L 0.72. `tagColorsOf()` derives them for a palette that names none. Like the chart series, they tell categories apart and carry no meaning of their own; any other colour value is drawn between the two named colours its hue falls between.

### Named Rules
**The Quiet Accent Rule.** Primary marks only where you are and what you can do: the primary action, focus, the current tab, the current place, a ticked box, links; and, on the marker tint, a `marker` badge for what the user has set that is in force, such as the count on a toolbar's ⋯ of the filters in use inside it. It never fills a module, a header or a decoration. The tag colours are not accents: they tell tags apart and mark neither a place nor an action.

**The Tinted, Never Reversed Rule.** What the primary marks sits on the primary's tint with its words in the primary, never white words on a primary block. The one button exception is a primary with no hue, whose tint would be one more grey beside a held key: that button is drawn solid. A default badge stays solid primary.

**The Grey Key Rule.** A toggle, a chosen segment, an outline button and a select are grey keys, never the primary's tint: a tint there would read as the view's primary action.

**The Held Floors Rule.** Every built-in palette passes the contrast checks in `packages/themes/src/contrast.ts`: text pairs 4.5:1 (primary-foreground on primary, primary on the page, quiet ink on the page and the quiet fill, status on the page and popover, a marker badge's count on its fill, a tag's name on its own fill under the default style); field edges, focus rings, state cues and chart series 3:1.

## Typography

**Body Font:** Noto Sans Variable (with ui-sans-serif, system-ui, sans-serif)
**Mono Font:** Noto Sans Mono Variable (with ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)

**Character:** One humanist sans at small sizes, set dense; hierarchy comes from weight, not size. CJK text takes its own language's face (Noto Sans SC/TC/JP/KR, then the system's) by `:lang()`.

### Hierarchy
- **Title** (500, 15px, 22px): dialog and sheet titles.
- **Body** (400, 13px, 20px): all control, menu, tab and running UI text.
- **Body small** (400, 12px, 18px): table text, card headers, descriptions, small buttons, toggles and segments.
- **Module title** (600, 12px): the card title in its header. Table heads use 600 too.
- **Label** (500, 11px, 16px): badges and counts; nothing smaller ships.
- **Data** (mono, 12px): dense data a viewer draws: the hex grid, the JSON tree, a log (on 18px lines). Timestamps and a player's time take tabular numerals.

### Named Rules
**The Eleven Pixel Floor Rule.** No UI text below 11px (`text-ui-xs`, `-2xs` and `-3xs` all resolve to 0.6875rem).

**The Sixteen Under Thumb Rule.** Text fields render at 16px under a coarse pointer and below `md`, and at 13px only with a fine pointer at `md` and up.

## Layout

Modules stand a module gap (8px) apart, each inside its own 1px border, and the same gap pads the region they fill; `ModuleGrid` lays them out. An app's `Pane` lays itself out the same way from `md` up: on the page's ground with the module gap around and between, each pane that is read or worked on drawn as a card (its rule, 2px corner and surface shadow), and the sidebar standing on the ground with no fill or rule of its own; a titlebar, toolbar and status bar keep their own rules. On a phone the app is one sheet, the screen, on the card's ground. A card pads 12px (8px at `size="sm"`); its header pads 2px by the card's own padding, so its title lines up with the content, with a 28px minimum height and an 8px gap after the icon. Rows run 28px (menus, lists, table cells and heads), 22px for dense data; controls 22/24/28/32px; chips 20px.

Under a coarse pointer (`touch:`) every part is drawn as the style draws it for a mouse; the touch spacing P (`--spacing-touch`, 36px, the same in every style) is all that changes. Each control gets a transparent P × P hit area that leaves its drawn size untouched, and no two small controls share one: an icon button reserves the rest of P beside it as margin (the `hit-xs`, `hit-sm`, `hit` and `hit-lg` spacing tokens), so a row or toolbar of them stands P apart, centre to centre; a chip and an `InfoPopover`'s (i) keep the room above and below; a short text button, a segment and a tab are at least P wide. A menu item, a tree row and a list row that holds a control or is one are P tall. A box that clips keeps those hit areas whole: a strip of small controls along its edge (a card header that holds an action or a link, a viewer's bar, a toolbar or titlebar, a framed tab bar) is P tall on touch, and an icon button's own room keeps it in from the side. Fields take 16px text, at `--spacing-field-touch` (32px, or the style's control height if taller), and a default-size select trigger matches them. A `data-pointer` ancestor forces either branch.

## Elevation & Depth

Layered and light. The page sits a step darker than its modules, and every layer above it casts a two-part offset shadow: a sharp drop right under its edge, then a soft spread below that, each layer up dropping further. Controls are lit by the same light but drawn inside their own box, so a button, a select and a field side by side stand exactly as tall as one another: a key is raised (a highlight along its top, a shade along its foot), a well is sunken (shaded under its top, its lip lit below its foot), and a key held down, or open on its menu, sinks into a pressed shade without moving (`--translate-press` 0px). What stands on another part rather than in it, a knob on its track, casts a short drop as a filter. The shadow colour is mixed from the page's own background toward black in OKLab (`--shadow-tint`, the page at 25%), which keeps its hue: on a cream or blue-grey page the shadows stay warm or cool and never turn grey. A dark page is close to black already, so its shadows take far more of the tint to show. Modal overlays sit over a scrim of 10% black (45% on dark) with a light backdrop blur.

### Shadow Vocabulary
- **Raised** (`box-shadow: inset 0 1px 0 white/18%, inset 0 -1px 0 tint/16%`): every key, the default, outline, secondary and destructive buttons, a select trigger, a toggle, a segment, a switch knob and a slider cap. Dark: white 7%, tint 50%.
- **Sunken** (`box-shadow: inset 0 1px 2px tint/16%, 0 1px 0 white/85%`): wells, a field, a text area, a box to tick, a radio, a switch's and a slider's track. Dark: tint 55%, white 7%.
- **Pressed** (`box-shadow: inset 0 1px 2px tint/28%`): a key held down, open on its menu, or on (a toggle, a chosen segment). Dark: `inset 0 1px 3px` tint 70%.
- **Pressed cue** (`box-shadow: inset 0 0 0 1px field-edge, inset 0 1px 2px tint/16%`): a toolbar's toggle that is on, on the quiet fill, ringed in the field edge. Dark: tint 55%.
- **Lift** (`filter: drop-shadow(0 1px 1.5px tint/40%)`): a knob on its track, a switch's or a slider's. Dark: `0 1px 2px` tint 80%.
- **Place** (`box-shadow: 0 1px 3px tint/10%`): a nav's current place, lifted a hair off its column. Dark: tint 40%.
- **Surface** (`box-shadow: 0 2px 0 tint/9%, 0 4px 10px -2px tint/10%`): a card, a card-framed pane, an app's pane and a link card.
- **Surface hover** (`box-shadow: 0 3px 0 tint/12%, 0 7px 16px -2px tint/14%`): a link card under the pointer, lifted 1px.
- **Menu** (`box-shadow: 0 3px 0 tint/10%, 0 8px 20px -4px tint/18%`): menus, selects, a row being dragged, a code block's floating toolbar.
- **Overlay** (`box-shadow: 0 4px 0 tint/10%, 0 16px 36px -8px tint/24%`): dialogs, sheets, popovers, hover cards, toasts, a floating window and a completion list.

Here `tint/N%` is `color-mix(in oklab, var(--shadow-tint) N%, transparent)` and `white/N%` the same over `#fff`; the dark side raises each layer's share (surface 55% and 50%, menu 60% and 60%, overlay 65% and 70%).

### Named Rules
**The One Light Rule.** Every control is lit from above and drawn inside its own box: what is pressed is raised, what takes a value is sunken, and pressing sinks in place. Nothing a control casts falls outside its box but a knob's lift.

**The Module Gap Rule.** A module stands apart from its neighbour by the module gap of page, inside its own 1px rule and over its own shadow; never by a tinted band. What must share a line is cells inside one module.

**The Page's Own Shadow Rule.** A shadow is never black or grey: it is the page's colour taken toward black, so it belongs to the theme it falls on.

## Shapes

Gently squared. Controls, chips, cards, dialogs, menus, popovers and viewer frames carry the 2px radius (`--radius` 0.125rem); rows, tabs and blocks inside a part stay square, and smaller parts cap the token rather than taking their own (a box to tick at most 4px, a switch knob 2px inside its track). A radio is round. A card clips its content, an image or a table, to its corner. Recurring geometry: the module's 14px icon in a 16px box at the head of a header, the 2px leading tick over the middle half of a row, the 2px top edge, the 1px grip line across a slider's cap.

## Components

### Buttons
- **Shape:** gently squared (2px), 28px high, 10px side padding, 13px medium text; the same under touch, with a 36px hit area, and at least 36px wide.
- **Primary:** the primary's tint, its words in tint ink, edged at 45% primary, raised. A primary with no hue (the default Graphite) is drawn solid instead: the primary face with white words and no edge. Hover takes the tint's hover step (the solid lifts 0.05 L); held or open on its menu, it takes the held tint (the solid drops 0.05) and the pressed shade.
- **Outline:** a grey key: the key fill in the field edge, raised; hover to the key's hover step; held to the held key and the pressed shade. One that stays down, open on its menu, also steps its edge toward the words; a press that lets go at once keeps its edge.
- **Secondary / Ghost:** quiet fill, raised, or nothing until hover; ghost hovers to the quiet fill, casts no shadow at rest and sinks to the pressed shade while held or open.
- **Destructive:** 10% destructive tint, text mixed 65% toward foreground, raised.
- **Focus / Active:** 2px solid ring outline at 2px offset; a press sinks in place, with no shift.

### Chips
- **Style:** 20px high, 2px radius, 11px medium label, solid primary fill by default.
- **Marker:** `variant="marker"` draws primary on the marker tint, edged in 35% primary; raymond draws it in a static edge on the marker fill. It marks what the user has set that is in force: the count on a toolbar's ⋯ of what in there is set away from its default, at 16px high with tabular figures.
- **Tag:** `variant="marker"` with a `color` is a tag: its name in the tag colour on its own fill, edged in 35% of the colour, at the chip's size; the colour is a name, `autoTagColor()`'s pick for the tag's id, or a value the app stores. Raymond draws it with no edge or fill, as the text around it with a 7px swatch of the colour before the name, in a 1px edge of the text's colour, so a highlighted row turns the name and the edge white and the swatch keeps its colour.

### Toggles, Segments and Selects
- **Toggle:** a 22px grey key with a 2px corner and 12px text; on, it is the held key with the held edge and the pressed shade, in ink.
- **Segmented control:** joined keys with no track, sharing their 1px edges, the outer corners rounded; the chosen one is held down, its own edge stepped and drawn over its neighbours', and takes no hover.
- **Select trigger:** a raised grey key like an outline button, its chevron in quiet ink; 32px under touch to match a field.

### Switches, Sliders, Boxes to Tick
- **Switch:** a 36 × 20px sunken well edged in the field edge, its 16px knob a raised key with a lift; on, the track takes the primary fill.
- **Slider:** a 6px sunken well edged in the key edge; the run up to the thumb in the primary fill; the cap a 10 × 18px raised key with a 1px grip line in the field edge and a lift.
- **Checkbox / Radio:** a 16px white sunken well in the field edge; checked, the primary's tint edged in the tint edge, its tick or dot in tint ink.

### Cards / Containers
- **Corner Style:** gently squared (2px), the content clipped to it.
- **Background:** white on the grey page; the header and footer take no fill, ruled off by the rule at 60%. A part inside that paints the page's ground paints the card's.
- **Shadow Strategy:** the surface shadow (see Elevation & Depth); a link card lifts 1px to the surface-hover shadow under the pointer, over 100ms, and stays put under reduced motion.
- **Border:** 1px rule, its own on every side.
- **Internal Padding:** 12px, 8px small; the header pads to the same, so its title lines up with the content.

### Inputs / Fields
- **Style:** 1px field-edge border on the white field well (a step under the card on dark), sunken, 2px radius, 28px high (32px with 16px text under touch).
- **Focus:** 2px solid ring outline at 2px offset.
- **Error / Disabled:** destructive border with a 1px destructive ring; disabled at 50% opacity.

### Navigation
- **Tabs:** a quiet-filled list ruled underneath; tabs separated by 60% rules, 13px medium quiet ink. The current tab is a white box that covers the list's rule to join its content, with a 2px primary edge across its top.
- **Line tabs and tab nav:** where the panel does not lie right under the tabs (`TabsList variant="line"`), and for an app's sections in its header (`TabNav`): no fill and no separators, the current one in ink with a 2px primary underline laid on the bar's bottom rule. The sections that do not fit wait in a ⋯ at the row's end, itself a tab; the current one stays, its name cut short to two letters and an ellipsis, and only a row too narrow for that puts it in the ⋯, which then wears the current mark.
- **Nav list:** an app's places (`NavList`) tile as rows with no gap; the current place takes the primary's tint, lifted a hair by the place shadow, medium weight, its words and tick in tint ink. A group closed over the current place marks its row the same. A rail (`variant="rail"`) has no fill: the current line is in tint ink with the same tick laid over the rule. Group headings are 12px semibold ink.
- **Menus and rows:** the highlighted or selected row takes the state fill and a 2px tick in its own text colour on its leading edge, over the middle half of the row; table rows mark the first cell the same way.

### Media Controls
A player's bar in the quiet fill of a viewer's bar, ruled on top: play is the primary button, the time played in ink with tabular figures and the length after it in quiet ink, the seek slider as above with 2px markers on its track, and the speed a small select key.

### Module Marker
The module's icon at the head of a card header, a viewer's toolbar, and a dialog or sheet title: 14px at the icon set's own stroke, in quiet ink, in a 16px box. A module with no icon shows nothing there and its title starts at the header's edge; the element stays, marked `data-empty`, for a style that draws a mark of its own. A viewer's toolbar keeps its quiet fill: it holds controls over the content, and is not a card's header.

## Do's and Don'ts

### Do:
- **Do** head a module with a clear header: its icon if it has one, then its title in semibold, ruled off from the content with no fill.
- **Do** lay modules out in a `ModuleGrid`, and an app's panes in a `Pane`, and keep figures that read as one inside one module.
- **Do** draw what is pressed as a raised grey key and what takes a value as a sunken well, from the key, well and tint colours, and let a press sink in place.
- **Do** mark what the primary marks with its tint and its words in tint ink; draw it solid only for a hue-less primary's button.
- **Do** pair every state fill with a second cue: the 2px ink tick for rows, the 2px primary top edge for the current tab.
- **Do** keep the touch room (36px hit areas, 36px between targets, 36px tapped rows) and 16px field text under a coarse pointer, whatever the style; draw nothing larger for it.
- **Do** read sizes, radii and shadows from the style tokens (`--spacing-control`, `--radius-surface`, `--shadow-surface`), capping a smaller part to the token rather than adding one.
- **Do** keep overlays at a 100ms fade with no travel, but for a sheet's 12px slide in from its edge (`--translate-sheet` 0.75rem); under reduced motion, translate, scale, rotate and blur reset.

### Don't:
- **Don't** use primary as a decorative fill or on anything that is not the current place, an action, something on, or a `marker` badge for what the user has set.
- **Don't** reverse a mark out of a primary block (white words on primary) where a tint will do; a hue-less primary's button and the default badge are the only solids.
- **Don't** draw a key white, or tint a toggle, a segment, a select or an outline button with the primary.
- **Don't** move a pressed control or cast its shadow outside its box; it sinks where it stands.
- **Don't** round a row or a tab, or a part past `--radius`.
- **Don't** fill a card's header or footer, or head a module with a tinted band.
- **Don't** draw a black, grey or hard-offset shadow; take it from the shadow tokens, which are mixed from the page.
- **Don't** set UI text below 11px.
- **Don't** mark selection, highlight or the current tab with a fill alone.
- **Don't** say a state with a tag colour: a red tag is not an error, and a status has its own colours and words.
