import type { ContentRenderer } from "@orz/ui-content";
import { dialectOf } from "./json-dialect.ts";

/**
 * The registry entry for JSON files: a file named `.json`, `.jsonc` or `.json5`, or typed
 * `application/json` or `application/ld+json`, drawn as a `JsonView` in the viewer only. Text
 * that does not parse goes to the renderers after it, under the parse error, so list it before
 * the code renderer. The view is fetched the first time it draws.
 */
export const jsonContent: ContentRenderer = {
  name: "json",
  accepts: (source, placement) =>
    placement === "viewer" &&
    source.kind === "file" &&
    !source.deleted &&
    dialectOf(source) !== null,
  display: "block",
  loadComponent: () => import("./content-view.tsx").then((view) => view.Json),
};
