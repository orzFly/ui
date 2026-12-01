---
version: 1
slug: "apps-docs-src-content-index-mdx"
primary_target: "apps/docs/src/content/index.mdx"
related_targets: ["apps/docs/src/home/window.tsx"]
---

# Docs home page

## Scope and mode

The docs site's home page, route `/` (`apps/docs/src/content/index.mdx`, `layout: "bare"`, its
parts in `apps/docs/src/home/`). Mode: Persuade, inside the established module-mosaic world
(DESIGN.md); this surface decides composition, content and behaviour, not the visual system.
Code-led, from the mockups on UI-378.

## Readers

- A person arriving from npm or GitHub deciding whether these are components for the kind of tool
  they build. The page tells them only true things; the proof is one tool, working, in a window of
  its own, which they can use on the spot.
- A coding agent that needs the route through the docs, as a plain ordered list of links, and reads
  the page as Markdown without any sample data in it.

## Memorable moment

Scrolling a little past the cover and finding a whole release console running in a window on the
page: picking a row, opening its log, rolling it back and undoing it, with the page's address
never moving. Under raymond the window is a Windows window with a blue caption.

## Direction contract

- **THESIS.** A cover and one window. The page itself says only what is true: what this is, how
  to install it, where to start; the proof is a tool kept open all day, in a window, and a window
  stays a window while the facts stay on a sheet, never interleaved. It refuses the mosaic, sample
  modules tiled among the facts until no one can tell which blocks are real.
- **OWN-WORLD.** The default style as DESIGN.md records it, unchanged: the cover on the grey
  page's ground, the window a `window` pane in the popover fill with an overlay shadow and a
  titlebar, the sheet a `document` pane drawn as a reading page's card; on the ground only the
  window and the sheet are white. Only the h1 steps outside the UI type scale.
- **STORY.** The visitor reads that these are components for tools people live in all day, sees
  a release console running in a window below and uses it, then copies the install line or
  follows Get started, or opens the gallery to see every component. An agent reads For agents and
  follows it in order.
- **FIRST VIEWPORT.** At 1440×900, below the site header: the cover (the h1 at display size, the
  lede opening with the brand line, the install line with Copy, Get started as the primary button
  and Open the gallery beside it), then the window's top half: its titlebar, named after the demo,
  with Open, and the top of the console. Get started is the one primary button on the screen.
- **FORM.** A cover and one window, first of six on the ranked list; seed:4ad06109dce0c482.
- **FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review,
  the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

None.
