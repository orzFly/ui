import {
  defineQuerySchema,
  parseQuery,
  queryFilters,
  queryTerms,
} from "@orz/query";

/**
 * A page as the search box finds it by its title. Kept apart from pages.ts,
 * which loads every page, so a test can load this alone.
 */
export interface PageEntry {
  route: string;
  title: string;
  /** Its place in the nav, `Guidelines · Platforms`, shown and never matched. */
  where: string;
  /** The nav's top-level directory it sits in, `guidelines`; what `in:` names. */
  section: string;
}

/**
 * The search box's grammar: words, and `in:` for one of the nav's sections.
 * The sections come from the nav, so a new top-level directory is one more
 * value with nothing written here.
 */
export function searchSchema(sections: readonly string[]) {
  return defineQuerySchema({
    qualifiers: {
      in: {
        value: { kind: "enum", values: sections },
        hint: "a section of the site",
      },
    },
  });
}

/** The same grammar with any section, for reading a query alone. */
const ANY_SECTION = defineQuerySchema({
  qualifiers: { in: { value: { kind: "free" } } },
});

/** A query's words and the sections its `in:` keeps, lowercased. */
export function readQuery(query: string): {
  words: string[];
  sections: string[];
} {
  const parts = parseQuery(ANY_SECTION, query);
  return {
    words: queryTerms(parts).flatMap(wordsOf),
    sections: queryFilters(parts)
      .filter((filter) => filter.key === "in" && !filter.negated)
      .flatMap((filter) => filter.values.map((v) => v.toLowerCase())),
  };
}

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * A word without the ending English inflects it with, so `theme` and
 * `Theming`, `style` and `Styles` meet. Only where three letters stay, or
 * `uses` and `us` would.
 */
function stem(word: string): string {
  for (const ending of ["ing", "es", "ed", "s", "e"]) {
    if (word.endsWith(ending) && word.length - ending.length >= 3) {
      return word.slice(0, -ending.length);
    }
  }
  return word;
}

/** 0: a title word begins with `typed`; 1: only their stems meet; null: neither. */
function meet(title: readonly string[], typed: string): 0 | 1 | null {
  if (title.some((word) => word.startsWith(typed))) return 0;
  const root = stem(typed);
  if (title.some((word) => stem(word) === root)) return 1;
  return null;
}

/**
 * The pages whose title each typed word meets, by a title word it begins
 * or by their stems. Only the title counts: a page's place in the nav would
 * have `ui` list every guideline. `in:` keeps the sections it names. In
 * three bands, each in the entries' own order (the nav's): titles that
 * begin with the first word, titles with a word that does, then titles the
 * first word meets only by its stem.
 */
export function matchPages(
  entries: readonly PageEntry[],
  query: string,
): PageEntry[] {
  const { words, sections } = readQuery(query);
  const [first] = words;
  if (first === undefined) return [];
  const bands: PageEntry[][] = [[], [], []];
  for (const entry of entries) {
    if (sections.length > 0 && !sections.includes(entry.section)) continue;
    const title = wordsOf(entry.title);
    if (words.some((word) => meet(title, word) === null)) continue;
    const band = entry.title.toLowerCase().startsWith(first)
      ? 0
      : meet(title, first) === 0
        ? 1
        : 2;
    bands[band]?.push(entry);
  }
  return bands.flat();
}
