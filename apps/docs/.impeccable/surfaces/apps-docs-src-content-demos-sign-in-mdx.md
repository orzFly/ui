---
version: 1
slug: "apps-docs-src-content-demos-sign-in-mdx"
primary_target: "apps/docs/src/content/demos/sign-in.mdx"
related_targets: ["apps/docs/src/demos/sign-in/sign-in.tsx"]
---

# Sign in demo

## Scope and mode

The docs site's Sign in demo, route `/demos/sign-in/` (`apps/docs/src/content/demos/sign-in.mdx`,
`layout: "bare"`, its component `SignIn` in `apps/docs/src/demos/sign-in/`), a full-page demo
inside `DemoPage`'s box: a sign-in page and the steps around it, each step a place in the hash.
Mode: Operate, inside the established module-mosaic world (DESIGN.md); this surface decides
composition, content and behaviour, not the visual system. Code-led.

## Readers

- A person weighing the library who wants to see the single-task page every app has: one module,
  a few fields, and every error said where it happened.
- A coding agent that reads its files as an example of a form flow: fields composed from `Label`,
  `Input` or `PasswordInput` and `FieldError`, focus on the first wrong field, the whole form's
  error above the buttons.

## Memorable moment

Typing a wrong password and being told under the field, with the focus already there; asking for
a code by mail and watching Resend count down.

## Direction contract

- **THESIS.** One module stands on the ground and knows who is coming back before it asks for a
  password. It refuses the marketing sign-in of a large picture beside half a screen of form.
- **OWN-WORLD.** The library's default style itself: the module mosaic, one white module on the
  grey ground, the primary for Sign in and nothing else; it brings no colour of its own, and the
  destructive colour only for what went wrong.
- **STORY.** The reader is recognised as the remembered account, is told in place what to change
  when the password is wrong, gets back in with a code from the mail when it is forgotten, and
  after the second step goes on to the Admin demo.
- **FIRST VIEWPORT.** On the grey ground, high in the box, one 26rem module: the workspace mark
  and title, alice's avatar and address, the password, Sign in, the passkey, and Use another
  account.
- **FORM.** Number-led (this page takes its "say what is already known first"), fifth on the
  ordered list; seed:2ee614563f1307bb.
- **FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review,
  the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

None.
