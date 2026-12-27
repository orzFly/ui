import { type ContentRenderer, isMailFile, rawUrlOf } from "@orz/ui-content";
import type { FileSource } from "@orz/ui-content/attachment";

export { MAIL_PREVIEW_MAX_BYTES } from "./preview-limit.ts";

export type EmlContentOptions = {
  /** As `MailMessage`'s: where a browser tab shows a part of the message. */
  viewHref?: (part: FileSource) => string | undefined;
};

/**
 * The registry entry for mail messages (`.eml`, `message/rfc822`), drawn as `MailMessage`, its
 * plain/HTML switch in the bar the surface lends, the viewer's title bar or an `attachmentCard`'s
 * header, and Source beside it, which shows the message as it was sent through the renderers
 * after this one. Register it before `codeContent`, which draws that text (and takes every
 * message), and before `hexContent`, which takes every file that is not text. In a document with
 * no card around, the message is that text. Give the file an address to read where you can, a
 * `rawUrl` or a `url`: its bytes keep an 8bit body in its own charset, which the text from `load`
 * may have lost.
 * The view is fetched the first time a message opens, then postal-mime beside the message; when
 * postal-mime's fetch fails the message says so, with a Retry.
 */
export function emlContent(options: EmlContentOptions = {}): ContentRenderer {
  return {
    name: "eml",
    accepts: (source) =>
      source.kind === "file" &&
      !source.deleted &&
      isMailFile(source) &&
      (rawUrlOf(source) !== undefined || source.load !== undefined),
    display: "block",
    loadComponent: () =>
      import("./content-view.tsx").then((view) => view.emlFile(options)),
  };
}
