import {
  AMOLED_VARIANT,
  builtinThemes,
  type ColorScheme,
  type ResolvedPalette,
  resolvePalette,
  schemesOf,
  stylesOf,
  type Tokens,
  variantsOf,
} from "../src/index.ts";

/**
 * Every palette under every variant the theme offers, and each dark one again
 * in AMOLED (`<variant> amoled`); a variant a side lacks resolves to that
 * side's default, which is what the page shows. A variant that paints a side
 * exactly as an earlier one does is listed once, under the earlier name, so an
 * exemption names each painted palette once.
 */
export const resolvedPalettes: {
  name: string;
  tokens: Tokens;
  styleTokens?: Record<string, string>;
  syntax?: ResolvedPalette["syntax"];
  styles: readonly string[];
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
    return shown.flatMap(({ id, tokens, styleTokens, syntax }) => {
      const key = JSON.stringify([tokens, syntax]);
      if (seen.has(key)) return [];
      seen.add(key);
      return [
        {
          name: `${theme.id} ${scheme} ${id}`,
          tokens,
          styleTokens,
          syntax,
          styles: stylesOf(theme),
          scheme,
        },
      ];
    });
  }),
);

/**
 * Pairs kept below a test's floor on purpose, by test and row name, each
 * holding the lowest ratio it may fall to: the palette's own, rounded down, so
 * a change that makes one worse still fails. Catppuccin is used as published;
 * see src/themes/catppuccin.ts. So is Prohibitorum: Citrus's primary is a
 * yellow fill that Prohibitorum never sets as text, and Graphite keeps
 * Prohibitorum's lighter sidebar ring.
 */
