import type { ContentSource } from "../types.ts";
import type { FileSource } from "./viewer.tsx";

export type FrameContentOptions = {
  /**
   * Where the frame loads the file from. Default: the provider's `viewHref`, else `url`; an object
   * URL (`blob:`) in `url` comes before `viewHref`.
   *
   * Given to `pdfContent`, it is the app's word for the type as well: neither its frame nor the
   * `<embed>` an iPhone draws has a sandbox, and both run what is sent as `text/html`. The server
   * has to answer with `application/pdf` and `X-Content-Type-Options: nosniff`, never with the type
   * whoever uploaded the file gave it.
   */
  src?: (file: FileSource) => string;
};

export type HtmlContentOptions = FrameContentOptions & {
  /**
   * The frame's `sandbox` tokens for a file. Default: `allow-scripts`, which runs the file's
   * scripts on an opaque origin, holding no cookies or storage and reaching nothing of the app's.
   *
   * Add `allow-same-origin` only for a file the frame loads from a site of its own, so that it
   * keeps storage and cookies there and loads the files beside it. Loaded from the app's origin,
   * or a subdomain of the app's site, the file's scripts would call the app's API with the
   * reader's cookies, and on the app's very origin reach into the page around the frame and
   * lift their own sandbox.
   */
  sandbox?: (file: FileSource) => string;
};

/** Every media renderer accepts only files, so its component only ever sees one. */
export function fileOf(source: ContentSource): FileSource {
  if (source.kind !== "file") throw new Error("expected a file source");
  return source;
}
