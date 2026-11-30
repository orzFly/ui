import type { ContentRenderer, ContentSource } from "@orz/ui-content";

export { ANSI_PREVIEW_MAX_BYTES } from "./preview-limit.ts";

function isAnsi(source: ContentSource): boolean {
  if (source.kind === "inline") return source.lang?.toLowerCase() === "ansi";
  if (/\.ansi$/i.test(source.name)) return true;
  const mime = source.mime?.split(";")[0]?.trim().toLowerCase();
  return mime === "text/x-ansi";
}

function isLog(source: ContentSource): boolean {
  if (source.kind === "inline") return source.lang?.toLowerCase() === "log";
  if (/\.log$/i.test(source.name)) return true;
  const mime = source.mime?.split(";")[0]?.trim().toLowerCase();
  return mime === "text/x-log";
}

/**
 * The registry entry for terminal output: a source tagged `ansi` (a fenced block) and a `.ansi` or
 * `text/x-ansi` file, in either placement. Register it before any renderer that takes every inline
 * source, such as `codeContent`, which draws a file's text when the reader presses Source in the
 * bar a surface lends (an embed card's header, the viewer's title bar); a fence has no Source, its
 * text being the document's own. A file over `ANSI_PREVIEW_MAX_BYTES` gets the download link. The
 * view is fetched the first time it draws.
 */
export const ansiContent: ContentRenderer = {
  name: "ansi",
  accepts: isAnsi,
  display: "block",
  loadComponent: () => import("./content-view.tsx").then((view) => view.Ansi),
};

/**
 * The registry entry for logs: a source tagged `log` and a `.log` or `text/x-log` file, drawn with
 * level chips, the level filter and search. Register it before `codeContent`, which claims the same
 * sources and stops at a far smaller size, and draws a file's text behind Source, as for
 * `ansiContent`. Files share `ansiContent`'s cap. The view is fetched the first time it draws.
 */
export const logContent: ContentRenderer = {
  name: "log",
  accepts: isLog,
  display: "block",
  loadComponent: () => import("./content-view.tsx").then((view) => view.Log),
};
