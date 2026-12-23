import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import * as pagefind from "pagefind";
import { partSpellings } from "./part-names.ts";

/** A prerendered page and its route. */
export interface IndexedPage {
  route: string;
  html: string;
}

/**
 * A code block's strips in a page's own text, drawn by the library, which cannot mark them
 * `data-pagefind-ignore`: the tag, the name and the cut bar's words work the block and answer
 * no search, where the code they frame may.
 */
const BLOCK_STRIPS = [
  "orz-fence-tools",
  "orz-content-header",
  "orz-content-collapse-bar",
];

/**
 * The files of a Pagefind index of the pages, each a path within pagefind/
 * and its bytes. Only what a page marks `data-pagefind-body` is indexed, so
 * the nav and the 404 page stay out. Pages go in by route, base left off:
 * Pagefind's script puts the base it is loaded from in front of every URL it
 * hands back.
 */
export async function searchFiles(pages: Iterable<IndexedPage>) {
  const { index, errors } = await pagefind.createIndex({
    excludeSelectors: BLOCK_STRIPS.flatMap(partSpellings).map(
      (name) => `.${name}`,
    ),
  });
  if (!index) throw new Error(`pagefind: ${errors.join("; ")}`);
  for (const { route, html } of pages) {
    const added = await index.addHTMLFile({ url: route, content: html });
    if (added.errors.length > 0) {
      throw new Error(`pagefind: ${route}: ${added.errors.join("; ")}`);
    }
  }
  const got = await index.getFiles();
  if (got.errors.length > 0) {
    throw new Error(`pagefind: ${got.errors.join("; ")}`);
  }
  // The dev server's one backend would otherwise keep every index it was
  // asked for, one per edit, a few MB each.
  await index.deleteIndex();
  return got.files;
}

/**
 * Writes the search index of the pages into `dir`, every file whole by the
 * time it returns. Not with `index.writeFiles`: Pagefind's backend answers it
 * while its writes are still queued on its own threads, and nothing waits for
 * those: `closeSearch()` kills it, and a backend left to exit on a closed
 * stdin calls `exit(0)`. Under load, a file it had created stayed empty.
 */
export async function writeSearchIndex(
  pages: Iterable<IndexedPage>,
  dir: string,
) {
  for (const { path, content } of await searchFiles(pages)) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}

/** Pagefind runs as a child process; a build that has written its index lets it go. */
export const closeSearch = () => pagefind.close();
