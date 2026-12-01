---
version: 1
slug: "apps-docs-src-content-demos-gallery-mdx"
primary_target: "apps/docs/src/content/demos/gallery.mdx"
related_targets: ["apps/docs/src/demos/gallery/gallery.tsx"]
---

# Gallery demo

## Scope and mode

The docs site's Gallery, route `/demos/gallery/` (`apps/docs/src/content/demos/gallery.mdx`,
`layout: "bare"`, its component in `apps/docs/src/demos/gallery/`), a demo page inside
`DemoPage`. Mode: Experience, inside the established module-mosaic world (DESIGN.md); this surface
decides composition, content and behaviour, not the visual system. Code-led: the page is built
from the library's own components, with no comp.

## Readers

- A person weighing the library who wants to see everything it has at once, and to try any piece
  of it in place before opening its Storybook page.
- A coding agent that reads the About panel's list of the pages the gallery's files import.

## Memorable moment

Typing a few letters into Filter components narrows a sheet of a hundred live tiles to the two or
three that match, each still working, the matched letters marked in the lid.

## Direction contract

- **THESIS.** A contact sheet: the whole library laid out on one sheet, every tile alive, the
  visitor trying each in place; the interface recedes behind the tiles. It refuses the component
  catalogue as a column of links over screenshots.
- **OWN-WORLD.** The site's own style, as DESIGN.md records the default one, and whatever style
  and theme the visitor picked: white `Frame` plates a module gap apart on the grey page, each
  under its raised `FrameBar` lid, the export's name in the lid in semibold mono; section headings
  as `GroupHeading`s in mono. The gallery brings no colour or type of its own.
- **STORY.** The visitor sees at a glance how much the library holds, filters by name to the one
  they came for, works it inside its tile, and follows the lid to its Storybook page for every
  prop.
- **FIRST VIEWPORT.** At 1440×900, below the site header and the demo bar, the gallery's toolbar
  (Filter components, then Package: `@orz/ui`), then the `@orz/ui` section's first four rows of
  five tiles, Avatar first.
- **FORM.** The contact sheet, fourth of five on the ranked list; seed:256f87d7fcb9a60d.
- **FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review,
  the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

None.
