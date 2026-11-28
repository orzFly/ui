import type { ContentRendererProps } from "@orz/ui-content";
import { dialectOf } from "./json-dialect.ts";
import { DocumentContent, type DocumentParse } from "./loaded-document.tsx";
import { type JsonDialect, parseJson } from "./parse.ts";

/**
 * Past this a file goes to the renderers after this one: the text is held and parsed whole
 * before the tree is drawn.
 */
const JSON_PREVIEW_MAX_BYTES = 64 * 1024 * 1024;

const DIALECT_NAME: Record<JsonDialect, string> = {
  json: "JSON",
  jsonc: "JSONC",
  json5: "JSON5",
};

const PARSE: Record<JsonDialect, DocumentParse> = {
  json: (text) => parseJson(text, { dialect: "json" }),
  jsonc: (text) => parseJson(text, { dialect: "jsonc" }),
  json5: (text) => parseJson(text, { dialect: "json5" }),
};

// The JSON parser is this package's own, already loaded.
const LOAD: Record<JsonDialect, () => Promise<DocumentParse>> = {
  json: async () => PARSE.json,
  jsonc: async () => PARSE.jsonc,
  json5: async () => PARSE.json5,
};

export function Json(props: ContentRendererProps) {
  const { source } = props;
  const dialect = dialectOf(source);
  if (source.kind !== "file" || dialect === null) return null;
  return (
    <DocumentContent
      {...props}
      source={source}
      load={LOAD[dialect]}
      format={DIALECT_NAME[dialect]}
      maxBytes={JSON_PREVIEW_MAX_BYTES}
    />
  );
}
