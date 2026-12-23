/**
 * What scripts/build-css.ts writes into dist/css/ beyond one file for each in src/css/: the
 * registrations the parts read, and every part's base and look in one file.
 */
export const BUILT_CSS = ["all.css", "properties.css"] as const;

/**
 * What it writes beside them for @orz/ui alone, for a page without Tailwind: the tokens, and the
 * page's stylesheet, which imports them.
 */
export const PAGE_CSS = ["page.css", "tokens.css"] as const;
