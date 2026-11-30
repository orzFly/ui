import type { ContentRendererProps } from "@orz/ui-content";
import { DocumentContent, type DocumentParse } from "./document-shell.tsx";
import { dialectOf } from "./json-dialect.ts";
import type { JsonDialect } from "./parse.ts";

/**
 * Past this a file has no tree, only its text: the text is held and parsed whole before the tree
 * is drawn.
 */
const JSON_PREVIEW_MAX_BYTES = 64 * 1024 * 1024;

const DIALECT_NAME: Record<JsonDialect, string> = {
  json: "JSON",
  jsonc: "JSONC",
  json5: "JSON5",
};

// The parser is this package's own, fetched with the tree it feeds: a card
// that shows the text needs neither.
const LOAD: Record<JsonDialect, () => Promise<DocumentParse>> = {
  json: () =>
    import("./parse.ts").then(
      ({ parseJson }) =>
        (text: string) =>
          parseJson(text, { dialect: "json" }),
    ),
  jsonc: () =>
    import("./parse.ts").then(
      ({ parseJson }) =>
        (text: string) =>
          parseJson(text, { dialect: "jsonc" }),
    ),
  json5: () =>
    import("./parse.ts").then(
      ({ parseJson }) =>
        (text: string) =>
          parseJson(text, { dialect: "json5" }),
    ),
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
