import type { ContentRenderer } from "@orz/ui-content";
import { dialectOf } from "./json-dialect.ts";

/**
 * The registry entry for JSON files (`isJsonFile`, but JSON Lines): typed `application/json`,
 * `application/json5` or a `+json` type, or named `.json`, `.jsonc` or `.json5` under a generic or
 * plain text type, read in the dialect its type or name says. It draws a `JsonView` tree or the
 * file's text, which the renderers after it draw, so list it before the code renderer. Source in the bar a surface
 * lends switches between them: in the viewer the file opens as a tree, in an `attachmentCard` as
 * its text, the card's tree growing to its cut and scrolling there. Text that does not parse stays
 * text, under the parse error, with no Source; so does a file in a document with no card around.
 * The view is fetched the first time it draws, the tree and its parser the first time the tree
 * shows.
 */
export const jsonContent: ContentRenderer = {
  name: "json",
  accepts: (source) =>
    source.kind === "file" && !source.deleted && dialectOf(source) !== null,
  display: "block",
  loadComponent: () => import("./content-view.tsx").then((view) => view.Json),
};
