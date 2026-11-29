---
name: "@orz/ui"
description: "The default style, the module mosaic: white modules a gap apart on a grey page, each in its own 1px rule with a 2px corner and a light offset shadow; dense ink text; colour left to status and tags."
colors:
  primary: "#1a1a18"
  primary-foreground: "#ffffff"
  canvas: "#f4f4f2"
  surface: "#ffffff"
  ink: "#161615"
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
  control-xs: "1.5rem"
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
  button-outline:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 10px"
    height: "{spacing.control}"
  button-outline-hover:
    backgroundColor: "{colors.quiet-fill}"
  button-ghost-hover:
    backgroundColor: "{colors.quiet-fill}"
    textColor: "{colors.ink}"
  input:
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
---

# Design System: @orz/ui

## Overview

**Creative North Star: "The Module Mosaic"**

The default style tiles a tool's screen from modules: white cards a small gap apart on a grey page, each inside its own 1px rule with a gently squared 2px corner, lifted off the page by a light offset shadow. A module's header is clear, ruled off from its content by a faint line, its title in semibold ink after the module's icon. Depth comes from the step between page and card and from that shadow, never from a tinted band.

Colour is near-monochrome: ink text and a near-black primary on white and warm grey, so the colour on screen is the colour that means something: a status, a tag, a chart's series, the user's selection. Where you are and what you can do is carried by weight and by a second channel, an ink tick or a primary edge, rather than by a hue. A theme repaints every role: Enterprise Ai keeps a navy accent on a blue-grey page, Warm Ink puts the modules on warm paper with an ink-green primary.

Density holds under every pointer. A coarse one draws nothing larger: it adds a 36px hit area around each control and keeps neighbouring targets 36px apart, rows and strips a finger taps grow to 36px, and fields take 16px text at 32px; that room outranks the style. Overlays fade in 100ms without moving, save a sheet, which slides 12px in from the edge it comes from as it fades; reduced motion strips that slide and any travel a style adds.

**Key Characteristics:**
- Grey page, white modules, ink text, a near-black primary; colour left to status, tags and charts.
- Modules 8px apart on the page, each in its own 1px rule with a 2px corner and a light two-part offset shadow.
- A clear header ruled off by a faint line, the module's icon before its semibold title.
- 13px body text, 28px controls and rows under every pointer; under touch, 36px hit areas and spacing, 36px tapped rows, and 16px field text at 32px.
- State cues in two channels: fill plus a 2px ink tick or a 2px primary top edge.

## Colors

A near-monochrome palette: ink on white modules over a warm grey page, a near-black primary, and colour only where it carries meaning. Dark mode keeps the roles in oklch at hue 286 with a trace of chroma, cards a step lighter than a near-black page; an AMOLED variant is derived from dark.

### Primary
- **Carbon Ink** (primary): the primary button's fill, the focus ring, the current tab's top edge, link text, and a `marker` badge's count. Dark: `oklch(0.96 0.003 286)`, near white, with near-black text on it.

### Neutral
- **Warm Grey Canvas** (canvas): the page, a step under the modules so they read as laid on it. Dark: `oklch(0.17 0.004 286)`.
- **Module White** (surface): card and popover ground. Dark: `oklch(0.215 0.004 286)` for a card, `oklch(0.23 0.004 286)` for a popover, each a step up.
- **Dense Ink** (ink): all body text, and the colour of the 2px state tick. Dark: `oklch(0.94 0.003 286)`.
- **Quiet Fill** (quiet-fill): tab lists, table heads, a viewer's toolbar, hover fills and the secondary button. Never a card's header. Dark: `oklch(0.25 0.004 286)`.
- **Quiet Ink** (quiet-ink): secondary text, inactive tabs and a module's icon; held to 4.5:1 on the page and on the quiet fill.
- **State Fill** (state-fill): the highlighted or selected row's fill, always paired with the ink tick. A sidebar (sidebar), a shade lighter than the page, hands its rows **Sidebar State Fill** (sidebar-state-fill) as their accent.
- **Hairline Rule** (rule): every module edge and row divider; a card's header and footer, and a dialog's title, rule off at 60% of it. Dark: `oklch(0.31 0.004 286)`.
- **Field Edge** (field-edge): input borders and outline buttons; held to 3:1 on the page, a card and a popover.
- **Marker Tint** (marker-tint): a `marker` badge's fill, about 12% primary over the quiet fill. A palette that names none gets `markerOf()`'s mix, stepped down until primary on it holds 4.5:1.

