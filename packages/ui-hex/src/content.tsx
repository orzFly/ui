import { type ContentRenderer, isTextFile } from "@orz/ui-content";

export { HEX_PREVIEW_MAX_BYTES } from "./preview-limit.ts";

/**
 * The registry entry for binary files: any file with a `url` that is not text, drawn as a hex
 * dump, in the viewer only. Register it last: it takes every binary file the renderers before it
 * pass on, so a viewer that has it previews a `.bin` or a `.zip` instead of offering a download.
 * A file over `HEX_PREVIEW_MAX_BYTES` gets the download link. The view is fetched the first time
 * it draws.
 */
export const hexContent: ContentRenderer = {
  name: "hex",
  accepts: (source, placement) =>
    placement === "viewer" &&
    source.kind === "file" &&
    source.url !== undefined &&
    !source.deleted &&
    !isTextFile(source),
  display: "block",
  loadComponent: () => import("./content-view.tsx").then((view) => view.Hex),
};
