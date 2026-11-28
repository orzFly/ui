import {
  type ContentRenderer,
  type ContentSource,
  isPatchFile,
} from "@orz/ui-content";

function accepts(source: ContentSource): boolean {
  if (source.kind === "inline") {
    const lang = source.lang?.toLowerCase();
    return lang === "diff" || lang === "patch";
  }
  return isPatchFile(source);
}

/**
 * The registry entry for unified diffs: a source tagged `diff` or `patch` (a fenced block) and a
 * file `isPatchFile` calls a patch, in either placement. Each is drawn as one diff per file under
 * its commit's subject and message, with a file list and a toggle back to the text as written.
 * Register it before `codeContent`, which takes every inline source and text file.
 *
 * A fence that is not a patch, such as a bare `+`/`-` snippet, stays highlighted text; a file
 * that is not one says so above its text. The controls go into the title bar a surrounding card
 * lends (`useContentTitleBar`), or into a frame of the patch's own. In a document a long patch is
 * cut at the shared cap, and its bar opens it in the attachment viewer, unless its `collapse` is
 * false. The view is fetched the first time it draws.
 */
export const patchContent: ContentRenderer = {
  name: "patch",
  accepts,
  display: "block",
  loadComponent: () =>
    import("./patch-content-view.tsx").then((view) => view.Patch),
};