### Status
- **Destructive** (destructive), **Success** (success), **Warning** (warning): status text held to 4.5:1 on the page, a popover, a row's state fill and a sidebar. A destructive button or menu item draws its text as destructive mixed with 65% foreground over a 10% destructive tint.

### Tag Colours
- **Tag Red** (tag-red) through **Tag Pink** (tag-pink), and **Tag Gray** (tag-gray): nine named colours a tag is drawn in, its name in the colour on a fill of it mixed into the page, 16% in light and 24% in dark. Every theme keeps each colour's hue (red 25, orange 55, yellow 88, green 148, teal 190, blue 255, purple 300, pink 350; gray takes ink's) and sets lightness and chroma so the name holds 4.5:1 on its own fill, and any blend of two neighbours does too: on the default palette's light side they run from red to gray as the frontmatter lists them, and on its dark side every one sits at oklch L 0.72. `tagColorsOf()` derives them for a palette that names none. Like the chart series, they tell categories apart and carry no meaning of their own; any other colour value is drawn between the two named colours its hue falls between.

### Named Rules
**The Quiet Accent Rule.** Primary marks only where you are and what you can do: the primary action, focus, the current tab, links; and, on the marker tint, a `marker` badge for what the user has set that is in force, such as the count on a toolbar's ⋯ of the filters in use inside it. It never fills a module, a header or a decoration. The tag colours are not accents: they tell tags apart and mark neither a place nor an action.

**The Held Floors Rule.** Every built-in palette passes the contrast checks in `packages/themes/src/contrast.ts`: text pairs 4.5:1 (primary-foreground on primary, primary on the page, quiet ink on the page and the quiet fill, status on the page and popover, a marker badge's count on its fill, a tag's name on its own fill under the default style); field edges, focus rings, state cues and chart series 3:1.

## Typography

**Body Font:** Noto Sans Variable (with ui-sans-serif, system-ui, sans-serif)
**Mono Font:** Noto Sans Mono Variable (with ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)

**Character:** One humanist sans at small sizes, set dense; hierarchy comes from weight, not size. CJK text takes its own language's face (Noto Sans SC/TC/JP/KR, then the system's) by `:lang()`.

### Hierarchy
- **Title** (500, 15px, 22px): dialog and sheet titles.
- **Body** (400, 13px, 20px): all control, menu, tab and running UI text.
- **Body small** (400, 12px, 18px): table text, card headers, descriptions, small buttons.
- **Module title** (600, 12px): the card title in its header. Table heads use 600 too.
- **Label** (500, 11px, 16px): badges and counts; nothing smaller ships.
- **Data** (mono, 12px): dense data a viewer draws: the hex grid, the JSON tree, a log (on 18px lines). Timestamps take tabular numerals.

### Named Rules
**The Eleven Pixel Floor Rule.** No UI text below 11px (`text-ui-xs`, `-2xs` and `-3xs` all resolve to 0.6875rem).

**The Sixteen Under Thumb Rule.** Text fields render at 16px under a coarse pointer and below `md`, and at 13px only with a fine pointer at `md` and up.

## Layout

Modules stand a module gap (8px) apart, each inside its own 1px border, and the same gap pads the region they fill; `ModuleGrid` lays them out. A card pads 12px (8px at `size="sm"`); its header pads 2px by the card's own padding, so its title lines up with the content, with a 28px minimum height and an 8px gap after the icon. Rows run 28px (menus, lists, table cells and heads), 22px for dense data; controls 24/28/32px; chips 20px.

