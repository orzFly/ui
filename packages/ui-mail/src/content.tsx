import { type ContentRenderer, isMailFile } from "@orz/ui-content";

export { MAIL_PREVIEW_MAX_BYTES } from "./preview-limit.ts";

/**
 * The registry entry for mail messages (`.eml`, `message/rfc822`), drawn as `MailMessage`, its
 * plain/HTML switch in the bar the surface lends, the viewer's title bar or an `attachmentCard`'s
 * header, and Source beside it, which shows the message as it was sent through the renderers
 * after this one. Register it before `codeContent`, which draws that text (and takes every
 * message), and before `hexContent`, which takes every file that is not text. In a document with
 * no card around, the message is that text. Give the file a `url` where you can: its bytes keep an
 * 8bit body in its own charset, which the text from `load` may have lost.
 * The view is fetched the first time a message opens, then postal-mime beside the message; when
 * postal-mime's fetch fails the message says so, with a Retry.
 */
export const emlContent: ContentRenderer = {
  name: "eml",
  accepts: (source) =>
    source.kind === "file" &&
    !source.deleted &&
    isMailFile(source) &&
    (source.url !== undefined || source.load !== undefined),
  display: "block",
  loadComponent: () => import("./content-view.tsx").then((view) => view.Eml),
};
