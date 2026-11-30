import { type ContentRenderer, isYamlFile } from "@orz/ui-content";

/**
 * The registry entry for YAML files (`isYamlFile`): typed `application/yaml`,
 * `application/x-yaml`, `text/yaml`, `text/x-yaml` or a `+yaml` type, or named `.yaml` or `.yml`
 * under a generic or plain text type, drawn as a `JsonView`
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
    source.kind === "file" && !source.deleted && isYamlFile(source),
  display: "block",
  loadComponent: () =>
    import("./yaml-content-view.tsx").then((view) => view.Yaml),
};
