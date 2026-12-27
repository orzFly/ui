# @orz/ui-mail

Mail messages (`.eml`) drawn in the browser: the subject, sender, date and recipients, the body as
plain text or HTML, and the attachments, each of which opens in the attachment viewer with the
renderers the app registered, so a `.patch` from `git send-email` is drawn as a diff. The package
contributes a renderer to `@orz/ui-content`'s registry, so an `.eml` in a viewer or an embed card
is drawn without importing this package from its caller.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-mail @orz/query @orz/themes @orz/ui @orz/ui-content lucide-react radix-ui react \
  react-dom sonner
```
<!-- /generated -->

MIME parsing is [postal-mime](https://github.com/postalsys/postal-mime)'s, the one runtime
dependency of any size, about 30 KB gzipped; it is why this is a package of its own.
`@orz/ui-content` is a peer dependency so that the app and every content package share one registry.

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

A message brings its own look, as `@orz/ui`'s components do, so there is no stylesheet of this
package's to import. A page
that loads its stylesheets itself imports `styles.css`. The look is `mail-message`. It is drawn in cascade
layers that come before the app's own classes, so a class passed through `className`, and any rule of
the app's for a part (`.orz-mail-message-subject`), wins over it in every state.
`orz({ unstyled: ["mail-message"] })` from `@orz/ui/vite` turns it off. An HTML body's document is the
sender's: no rule of the page's, orz's or the app's, reaches into its frame.

## `emlContent`

```tsx
import { ContentRenderers } from "@orz/ui-content";
import { attachmentCard, imageContent } from "@orz/ui-content/attachment";
import { codeContent, patchContent } from "@orz/ui-code";
import { hexContent } from "@orz/ui-hex/content";
import { emlContent } from "@orz/ui-mail";

<ContentRenderers
  renderers={[
    attachmentCard(),
    imageContent(),
    patchContent,
    emlContent(),
    codeContent,
    hexContent,
  ]}
>
  …
</ContentRenderers>;
```

It takes a file that is `message/rfc822`, or a `.eml` under a generic type, and has a `rawUrl`, a
`url` or a `load`. Register it before `codeContent`, which draws the message as it was sent and takes every
message, and before `hexContent`, which takes every file that is not text. In a document,
`attachmentCard` frames the message as it frames text, and the card cuts a long one as it cuts a
document; with no card around, the message is the text it was sent as.

- **`rawUrl`**, else **`url`**, is fetched as bytes, so each part decodes in its own charset.
  `rawUrl` is for an app that serves the bytes its page reads apart from the address it shows.
- **`load`** is used when there is neither. Its text has already been decoded once, so a body sent
  as 8bit in a charset other than UTF-8 may come out garbled; give an address where you can.

Download, and the link a message that cannot be read falls back to, take the file's
`downloadUrl`, else its `url`.

The plain/HTML switch sits in the bar the surface lends, the viewer's title bar or the card's
header, and Source beside it shows the message as it was sent, headers and encoded parts as they
are, drawn by the renderers after this one. That text waits on the surface's text limits, as a text
file does; Copy copies it in either view. A message over `MAIL_PREVIEW_MAX_BYTES` offers its
download instead in the viewer, and in a card says it is too large to preview; a file that is not a
message says it could not be read.

`emlContent({ viewHref })` says where the links to a message's parts go, as `MailMessage`'s
`viewHref` does ([below](#where-an-attachments-links-go)). Make the renderer once, outside a
component, as the list `ContentRenderers` takes is.

## `MailMessage`

```tsx
import { MailMessage } from "@orz/ui-mail";

<MailMessage raw={bytes} />;
```

`raw` is an `ArrayBuffer`, a `Uint8Array` or a string, with the same charset caveat as `load`.
The message lays itself out in its parent's width and grows with its content. When it has both a
plain and an HTML body, a switch above the body picks one; plain text is first. A `format=flowed`
body wraps; any other keeps its lines as sent and scrolls sideways, so a diffstat stays aligned.

Attachments are listed in the message's order, unfolded, images as thumbnails. Each opens in a
viewer of its own over the message, paging through all of them, and drawn by the app's renderers:
render `MailMessage` under `ContentRenderers`.

### Where an attachment's links go

The sender writes an attachment's type as well as its bytes, so none of the addresses made for one
opens as a page of the app's. Opened in a tab, by a middle click or from the browser's menu, a link
shows what a browser shows by itself: a picture, a PDF, a sound or a video, and any text as plain
text. An HTML page is shown there in a frame sandboxed to scripts alone, which reaches none of the
app's storage or cookies, and an SVG as an image, which runs no script. Any other type is saved, and
so is every download, however its link is opened. The viewer's "Open in new tab" goes where the
link does.

A picture in a message has an address of its own, which the browser's menu opens and copies, and
which can be dragged to a tab. It is still only a picture there: an SVG that holds anything to run or
to fetch, a link included, is drawn from inside an SVG of the package's, which runs nothing and asks
the sender's host for nothing. It looks the same, except that one that moves stands still, and the
menu's "Save image" saves it in that form; Download saves the file as it was sent.

The viewer shows an HTML page as a preview: it runs none of the page's scripts and loads only what
the page brings itself, in the pages it frames as well. So opening one tells its sender nothing: the
page asks no host for anything and connects to none, until the reader follows a link in it. A page
that has scripts is shown under "Scripts in this page aren't run.", as one that draws itself by them
is blank there. Opened in a tab it is a web page: it runs its scripts and loads whatever it names.

An app with a page of its own for a part gives its address in `viewHref`, on `MailMessage` or on
`emlContent`, as `AttachmentViewerProvider` takes it for files:

```tsx
<MailMessage
  raw={bytes}
  viewHref={(part) => {
    const file = new URLSearchParams({ name: part.name, type: part.mime ?? "" });
    return `/part?${file}#${part.rawUrl}`;
  }}
