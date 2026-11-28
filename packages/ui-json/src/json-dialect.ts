import type { ContentSource } from "@orz/ui-content";
import type { JsonDialect } from "./parse.ts";

/** The dialect a file is read in: its extension's, or JSON when only its type said JSON. */
export function dialectOf(source: ContentSource): JsonDialect | null {
  if (source.kind !== "file") return null;
  const name = source.name.toLowerCase();
  if (name.endsWith(".json5")) return "json5";
  if (name.endsWith(".jsonc")) return "jsonc";
  if (name.endsWith(".json")) return "json";
  const mime = source.mime?.toLowerCase().split(";")[0]?.trim();
  if (mime === "application/json" || mime === "application/ld+json") {
    return "json";
  }
  return null;
}
