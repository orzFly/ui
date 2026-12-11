import type { ContentSource } from "./types.ts";

type FileSource = Extract<ContentSource, { kind: "file" }>;

/**
 * Where Download saves the file from: its `downloadUrl`, else its `url`. Undefined when it has
 * neither, and nothing offers it to download.
 */
export function downloadUrlOf(
  file: Pick<FileSource, "url" | "downloadUrl">,
): string | undefined {
  return file.downloadUrl ?? file.url;
}

/**
 * Where the page's own scripts fetch the file's bytes: its `rawUrl`, else its `url`. Undefined
 * when it has neither, and only a `load` can give its text.
 */
export function rawUrlOf(
  file: Pick<FileSource, "url" | "rawUrl">,
): string | undefined {
  return file.rawUrl ?? file.url;
}
