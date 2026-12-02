---
version: 1
slug: "apps-docs-src-content-demos-index-mdx"
primary_target: "apps/docs/src/content/demos/index.mdx"
related_targets: ["apps/docs/src/demos/demo-wall.tsx"]
---

# Demos wall

## Scope and mode

The docs site's demos index, route `/demos/` (`apps/docs/src/content/demos/index.mdx`,
`layout: "bare"`, its wall `DemoWall` in `apps/docs/src/demos/demo-wall.tsx`), every demo as a
picture of itself on a wall of `PreviewCard`s; the pictures are SVGs of each demo page's preview,
taken with Chromium (`apps/docs/scripts/wall.ts`) and kept in `apps/docs/public/demos/`. Mode:
Experience, inside the established module-mosaic world (DESIGN.md); this surface decides
composition, content and behaviour, and adds one part to the library, `PreviewCard`. Code-led,
from direction B mocked on UI-424, as the maintainer pinned it on UI-425.

## Readers

- A person weighing the library who wants to see, before opening any one demo, how many whole
  tools it makes and that each of them can wear any theme.
- A coding agent that reads the page as Markdown: the demos as a list of heading links, each with
  its one line, and follows the one its task needs.

## Memorable moment

Switching the page between light and dark: Releases, leading the wall in the site's own theme,
turns with it, while the eleven pictures around it keep the themes they wear.

## Direction contract

- **THESIS.** Every demo at once, each in a theme of its own: one look proves that these are whole
  tools and that any of them wears any theme. The page refuses what it was, a catalogue of cards
  holding paragraphs and package badges.
- **OWN-WORLD.** The module mosaic as DESIGN.md records it, unchanged: the grey page's ground;
  each demo a `PreviewCard`, its picture a card on the ground (the rule, the 2px corner, the
  surface shadow, lifting 1px under the pointer) holding the demo as its own page shows it, in its
  own theme and at its own proportions, and under it the name in medium ink, the look in quiet ink
  and one line of what the demo is in quiet ink. Under raymond the wall is Explorer's thumbnails
  view: each picture in a 1px shadow edge, nothing lifts, the dotted focus rectangle round the
  name. The page brings no colour of its own: the colour on the wall is the twelve pictures'.
- **STORY.** A visitor sees a dozen working tools in a dozen looks, finds Releases leading the
  wall in the site's own theme, light or dark as their page is, reads the names, and opens one. An
  agent reads the Markdown copy: the demos as a list, each a heading link with its line.
- **FIRST VIEWPORT.** At 1440×900 below the site header: one band about 170px tall, "Demos" at
  heading size with the lede under it on the wall's left edge, the Code / About sentence on the
  third column's line, bottom-aligned; then the wall: Releases as a 2×2 picture (about 945px wide,
  1440:1040) in Tessera, Gallery (Tokyo Night) at the top of the right column and Settings
  (Windows Standard · Raymond) at its foot, its picture's bottom on Releases' and its name on
  Releases' line. No primary button: every picture is the way in.
- **SIGNATURE.** Switch the page between light and dark: Releases turns with it while the other
  eleven keep their own. Motion: a picture lifts 1px under the pointer over 100ms, not under
  reduced motion or raymond; nothing else moves.
- **FORM.** A wall of demo pictures, direction B of UI-424, pinned by the user on UI-425; seed:
  none (no roll: the user pinned the direction).
- **FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review,
  the verdict, DESIGN.md, and every shipping picture carrying its provenance

## Unresolved

None.
