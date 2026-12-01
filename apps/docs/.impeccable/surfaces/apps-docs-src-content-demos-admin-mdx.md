---
version: 1
slug: "apps-docs-src-content-demos-admin-mdx"
primary_target: "apps/docs/src/content/demos/admin.mdx"
related_targets: ["apps/docs/src/demos/admin/admin.tsx"]
---

# Admin demo

## Scope and mode

The docs site's Admin demo, route `/demos/admin/` (`apps/docs/src/content/demos/admin.mdx`,
`layout: "bare"`, its component `Admin` in `apps/docs/src/demos/admin/`), a full-page demo inside
`DemoPage`'s box: a workspace's admin with its sections in a bar across the top. Mode: Operate,
inside the established module-mosaic world (DESIGN.md); this surface decides composition, content
and behaviour, not the visual system. Code-led.

## Readers

- A person weighing the library who wants to see a whole-page shape the other demos lack: no
  sidebar, a page title standing on the ground over a mosaic of modules.
- A coding agent that reads its files as an example of a top-bar admin: places in the address,
  changes with Undo, the states a page can be in (new, held back, not there).

## Memorable moment

Clicking a number on the Overview and landing on the people it counts; changing a role, removing
someone, and the toast's Undo taking back that one change alone.

## Direction contract

- **THESIS.** An admin's sections live in one line across the top, and each page is modules
  standing on the ground under its own title line. It refuses the workbench of a sidebar beside
  one card that fills the box.
- **OWN-WORLD.** The library's default style itself: the module mosaic, white modules on the grey
  ground, the primary only for where the reader is and the main action; it brings no colour of its
  own, and status colour only for status (an expired invitation, two-step sign-in off, storage
  nearly full).
- **STORY.** The reader sees how the workspace stands, follows a number to the people it counts;
  changes a role, removes someone, invites people, and can take each back; switches to a new
  workspace and sees it start from nothing; goes somewhere they may not see, or that is not there,
  and is told so with a way on.
- **FIRST VIEWPORT.** At 1440×900 on the demo page: the top bar (workspace, five sections,
  account), "Overview" on the ground in one line, then recent activity two columns wide on the
  left, and seats, two-step sign-in and invitations in the column on the right.
- **FORM.** Top bar across, seventh on the ordered list; seed:2ee614563f1307bb.
- **FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review,
  the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

None.
