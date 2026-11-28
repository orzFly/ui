import type { ContentRendererProps } from "@orz/ui-content";
import { loadTomlReader } from "./load-toml.ts";
import { DocumentContent, type DocumentParse } from "./loaded-document.tsx";

/**
 * Past this a file goes to the renderers after this one: the parser reads about a megabyte in a
 * quarter of a second, on the main thread.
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