/>;
```

It says where the list's links and "Open in new tab" go, in this message and in every message within
it. The viewer still shows the part itself, and Download still saves it. A part it returns undefined
for goes where it would without it. `part.rawUrl` is an object URL of its bytes as sent, which a page
of the app's own origin can fetch while the message is shown. `part.key` is the part's place in its
own message, from 0, so it does not tell a part from one of a message within.

### A part on a page of the app's own

Such a page takes the part from `useMailPartFile`, given its name, its type as the sender wrote it,
and its bytes. What comes back is a file for `Content`, the same that `MailMessage`'s list is made of,
with addresses made by the rule above: the page works out nothing from the type itself.

```tsx
import { Content } from "@orz/ui-content";
import { useMailPartFile } from "@orz/ui-mail";

function PartPage({ name, mime, content }: { name: string; mime: string; content: ArrayBuffer }) {
  const file = useMailPartFile({ name, mime, content });
  if (file === null) return null;
  return (
    <>
      <a href={file.downloadUrl} download={file.name}>Download</a>
      <Content source={file} placement="viewer" />
    </>
  );
}
```

- **`url`** is what draws the part: `Content` hands it to the app's renderers, and a page that draws
  by itself to an `<img>`, a player or a frame. It is undefined for a part that none of them draws,
  which can only be saved. An HTML part's is the preview the viewer shows, a page around the
  sender's.
- **`scriptsOff`** is true of an HTML part that has scripts, none of which that preview runs.
  `htmlContent` says so over the page; one that draws by itself says it too.
- **`downloadUrl`** saves the bytes as they were sent.
- **`tabUrl`** is for a link that opens the part in a tab of its own, and undefined for a part that a
  browser would only save. An HTML part is a web page there, which loads whatever it names, so its
  sender can tell that it was opened: link to it, and draw `url`.

The hook gives null until the addresses are made, and revokes them when the part changes or the page
goes; the part may be written out in the call, as here. `mailPartFile(part)` makes one outside a
component, and its caller calls the `revoke` it returns when it is done with. Neither brings in the
parser or the view of a message: an app's entry chunk grows by about 4 KB gzipped.

An app with a content policy of its own allows `blob:` in `img-src`, `media-src` and `frame-src`,
and `data:` in `img-src`, which an SVG is drawn from. Firefox keeps the app's policy for a picture
opened from its menu, and shows one drawn from inside an SVG of the package's only where `style-src`
allows `'unsafe-inline'`.

`parseMail(raw)` is the parser on its own, resolving to a `MailData`, and rejecting input with no
headers or past postal-mime's limits.

## Loading

`emlContent`'s own component, the mail reader, is fetched the first time it draws, like the parser
below: registering it puts only its description in an app's entry chunk. Until it arrives the
viewer holds `ContentLoading`; when it does not arrive, the viewer says so with a Retry
(`@orz/ui-content`'s "Loading a renderer's component").

postal-mime is only reached through `import()`, so a bundler splits it into a chunk of its own,
fetched the first time a message is read: an app that registers `emlContent` at its root carries
none of it until a message opens. `emlContent` fetches it beside the message's bytes. Until it has
arrived the message says it is reading; when it does not arrive, the message says so with the
browser's reason and a Retry that fetches it again, and `parseMail` rejects, fetching it again on
the next call.

## HTML bodies

An HTML body is drawn in an `<iframe sandbox>` without `allow-scripts`, so nothing in it runs, and
its `srcdoc` opens with a content policy that loads only what the message carries: inline images
(`cid:`) and `data:` URLs, each from an address that is only a picture when it is opened by itself,
as an attachment's is. Remote images, stylesheets and fonts are never fetched, so a tracking
pixel learns nothing, and the message says that they were not loaded. There is no control to load
them. A browser also looks hosts up and connects to them before there is a request for a policy to
refuse, so a message's `<link>`s, frames, `<template>`s and `srcset`s are taken out, and the lookup
of its links' hosts is turned off: opening a message tells no one that it was opened. Links open in
a new tab, without a referrer, an image map's and an SVG's among them, and nothing in a message
takes the frame itself to another page: a form does not submit, and a link in MathML, which no
browser opens in a new tab, is only its text. So is one that leads nowhere, `other.html` or an empty
`href` in a message without a `<base>`: a browser would complete it with the address of the app's
own page. A link to a place in the message (`#contents`, by `id` or by an anchor's `name`) scrolls
whatever the message sits in to that place, and the focus goes with it; one that names no place does
nothing. It adds nothing to the page's history, except in WebKit, which lets no page listen inside
such a frame: there the reader's Back undoes the jump first. The frame stays white under a dark
theme, as mail is written for a white page.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-mail` | `MailMessage`, `MailMessageProps`, `emlContent`, `EmlContentOptions`, `MAIL_PREVIEW_MAX_BYTES`, `parseMail`, `MailData`, `MailPart`, `MailAddress`, `useMailPartFile`, `mailPartFile`, `MailPartFile` |
| `@orz/ui-mail/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-mail/css/<name>` | `all.css`, `mail-message.base.css`, `mail-message.css`, `properties.css` |
| `@orz/ui-mail/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-mail/styles.css` | every look of the package, for a page that loads its stylesheets itself |
