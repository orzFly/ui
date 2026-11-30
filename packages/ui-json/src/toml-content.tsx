import { type ContentRenderer, isTomlFile } from "@orz/ui-content";

/**
 * The registry entry for TOML files (`isTomlFile`): typed `application/toml`,
 * `application/x-toml` or `text/x-toml`, or named `.toml`, `Cargo.lock`, `poetry.lock`, `uv.lock`
 * or `Pipfile` (in any case) under a generic or plain text type, drawn as a `JsonView` tree up
 * to 8 MB, or as its text, which the renderers after it draw, so list it before the code renderer.
 * Source switches between them as it does for `jsonContent`: a tree in the viewer, the text in an
 * `attachmentCard`. Text that does not parse stays text, under the parse error. The view is
 * fetched the first time a TOML file draws, then the tree and `toml-eslint-parser` the first time
 * the tree shows, beside the file's text; when the parser's fetch fails the text stays, under the
 * reason and a Retry.
 */
export const tomlContent: ContentRenderer = {
  name: "toml",
  accepts: (source) =>
    source.kind === "file" && !source.deleted && isTomlFile(source),
  display: "block",
  loadComponent: () =>
    import("./toml-content-view.tsx").then((view) => view.Toml),
};
