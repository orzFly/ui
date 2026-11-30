import {
  type FileLike,
  isHtmlFile,
  isJsonFile,
  isMarkdownFile,
  isPatchFile,
  isTomlFile,
  isYamlFile,
} from "@orz/ui-content";

/** The bare type: `Text/HTML; charset=utf-8` and `text/html` are one type. */
const typeOf = (file: FileLike) =>
  (file.mime ?? "").split(";")[0]?.trim().toLowerCase() ?? "";

const isXmlType = (type: string) =>
  type === "application/xml" ||
  type === "text/xml" ||
  /^application\/[^/]+\+xml$/.test(type);

/**
 * The extensions pierre reads as the language a file is written in, the first being the one to
 * give a name that has none of them; undefined for a file the name alone tells.
 */
function languageOf(file: FileLike): readonly string[] | undefined {
  const type = typeOf(file);
  if (isJsonFile(file)) {
    if (type === "application/json5") return ["json5"];
    if (
      type === "application/x-ndjson" ||
      type === "application/jsonl" ||
      /\.ndjson$/i.test(file.name)
    )
      return ["jsonl"];
    return ["json", "jsonc", "json5", "jsonl"];
  }
  if (isYamlFile(file)) return ["yaml", "yml"];
  if (isTomlFile(file)) return ["toml"];
  // Before XML: an XHTML page is `+xml`.
  if (isHtmlFile(file)) return ["html", "htm"];
  if (isXmlType(type)) return ["xml", "xsl", "xslt"];
  if (isMarkdownFile(file)) return ["md", "markdown"];
  if (isPatchFile(file)) return ["diff", "patch"];
  return undefined;
}

/**
 * The name a file's code view is highlighted by. pierre reads the language off the name's
 * extension alone, so a file whose type, or whose kind, says what it is written in (`payload`
 * declared `application/json`, a `Pipfile`) would show as plain text: it gets that language's
 * extension added. A name that already reads as the language is kept as it is.
 */
export function highlightName(file: FileLike): string {
  const language = languageOf(file);
  if (language === undefined) return file.name;
  const name = file.name.toLowerCase();
  if (language.some((extension) => name.endsWith(`.${extension}`))) {
    return file.name;
  }
  return `${file.name}.${language[0]}`;
}
