import type { ContentRendererProps } from "@orz/ui-content";
import { DocumentContent, type DocumentParse } from "./document-shell.tsx";
import { loadYamlReader } from "./load-yaml.ts";

/**
 * Past this a file has no tree, only its text: `yaml` reads about a megabyte in a second and a
 * half, on the main thread.
 */
const YAML_PREVIEW_MAX_BYTES = 2 * 1024 * 1024;

const load = (): Promise<DocumentParse> =>
  loadYamlReader().then(({ readYaml }) => readYaml);

export function Yaml(props: ContentRendererProps) {
  const { source } = props;
  if (source.kind !== "file") return null;
  return (
    <DocumentContent
      {...props}
      source={source}
      load={load}
      format="YAML"
      maxBytes={YAML_PREVIEW_MAX_BYTES}
    />
  );
}