Under a coarse pointer (`touch:`) every part is drawn as the style draws it for a mouse; the touch spacing P (`--spacing-touch`, 36px, the same in every style) is all that changes. Each control gets a transparent P × P hit area that leaves its drawn size untouched, and no two small controls share one: an icon button reserves the rest of P beside it as margin (the `hit-xs`, `hit-sm`, `hit` and `hit-lg` spacing tokens), so a row or toolbar of them stands P apart, centre to centre; a chip and an `InfoPopover`'s (i) keep the room above and below; a short text button, a segment and a tab are at least P wide. A menu item, a tree row and a list row that holds a control or is one are P tall. A box that clips keeps those hit areas whole: a strip of small controls along its edge (a card header that holds an action or a link, a viewer's bar, a toolbar or titlebar, a framed tab bar) is P tall on touch, and an icon button's own room keeps it in from the side. Fields take 16px text, at `--spacing-field-touch` (32px, or the style's control height if taller), and a default-size select trigger matches them. A `data-pointer` ancestor forces either branch.

## Elevation & Depth

Layered and light. The page sits a step darker than its modules, and every layer above it casts a two-part offset shadow: a sharp drop right under its edge, then a soft spread below that, each layer up dropping further. The shadow colour is mixed from the page's own background toward black in OKLab (`--shadow-tint`, the page at 25%), which keeps its hue: on a cream or blue-grey page the shadows stay warm or cool and never turn grey. A dark page is close to black already, so its shadows take far more of the tint to show. Modal overlays sit over a scrim of 10% black with a light backdrop blur.

### Shadow Vocabulary
- **Raised** (`box-shadow: 0 1.5px 0 tint/13%`): the default, outline, secondary and destructive buttons; pressing a button shifts it down 1px into its own shadow, which `shadow-pressed` takes away. A ghost button and a switch cast none.
- **Surface** (`box-shadow: 0 2px 0 tint/9%, 0 4px 10px -2px tint/10%`): a card, a card-framed pane and a link card.
- **Surface hover** (`box-shadow: 0 3px 0 tint/12%, 0 7px 16px -2px tint/14%`): a link card under the pointer, lifted 1px.
- **Menu** (`box-shadow: 0 3px 0 tint/10%, 0 8px 20px -4px tint/18%`): menus, selects, a row being dragged, a code block's floating toolbar.
- **Overlay** (`box-shadow: 0 4px 0 tint/10%, 0 16px 36px -8px tint/24%`): dialogs, sheets, popovers, hover cards, toasts, a floating window and a completion list.

Here `tint/N%` is `color-mix(in oklab, var(--shadow-tint) N%, transparent)`; the dark side raises each share (raised 45%, surface 55% and 50%, overlay 65% and 70%).

### Named Rules
**The Module Gap Rule.** A module stands apart from its neighbour by the module gap of page, inside its own 1px rule and over its own shadow; never by a tinted band. What must share a line is cells inside one module.

**The Page's Own Shadow Rule.** A shadow is never black or grey: it is the page's colour taken toward black, so it belongs to the theme it falls on.

## Shapes

Gently squared. Controls, chips, cards, dialogs, menus, popovers and viewer frames carry the 2px radius (`--radius` 0.125rem); rows, tabs and blocks inside a part stay square, and smaller parts cap the token rather than taking their own. A card clips its content, an image or a table, to its corner. Recurring geometry: the module's 14px icon in a 16px box at the head of a header, the 2px leading tick over the middle half of a row, the 2px top edge.

## Components

### Buttons
- **Shape:** gently squared (2px), 28px high, 10px side padding, 13px medium text; the same under touch, with a 36px hit area, and at least 36px wide.
- **Primary:** primary fill, white text, with the raised drop under it; hover drops the fill to 80%.
- **Outline:** field-edge border on the page colour; hover fills with the quiet fill.
- **Secondary / Ghost:** quiet fill with the raised drop, or nothing until hover; ghost hovers to the quiet fill and casts no shadow.
- **Destructive:** 10% destructive tint, text mixed 65% toward foreground.
- **Focus / Active:** 2px solid primary outline at 2px offset; press shifts down 1px and takes the drop away.

### Chips
- **Style:** 20px high, 2px radius, 11px medium label, primary fill by default.
- **Marker:** `variant="marker"` draws primary on the marker tint, edged in 35% primary; raymond draws it in a static edge on the marker fill. It marks what the user has set that is in force: the count on a toolbar's ⋯ of what in there is set away from its default, at 16px high with tabular figures.
- **Tag:** `variant="marker"` with a `color` is a tag: its name in the tag colour on its own fill, edged in 35% of the colour, at the chip's size; the colour is a name, `autoTagColor()`'s pick for the tag's id, or a value the app stores. Raymond draws it with no edge or fill, as the text around it with a 7px swatch of the colour before the name, in a 1px edge of the text's colour, so a highlighted row turns the name and the edge white and the swatch keeps its colour.

