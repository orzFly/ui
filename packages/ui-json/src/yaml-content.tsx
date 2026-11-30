import type { ContentRenderer, ContentSource } from "@orz/ui-content";

const YAML_MIMES = new Set([
  "application/yaml",
  "application/x-yaml",
  "text/yaml",
  "text/x-yaml",
]);

function isYaml(source: ContentSource): boolean {
  if (source.kind !== "file") return false;
  const name = source.name.toLowerCase();
  if (name.endsWith(".yaml") || name.endsWith(".yml")) return true;
  const mime = source.mime?.toLowerCase().split(";")[0]?.trim();
  return mime !== undefined && YAML_MIMES.has(mime);
}

/**
 * The registry entry for YAML files: a file named `.yaml` or `.yml`, or typed
 * `application/yaml`, `application/x-yaml`, `text/yaml` or `text/x-yaml`, drawn as a `JsonView`
 * tree up to 2 MB, or as its text, which the renderers after it draw, so list it before the code
 * renderer. Source switches between them as it does for `jsonContent`: a tree in the viewer, the
 * text in an `attachmentCard`. Text that does not parse stays text, under the parse error. The
 * view is fetched the first time a YAML file draws, then the tree and the `yaml` package the first
 * time the tree shows, beside the file's text; when the package's fetch fails the text stays,
 * under the reason and a Retry.
 */
export const yamlContent: ContentRenderer = {
  name: "yaml",
  accepts: (source) =>
    source.kind === "file" && !source.deleted && isYaml(source),
  display: "block",
  loadComponent: () =>
    import("./yaml-content-view.tsx").then((view) => view.Yaml),
};
