import { type ContentRenderer, isMailFile } from "@orz/ui-content";

export { MAIL_PREVIEW_MAX_BYTES } from "./preview-limit.ts";

/**
 * The registry entry for mail messages (`.eml`, `message/rfc822`), drawn as `MailMessage` in the
 * viewer only, with its plain/HTML switch in the viewer's title bar. Register it before
 * `hexContent`, which takes every file that is not text. Give the file a `url` where you can: its
 * bytes keep an 8bit body in its own charset, which the text from `load` may have lost.
 * The view is fetched the first time a message opens, then postal-mime beside the message; when
 * postal-mime's fetch fails the viewer says so, with a Retry.
 */
export const emlContent: ContentRenderer = {
  name: "eml",
  accepts: (source, placement) =>
    placement === "viewer" &&
    source.kind === "file" &&
    !source.deleted &&
    isMailFile(source) &&
    (source.url !== undefined || source.load !== undefined),
  display: "block",
  loadComponent: () => import("./content-view.tsx").then((view) => view.Eml),
};
