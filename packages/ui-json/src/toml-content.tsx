import type { ContentRenderer, ContentSource } from "@orz/ui-content";

/** Lock and manifest files written in TOML without the extension; other `.lock` files are not. */
const TOML_NAMES = new Set(["cargo.lock", "poetry.lock", "uv.lock", "pipfile"]);

function isToml(source: ContentSource): boolean {
  if (source.kind !== "file") return false;
  const name = source.name.toLowerCase();
  if (name.endsWith(".toml")) return true;
  if (TOML_NAMES.has(name.slice(name.lastIndexOf("/") + 1))) return true;
  return (
    source.mime?.toLowerCase().split(";")[0]?.trim() === "application/toml"
  );
}

/**
 * The registry entry for TOML files: a file named `.toml`, `Cargo.lock`, `poetry.lock`,
 * `uv.lock` or `Pipfile` (in any case), or typed `application/toml`, drawn as a `JsonView` tree up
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
    source.kind === "file" && !source.deleted && isToml(source),
  display: "block",
  loadComponent: () =>
    import("./toml-content-view.tsx").then((view) => view.Toml),
};