// On Catppuccin's light side "default" is Latte and "mocha-gray" is Latte
// Gray, which every Gray variant paints; on the dark side each id is its own
// flavour. Prohibitorum's "default" is Graphite.
const EXEMPT: Record<string, Record<string, number>> = {
  primary: {
    "prohibitorum light citrus primary/background": 1.32,
  },
  text: {
    "catppuccin light default muted-foreground/background": 4.36,
    "catppuccin light default muted-foreground/muted": 3.19,
    "catppuccin light default success/background": 2.95,
    "catppuccin light default success/popover": 2.95,
    "catppuccin light default warning/background": 2.3,
    "catppuccin light default warning/popover": 2.3,
    "catppuccin light mocha-gray muted-foreground/background": 4.31,
    "catppuccin light mocha-gray muted-foreground/muted": 3.15,
    "catppuccin light mocha-gray success/background": 2.95,
    "catppuccin light mocha-gray success/popover": 2.95,
    "catppuccin light mocha-gray warning/background": 2.31,
    "catppuccin light mocha-gray warning/popover": 2.31,
    "catppuccin dark frappe muted-foreground/muted": 4.25,
    "catppuccin dark frappe-gray muted-foreground/muted": 4.24,
    // A file tree's status colours, and an ignored file's muted one, kept on
    // a hovered or current row's accent and in a sidebar: the colour says the
    // status on the page, and the letter says it on every surface.
    "picotera light default destructive/accent": 4.17,
    "picotera light default destructive/sidebar-accent": 3.75,
    "picotera light default success/accent": 4.2,
    "picotera light default success/sidebar-accent": 3.78,
    "picotera light default warning/accent": 4.3,
    "picotera light default warning/sidebar-accent": 3.87,
    "picotera dark default destructive/accent": 4.31,
    "picotera dark default destructive/sidebar-accent": 4.31,
    "vs light default destructive/sidebar-accent": 4.01,
    "vs light default success/sidebar-accent": 4,
    "vs light default warning/accent": 4.09,
    "vs light default warning/sidebar": 4.38,
    "vs light default warning/sidebar-accent": 3.63,
    "vs light default muted-foreground/sidebar-accent": 4.48,
    "vs dark default destructive/accent": 3.45,
    "vs dark default destructive/sidebar-accent": 3.45,
    "vs dark default amoled destructive/accent": 4.27,
    "vs dark default amoled destructive/sidebar-accent": 4.27,
    "github light default destructive/sidebar-accent": 4.27,
    "github light default success/accent": 4.4,
    "github light default success/sidebar-accent": 4.01,
    "github light default warning/accent": 4.22,
    "github light default warning/sidebar-accent": 3.85,
    "github dark default destructive/accent": 3.74,
    "github dark default destructive/sidebar-accent": 3.74,
    "github dark default amoled destructive/accent": 4.1,
    "github dark default amoled destructive/sidebar-accent": 4.1,
    "catppuccin light default destructive/accent": 3.51,
    "catppuccin light default destructive/sidebar": 4.46,
    "catppuccin light default destructive/sidebar-accent": 3.51,
    "catppuccin light default success/accent": 2.16,
    "catppuccin light default success/sidebar": 2.74,
    "catppuccin light default success/sidebar-accent": 2.16,
    "catppuccin light default warning/accent": 1.69,
    "catppuccin light default warning/sidebar": 2.15,
    "catppuccin light default warning/sidebar-accent": 1.69,
    "catppuccin light default muted-foreground/accent": 3.2,
    "catppuccin light default muted-foreground/sidebar": 4.06,
    "catppuccin light default muted-foreground/sidebar-accent": 3.2,
    "catppuccin light mocha-gray destructive/accent": 3.52,
    "catppuccin light mocha-gray destructive/sidebar": 4.47,
    "catppuccin light mocha-gray destructive/sidebar-accent": 3.52,
    "catppuccin light mocha-gray success/accent": 2.16,
    "catppuccin light mocha-gray success/sidebar": 2.75,
    "catppuccin light mocha-gray success/sidebar-accent": 2.16,
    "catppuccin light mocha-gray warning/accent": 1.69,
    "catppuccin light mocha-gray warning/sidebar": 2.15,
    "catppuccin light mocha-gray warning/sidebar-accent": 1.69,
    "catppuccin light mocha-gray muted-foreground/accent": 3.16,
    "catppuccin light mocha-gray muted-foreground/sidebar": 4.02,
    "catppuccin light mocha-gray muted-foreground/sidebar-accent": 3.16,
    "catppuccin dark frappe destructive/accent": 3.56,
    "catppuccin dark frappe destructive/sidebar-accent": 3.56,
    "catppuccin dark frappe muted-foreground/accent": 4.26,
    "catppuccin dark frappe muted-foreground/sidebar-accent": 4.26,
    "catppuccin dark frappe-gray destructive/accent": 3.56,
    "catppuccin dark frappe-gray destructive/sidebar-accent": 3.56,
    "catppuccin dark frappe-gray muted-foreground/accent": 4.25,
    "catppuccin dark frappe-gray muted-foreground/sidebar-accent": 4.25,
    "gruvbox light default destructive/sidebar-accent": 4.1,
    "gruvbox light default success/accent": 4.28,
    "gruvbox light default success/sidebar-accent": 3.82,
    "gruvbox light default warning/accent": 4.31,
    "gruvbox light default warning/sidebar-accent": 3.85,
    "gruvbox light default muted-foreground/sidebar-accent": 4.43,
    "gruvbox dark default destructive/accent": 3.23,
    "gruvbox dark default destructive/sidebar-accent": 3.23,
    "gruvbox dark default success/accent": 3.3,
    "gruvbox dark default success/sidebar-accent": 3.3,
    "gruvbox dark default warning/accent": 4.13,
    "gruvbox dark default warning/sidebar-accent": 4.13,
    "gruvbox dark default muted-foreground/accent": 4.14,
    "gruvbox dark default muted-foreground/sidebar-accent": 4.14,
    "gruvbox dark default amoled destructive/accent": 4.23,
    "gruvbox dark default amoled destructive/sidebar-accent": 4.23,
    "gruvbox dark default amoled success/accent": 4.32,
    "gruvbox dark default amoled success/sidebar-accent": 4.32,
    "prohibitorum light default success/sidebar-accent": 4.21,
    "prohibitorum light default warning/sidebar-accent": 3.95,
    "prohibitorum light default muted-foreground/sidebar-accent": 4.38,
    "prohibitorum light nord destructive/sidebar-accent": 4.33,
    "prohibitorum light nord success/accent": 4.17,
    "prohibitorum light nord success/sidebar": 4.4,
    "prohibitorum light nord success/sidebar-accent": 3.61,
    "prohibitorum dark nord destructive/accent": 4.49,
    "prohibitorum dark nord destructive/sidebar-accent": 4.49,
    "prohibitorum dark nord success/accent": 4.45,
    "prohibitorum dark nord success/sidebar-accent": 4.45,
    "prohibitorum dark nord muted-foreground/accent": 4.33,
    "prohibitorum dark nord muted-foreground/sidebar-accent": 4.33,
    "prohibitorum light sand success/accent": 4.38,
    "prohibitorum light sand success/sidebar-accent": 3.98,
    "prohibitorum light sand warning/accent": 4.1,
    "prohibitorum light sand warning/sidebar-accent": 3.74,
    "prohibitorum light sand muted-foreground/sidebar-accent": 4.49,
    "prohibitorum light matcha success/accent": 4.47,
    "prohibitorum light matcha success/sidebar-accent": 3.88,
    "prohibitorum light matcha warning/accent": 4.19,
    "prohibitorum light matcha warning/sidebar": 4.38,
    "prohibitorum light matcha warning/sidebar-accent": 3.64,
    "prohibitorum light matcha muted-foreground/sidebar-accent": 4.28,
    "prohibitorum dark matcha muted-foreground/accent": 4,
    "prohibitorum dark matcha muted-foreground/sidebar-accent": 4,
    "prohibitorum light sakura success/accent": 4.43,
    "prohibitorum light sakura success/sidebar-accent": 3.98,
    "prohibitorum light sakura warning/accent": 4.15,
    "prohibitorum light sakura warning/sidebar-accent": 3.74,
    "prohibitorum light lavender destructive/sidebar-accent": 4.33,
    "prohibitorum light lavender success/accent": 4.38,
    "prohibitorum light lavender success/sidebar": 4.41,
    "prohibitorum light lavender success/sidebar-accent": 3.62,
    "prohibitorum light lavender muted-foreground/sidebar-accent": 4.22,
    "prohibitorum dark lavender destructive/accent": 4.35,
    "prohibitorum dark lavender destructive/sidebar-accent": 4.35,
    "prohibitorum light lagoon success/accent": 4.43,
    "prohibitorum light lagoon success/sidebar-accent": 3.97,
    "prohibitorum light lagoon warning/accent": 4.16,
    "prohibitorum light lagoon warning/sidebar-accent": 3.72,
    "prohibitorum light lagoon muted-foreground/sidebar-accent": 4.38,
    "prohibitorum light citrus success/sidebar-accent": 4.06,
    "prohibitorum light citrus warning/accent": 4.37,
    "prohibitorum light citrus warning/sidebar-accent": 3.8,
    "dracula dark default destructive/accent": 3.76,
    "dracula dark default destructive/sidebar-accent": 3.76,
    "nord dark default destructive/accent": 3.47,
    "nord dark default destructive/sidebar-accent": 3.47,
    "nord dark default success/accent": 4.47,
    "nord dark default success/sidebar-accent": 4.47,
    "tokyo-night dark default destructive/accent": 4.11,
    "tokyo-night dark default destructive/sidebar-accent": 4.11,
    "tokyo-night dark default muted-foreground/accent": 4.43,
    "tokyo-night dark default muted-foreground/sidebar-accent": 4.43,
    "one-dark dark default destructive/accent": 3.65,
    "one-dark dark default destructive/sidebar-accent": 3.65,
    "one-dark dark default warning/accent": 3.85,
    "one-dark dark default warning/sidebar-accent": 3.85,
    "one-dark dark default muted-foreground/accent": 4.36,
    "one-dark dark default muted-foreground/sidebar-accent": 4.36,
    "monokai dark default destructive/accent": 3.14,
    "monokai dark default destructive/sidebar-accent": 3.14,
    "monokai dark default success/accent": 4.22,
    "monokai dark default success/sidebar-accent": 4.22,
    "monokai dark default muted-foreground/accent": 4.47,
    "monokai dark default muted-foreground/sidebar-accent": 4.47,
    "monokai dark default amoled destructive/accent": 4.02,
    "monokai dark default amoled destructive/sidebar-accent": 4.02,
    "afterglow dark default destructive/accent": 3.85,
    "afterglow dark default destructive/sidebar-accent": 3.85,
    "afterglow dark default muted-foreground/accent": 4.43,
    "afterglow dark default muted-foreground/sidebar-accent": 4.43,
  },
  field: {
    "catppuccin light default input/background": 2.29,
    "catppuccin light default input/card": 2.29,
    "catppuccin light default input/popover": 2.29,
    "catppuccin light mocha-gray input/background": 2.28,
    "catppuccin light mocha-gray input/card": 2.28,
    "catppuccin light mocha-gray input/popover": 2.28,
    "catppuccin dark frappe input/background": 2.86,
    "catppuccin dark frappe input/card": 2.86,
    "catppuccin dark frappe input/popover": 2.86,
    "catppuccin dark frappe-gray input/background": 2.85,
    "catppuccin dark frappe-gray input/card": 2.85,
    "catppuccin dark frappe-gray input/popover": 2.85,
    "catppuccin dark frappe amoled input/background": 2.87,
    "catppuccin dark frappe amoled input/card": 2.87,
    "catppuccin dark frappe amoled input/popover": 2.87,
    "catppuccin dark frappe-gray amoled input/background": 2.86,
    "catppuccin dark frappe-gray amoled input/card": 2.86,
    "catppuccin dark frappe-gray amoled input/popover": 2.86,
  },
  focus: {
    "catppuccin light default ring/background": 2.8,
    "catppuccin light default ring/card": 2.8,
    "catppuccin light default ring/popover": 2.8,
    "catppuccin light default ring/muted": 2.05,
    "catppuccin light default sidebar-ring/sidebar": 2.61,
    "catppuccin light mocha-gray ring/background": 2.81,
    "catppuccin light mocha-gray ring/card": 2.81,
    "catppuccin light mocha-gray ring/popover": 2.81,
    "catppuccin light mocha-gray ring/muted": 2.05,
    "catppuccin light mocha-gray sidebar-ring/sidebar": 2.61,
    "prohibitorum light default sidebar-ring/sidebar": 2.47,
  },
  state: {
    "prohibitorum light citrus primary/background": 1.32,
    "prohibitorum light citrus primary/card": 1.36,
    "prohibitorum light citrus primary/accent": 1.18,
  },
  chart: {
    "catppuccin light default chart-2/background": 2.95,
    "catppuccin light default chart-3/background": 2.3,
    "catppuccin light mocha-gray chart-2/background": 2.95,
    "catppuccin light mocha-gray chart-3/background": 2.31,
    "prohibitorum light citrus chart-1/background": 1.32,
  },
  // A board column's count on its lane tinted with a tag colour, the least of
  // the nine: Catppuccin's muted text, which Latte keeps under 4.5:1 on its
  // own page already.
  lane: {
    "catppuccin light default muted-foreground/background tint": 3.86,
    "catppuccin light default muted-foreground/background target": 3.7,
    "catppuccin light mocha-gray muted-foreground/background tint": 3.82,
    "catppuccin light mocha-gray muted-foreground/background target": 3.66,
    "catppuccin dark frappe muted-foreground/background tint": 4.36,
    "catppuccin dark frappe muted-foreground/background target": 4.09,
    "catppuccin dark frappe-gray muted-foreground/background tint": 4.37,
    "catppuccin dark frappe-gray muted-foreground/background target": 4.08,
  },
  // Drawn for the page, these keep 4.5:1 there; a card or popover a step
  // lighter takes a colour of them a hair under.
  syntax: {
    "prohibitorum dark nord constant.numeric/card": 4.4,
    "prohibitorum dark nord constant.numeric/popover": 4.4,
    "prohibitorum dark nord variable.parameter/card": 4.39,
    "prohibitorum dark nord variable.parameter/popover": 4.39,
    "prohibitorum dark matcha keyword/card": 4.38,
    "prohibitorum dark matcha keyword/popover": 4.38,
  },
};

/**
 * The rows under `floor`, or under their own exemption, and every exemption
 * of `test` that no longer names a row under `floor`, so the list cannot go
 * stale.
 */
export function failures(
  test: string,
  rows: { name: string; ratio: number }[],
  floor: number,
): string[] {
  const exempt = EXEMPT[test] ?? {};
  const below = rows
    .filter((r) => r.ratio < (exempt[r.name] ?? floor))
    .map((r) => `${r.name} ${r.ratio.toFixed(2)}:1`);
  const stale = Object.keys(exempt)
    .filter((name) => !rows.some((r) => r.name === name && r.ratio < floor))
    .map((name) => `stale exemption: ${name}`);
  return [...below, ...stale];
}