### Cards / Containers
- **Corner Style:** gently squared (2px), the content clipped to it.
- **Background:** white on the grey page; the header and footer take no fill, ruled off by the rule at 60%.
- **Shadow Strategy:** the surface shadow (see Elevation & Depth); a link card lifts 1px to the surface-hover shadow under the pointer, over 100ms, and stays put under reduced motion.
- **Border:** 1px rule, its own on every side.
- **Internal Padding:** 12px, 8px small; the header pads to the same, so its title lines up with the content.

### Inputs / Fields
- **Style:** 1px field-edge border, transparent fill, 2px radius, 28px high (32px with 16px text under touch).
- **Focus:** 2px solid primary outline at 2px offset.
- **Error / Disabled:** destructive border with a 3px 20% destructive ring; disabled at 50% opacity.

### Navigation
- **Tabs:** a quiet-filled list ruled underneath; tabs separated by 60% rules, 13px medium quiet ink. The current tab is a white box that covers the list's rule to join its content, with a 2px primary edge across its top.
- **Line tabs and tab nav:** where the panel does not lie right under the tabs (`TabsList variant="line"`), and for an app's sections in its header (`TabNav`): no fill and no separators, the current one in ink with a 2px primary underline laid on the bar's bottom rule. The sections that do not fit wait in a ⋯ at the row's end, itself a tab; the current one stays, its name cut short to two letters and an ellipsis, and only a row too narrow for that puts it in the ⋯, which then wears the current mark.
- **Nav list:** an app's places (`NavList`) tile as rows with no gap; the current place takes the state fill, medium weight and the state tick. On a sidebar the fill is the sidebar state fill, held 1.2:1 off the sidebar. A rail (`variant="rail"`) has no fill: the current line is ink with the same tick laid over the rule. Group headings are 12px semibold ink.
- **Menus and rows:** the highlighted or selected row takes the state fill and a 2px tick in its own text colour on its leading edge, over the middle half of the row; table rows mark the first cell the same way.

### Module Marker
The module's icon at the head of a card header, a viewer's toolbar, and a dialog or sheet title: 14px at the icon set's own stroke, in quiet ink, in a 16px box. A module with no icon shows nothing there and its title starts at the header's edge; the element stays, marked `data-empty`, for a style that draws a mark of its own. A viewer's toolbar keeps its quiet fill: it holds controls over the content, and is not a card's header.

## Do's and Don'ts

### Do:
- **Do** head a module with a clear header: its icon if it has one, then its title in semibold, ruled off from the content with no fill.
- **Do** lay modules out in a `ModuleGrid`, and keep figures that read as one inside one module.
- **Do** pair every state fill with a second cue: the 2px ink tick for rows, the 2px primary top edge for the current tab.
- **Do** keep the touch room (36px hit areas, 36px between targets, 36px tapped rows) and 16px field text under a coarse pointer, whatever the style; draw nothing larger for it.
- **Do** read sizes, radii and shadows from the style tokens (`--spacing-control`, `--radius-surface`, `--shadow-surface`), capping a smaller part to the token rather than adding one.
- **Do** keep overlays at a 100ms fade with no travel, but for a sheet's 12px slide in from its edge (`--translate-sheet` 0.75rem); under reduced motion, translate, scale, rotate and blur reset.

### Don't:
- **Don't** use primary as a decorative fill or on anything that is not the current place, an action, or a `marker` badge for what the user has set.
- **Don't** round a row or a tab, or a part past `--radius`.
- **Don't** fill a card's header or footer, or head a module with a tinted band.
- **Don't** draw a black, grey or hard-offset shadow; take it from the shadow tokens, which are mixed from the page.
- **Don't** set UI text below 11px.
- **Don't** mark selection, highlight or the current tab with a fill alone.
- **Don't** say a state with a tag colour: a red tag is not an error, and a status has its own colours and words.
