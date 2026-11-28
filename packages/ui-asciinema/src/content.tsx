import type { ContentRenderer, ContentSource } from "@orz/ui-content";

export { CAST_MAX_BYTES } from "./preview-limit.ts";

function isCast(source: ContentSource): boolean {
  if (source.kind === "inline") return false;
  return (
    /\.cast$/i.test(source.name) ||
    source.mime?.toLowerCase() === "application/x-asciicast"
  );
}

/**
 * The registry entry for asciinema recordings: a `.cast` file, or one typed
 * `application/x-asciicast`, in either placement. Register it ahead of any renderer that would
 * take a `.cast` as text. The player is fetched the first time it draws.
 */
export const asciinemaContent: ContentRenderer = {
  name: "asciinema",
  accepts: isCast,
  display: "block",
  loadComponent: () => import("./content-view.tsx").then((view) => view.Cast),
};
