import type { ContentRendererProps } from "@orz/ui-content";
import { DocumentContent, type DocumentParse } from "./document-shell.tsx";
import { loadTomlReader } from "./load-toml.ts";

/**
 * Past this a file has no tree, only its text: the parser reads about a megabyte in a quarter of
 * a second, on the main thread.
 */
const TOML_PREVIEW_MAX_BYTES = 8 * 1024 * 1024;

const load = (): Promise<DocumentParse> =>
  loadTomlReader().then(({ readToml }) => readToml);

export function Toml(props: ContentRendererProps) {
  const { source } = props;
  if (source.kind !== "file") return null;
  return (
    <DocumentContent
      {...props}
      source={source}
      load={load}
      format="TOML"
      maxBytes={TOML_PREVIEW_MAX_BYTES}
    />
  );
}
