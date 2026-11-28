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
 * `application/yaml`, `application/x-yaml`, `text/yaml` or `text/x-yaml`, up to 2 MB, drawn as
 * a `JsonView` in the viewer only. Text that does not parse goes to the renderers after it,
 * under the parse error, so list it before the code renderer. The view is fetched the first time
 * a YAML file opens, then the `yaml` package beside the file's text; when the package's fetch
 * fails the text goes to the renderers after it too, under the reason and a Retry.
 */
export const yamlContent: ContentRenderer = {
  name: "yaml",
  accepts: (source, placement) =>
    placement === "viewer" &&
    source.kind === "file" &&
    !source.deleted &&
    isYaml(source),
  display: "block",
  loadComponent: () =>
    import("./yaml-content-view.tsx").then((view) => view.Yaml),
};
