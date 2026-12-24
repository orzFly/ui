import {
  AMOLED_VARIANT,
  builtinThemes,
  type ColorScheme,
  type ResolvedPalette,
  resolvePalette,
  schemesOf,
  type Tokens,
  variantsOf,
} from "../src/index.ts";

/**
 * Every palette under every variant the theme offers, and each dark one again
 * in AMOLED (`<variant> amoled`); a variant a side lacks resolves to that
 * side's default, which is what the page shows. A variant that paints a side
 * exactly as an earlier one does is listed once, under the earlier name.
 */
export const resolvedPalettes: {
  name: string;
  tokens: Tokens;
  syntax?: ResolvedPalette["syntax"];
  scheme: ColorScheme;
}[] = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) => {
    const seen = new Set<string>();
    const shown = variantsOf(theme)
      .filter(({ id }) => id !== AMOLED_VARIANT)
      .flatMap(({ id }) =>
        (scheme === "dark" ? [false, true] : [false]).map((amoled) => ({
          id: amoled ? `${id} amoled` : id,
          // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
          ...resolvePalette(theme, scheme, id, { amoled })!,
        })),
      );
    return shown.flatMap(({ id, tokens, syntax }) => {
      const key = JSON.stringify([tokens, syntax]);
      if (seen.has(key)) return [];
      seen.add(key);
      return [
        {
          name: `${theme.id} ${scheme} ${id}`,
          tokens,
          syntax,
          scheme,
        },
      ];
    });
  }),
);

/**
 * Palettes with rows under a test's floor for now, by test, each holding the
 * lowest such a row may fall to and naming what takes it away.
 */
const EXEMPT: Record<string, Record<string, number>> = {
  // Syntax colours drawn for a page a shade off the groove, which batch 7 of
  // UI-589 steps for it.
  syntax: {
    "prohibitorum light nord": 4.45,
    "prohibitorum light matcha": 4.44,
    "prohibitorum light lavender": 4.37,
    "prohibitorum dark nord": 4.37,
  },
  // A dark tag's fill holds 24% of its colour until batch 2 of UI-589 takes it
  // to 18% with badge.css, and these mixes read at 4.5:1 there.
  "tag-blend": {
    "solarized dark default": 4.46,
    "vs dark default": 4.45,
    "gruvbox dark default": 4.46,
    "dracula dark default": 4.42,
    "nord dark default": 4.45,
    "one-dark dark default": 4.42,
    "monokai dark default": 4.47,
    "afterglow dark default": 4.45,
  },
  // Solved against a 24% fill, Frappé's red turns pale enough to come near its
  // neighbours; at 18% it parts again.
  "tags-apart": {
    "catppuccin dark frappe": 0.033,
    "catppuccin dark frappe amoled": 0.033,
    "catppuccin dark frappe-gray": 0.032,
    "catppuccin dark frappe-gray amoled": 0.032,
  },
  // A count on a tinted lane that is still mixed into the page. Batch 3 of
  // UI-589 makes a lane a groove, on whose tint the quiet words are held.
  lane: {
    "solarized dark default": 4.34,
    "catppuccin dark frappe": 4.09,
    "catppuccin dark macchiato": 4.13,
    "catppuccin dark frappe-gray": 4.06,
    "catppuccin dark macchiato-gray": 4.12,
    "gruvbox dark default": 4.21,
    "prohibitorum dark default": 4.4,
    "prohibitorum dark nord": 4.11,
    "prohibitorum dark matcha": 4.09,
    "dracula dark default": 4.21,
    "nord dark default": 4.31,
    "tokyo-night dark default": 4.39,
    "one-dark dark default": 4.12,
    "monokai dark default": 4.41,
    "afterglow dark default": 4.22,
  },
};

/**
 * The rows under `floor`, or under their palette's exemption, and every
 * exemption of `test` whose palette has no row under `floor` any more, so the
 * list cannot go stale. A row is named after its palette, then what it is.
 */
export function failures(
  test: string,
  rows: { name: string; ratio: number }[],
  floor: number,
): string[] {
  const exempt = Object.entries(EXEMPT[test] ?? {});
  const covers = (palette: string, row: string) =>
    row.startsWith(`${palette} `);
  const below = rows
    .filter(
      (r) =>
        r.ratio <
        (exempt.find(([palette]) => covers(palette, r.name))?.[1] ?? floor),
    )
    .map((r) => `${r.name} ${r.ratio.toFixed(floor < 1 ? 3 : 2)}`);
  const stale = exempt
    .filter(
      ([palette]) =>
        !rows.some((r) => covers(palette, r.name) && r.ratio < floor),
    )
    .map(([palette]) => `stale exemption: ${palette}`);
  return [...below, ...stale];
}
