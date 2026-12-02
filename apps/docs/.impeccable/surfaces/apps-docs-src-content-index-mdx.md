---
version: 1
slug: "apps-docs-src-content-index-mdx"
primary_target: "apps/docs/src/content/index.mdx"
related_targets: ["apps/docs/src/home/tour.tsx","apps/docs/src/home/window.tsx","apps/docs/src/own-theme.tsx"]
---

# Docs home page

## Scope and mode

The docs site's home page, route `/` (`apps/docs/src/content/index.mdx`, `layout: "bare"`, its
parts in `apps/docs/src/home/`, the window's own theme store in `apps/docs/src/own-theme.tsx`).
Mode: Persuade, inside the established module-mosaic world (DESIGN.md); this surface decides
composition, content and behaviour, not the visual system. Code-led, from the three directions
mocked on UI-424, of which the maintainer chose A, the tour.

## Readers

- A person arriving from npm or GitHub deciding whether these are components for the kind of tool
  they build. The page tells them only true things; the proof is one tool, working, in a window of
  its own, which shows them each claim the page makes as they read it.
- A coding agent that needs the route through the docs, as a plain ordered list of links, and reads
  the page as Markdown: the cover's words, the three claims, the sheet, and no sample data.

## Memorable moment

Scrolling down the claims and watching the window beside them answer each one: its rows grow for a
finger, then it turns into a Windows window with a blue caption, into Dracula, Kabushiki and Warm
Ink while the page stays in the visitor's own theme, then it opens a failed run's log. The window
stays until the last claim's words have gone under the header, and leaves with them.

## Direction contract

- **THESIS.** A tour: the page says three true things, and a working tool shows each one as it is
  read. Words and window stand side by side, never interleaved: the words are the page's, on its
  ground; the window is a window. It refuses a window that only sits there, which a visitor cannot
  tell apart from a screenshot, and it refuses sample modules tiled among the facts.
- **OWN-WORLD.** The default style as DESIGN.md records it, unchanged: the cover and the claims on
  the grey page's ground, the window a `window` pane with its titlebar, wearing a theme store of
  its own on its root, the sheet a `document` pane drawn as a reading page's card. Only the h1 and
  the claims' headings step outside the UI type scale; a claim not being shown is in quiet ink.
- **STORY.** The visitor reads that these are components for tools people live in all day, with
  the Releases console beside the words. Scrolling, each claim reaches the middle of the screen and
  the window shows it: touch sizes for "Dense with a mouse, generous with a thumb.", a walk through
  looks for "The theme is the user's." (still under reduced motion), the Log tab for "Viewers for
  what tools produce."; the control under each claim lets them pick for themselves, and a pick
  under a claim makes it the one shown wherever the page is scrolled. Then the window leaves, and
  the sheet carries By AI, for AI, Packages and For agents. An agent reads For agents and follows
  it in order.
- **FIRST VIEWPORT.** At 1440×900, below the site header: on the left a narrow column, the cover
  centred in it (the h1 at display size, the lede opening with the brand line, the install line
  with Copy, Get started as the primary button and Open the gallery beside it); on the right the
  whole window, a viewport tall, its titlebar named after the demo with Open, the console in the
  visitor's own theme. Get started is the one primary button on the page's ground; the console in
  the window keeps its own. Below xl (1280px) there is no window: the cover, a link card to the
  demo, the claims as plain sections, the sheet.
- **FORM.** A tour, direction A of three (A tour, B a wall of every demo, C a front-door search
  box), chosen by the maintainer on UI-424 among directions mocked on real components;
  seed:8ffba76b715c47a7, rolled after that choice, so it recorded the build and chose nothing.
- **FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review,
  the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- UI-429: under touch sizes a table row's title cut short draws no ellipsis and runs to the cell's
  edge, so the pointer claim's window shows it. The tour ships after it.
