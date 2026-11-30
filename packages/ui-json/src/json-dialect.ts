import { type ContentSource, isJsonFile } from "@orz/ui-content";
import type { JsonDialect } from "./parse.ts";

/**
 * The dialect a JSON file (`isJsonFile`) is read in: JSON5's declared type, else its name's (a
 * `.json5` or `.jsonc` served as JSON, say), else JSON. JSON Lines is one document a line, never a
 * tree: by its type or, with none, by its name, it has none.
 */
export function dialectOf(source: ContentSource): JsonDialect | null {
  if (source.kind !== "file" || !isJsonFile(source)) return null;
  const type = source.mime?.toLowerCase().split(";")[0]?.trim() ?? "";
  if (type === "application/json5") return "json5";
  if (type === "application/x-ndjson" || type === "application/jsonl") {
    return null;
  }
  const name = source.name.toLowerCase();
  if (name.endsWith(".json5")) return "json5";
  if (name.endsWith(".jsonc")) return "jsonc";
  // Named JSON Lines, it is lines unless a type says it is JSON.
  const generic =
    type === "" || type === "application/octet-stream" || type === "text/plain";
  if (generic && /\.(jsonl|ndjson)$/.test(name)) return null;
  return "json";
}
