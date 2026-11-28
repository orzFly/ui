import type { ContentSource } from "../types.ts";
import type { FileSource } from "./viewer.tsx";

export type FrameContentOptions = {
  /** Where the frame loads the file from. Default: the provider's `viewHref`, else `url`. */
  src?: (file: FileSource) => string;
};

/** Every media renderer accepts only files, so its component only ever sees one. */
export function fileOf(source: ContentSource): FileSource {
  if (source.kind !== "file") throw new Error("expected a file source");
  return source;
}
