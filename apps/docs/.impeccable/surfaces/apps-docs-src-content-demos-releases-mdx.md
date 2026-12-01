---
version: 1
slug: "apps-docs-src-content-demos-releases-mdx"
primary_target: "apps/docs/src/content/demos/releases.mdx"
related_targets: ["apps/docs/src/demos/releases/releases.tsx"]
---

# Releases demo

## Scope and mode

The docs site's Releases demo, route `/demos/releases/` (`apps/docs/src/content/demos/releases.mdx`,
`layout: "bare"`, its component `Releases` in `apps/docs/src/demos/releases/`), a demo page inside
`DemoPage`; the same component, embedded, is the home page's window. Mode: Operate, inside the
established module-mosaic world (DESIGN.md); this surface decides composition, content and
behaviour, not the visual system. Code-led.

## Readers

- A person weighing the library who wants to feel a whole tool built from it: one they could
  keep open all day, where every control does what it says.
- A coding agent that reads its files as an example of how the components wire together.

## Memorable moment

Picking two releases and rolling them back, the list changing at once and the toast's Undo
putting them back; editing a plan and being stopped, politely, on the way out.

## Direction contract

- **THESIS.** A release console open all day, every control wired to another: the filters change
  the list, the list's pick changes the details, the order in Settings changes Promote, a saved
  colour changes the sidebar. Its complexity comes from the links between parts, not from
  decoration. It refuses the dashboard of cards and charts.
- **OWN-WORLD.** The site's own style and theme, as DESIGN.md records the default one, and
  whatever the visitor picked: an app `Pane` with its panes as cards on the grey page, the sidebar
  on the ground, framed tabs, a toolbar band and a status line. It brings no colour of its own;
  an environment's colour is data the user sets, not decoration.
- **STORY.** On opening, the failed canary is in front, Retry beside it; the visitor narrows to
  production's failures, rolls them back in bulk and undoes it, and is stopped when leaving a
  plan unsaved.
- **FIRST VIEWPORT.** At 1440×900 on the demo page: the top bar, the sidebar, about twenty rows of
  releases, the failed canary's details on the right with Overview open, and the status line. In
  the home page's window, the same, shorter.
- **FORM.** An app with everything in it, second of five on the Gallery round's ranked list;
  seed:256f87d7fcb9a60d.
- **FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review,
  the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

None.
