import { AMOLED_TERMINAL, amoled as deriveAmoled } from "./amoled.ts";
import { AMOLED_VARIANT, DEFAULT_VARIANT } from "./tokens.ts";
import type {
  ColorScheme,
  Palette,
  ResolvedPalette,
  ResolvedTerminal,
  ResolveOptions,
  TerminalPalette,
  TerminalTheme,
  Theme,
} from "./types.ts";

const SCHEMES: readonly ColorScheme[] = ["light", "dark"];

/** The color schemes the theme has, light first. */
export function schemesOf(theme: TerminalTheme): ColorScheme[] {
  return SCHEMES.filter((scheme) => theme[scheme] !== undefined);
}

// Own keys only: a variant id comes from a stored pref, and "constructor"
// must not find Object.prototype's.
function variantOf<V>(
  variants: Record<string, V> | undefined,
  id: string | undefined,
): V | undefined {
  if (id === undefined || id === DEFAULT_VARIANT || variants === undefined) {
    return undefined;
  }
  return Object.hasOwn(variants, id) ? variants[id] : undefined;
}

/**
 * `default` (labelled `defaultVariantLabel`, else "Default") first, then each
 * id once, in the order of the palette with the most variants (light on a
 * tie), then the other's. Throws when two palettes give one id different
 * labels, which would leave a menu showing one entry that means two things.
 */
export function variantsOf(
  theme: TerminalTheme,
): { id: string; label: string }[] {
  const out = [
    { id: DEFAULT_VARIANT, label: theme.defaultVariantLabel ?? "Default" },
  ];
  const count = (scheme: ColorScheme) =>
    Object.keys(theme[scheme]?.variants ?? {}).length;
  const schemes = schemesOf(theme).sort((a, b) => count(b) - count(a));
  for (const scheme of schemes) {
    const variants = theme[scheme]?.variants ?? {};
    for (const [id, { label }] of Object.entries(variants)) {
      if (id === DEFAULT_VARIANT) continue;
      const seen = out.find((v) => v.id === id);
      if (seen === undefined) out.push({ id, label });
      else if (seen.label !== label) {
        throw new Error(
          `theme ${theme.id}: variant ${id} is "${seen.label}" on one side and "${label}" on the other`,
        );
      }
    }
  }
  return out;
}

/** True when every palette of the theme carries UI tokens. */
export function isUiTheme(theme: TerminalTheme): theme is Theme {
  return schemesOf(theme).every(
    (scheme) => (theme[scheme] as Partial<Palette>).tokens !== undefined,
  );
}

/**
 * The side's own AMOLED form, which its author tuned, where the default
 * variant shows in AMOLED; any other variant derives one with `amoled()`.
 */
function tunedAmoled<V>(
  scheme: ColorScheme,
  options: ResolveOptions,
  variants: Record<string, V> | undefined,
  picked: V | undefined,
): V | undefined {
  if (scheme !== "dark" || !options.amoled || picked !== undefined) {
    return undefined;
  }
  return variantOf(variants, AMOLED_VARIANT);
}

/** null when the theme has no palette for `scheme`. An unknown variant resolves to default. */
export function resolvePalette(
  theme: Theme,
  scheme: ColorScheme,
  variant?: string,
  options: ResolveOptions = {},
): ResolvedPalette | null {
  const palette: Palette | undefined = theme[scheme];
  if (palette === undefined) return null;
  const picked = variantOf(palette.variants, variant);
  const tuned = tunedAmoled(scheme, options, palette.variants, picked);
  const over = tuned ?? picked;
  const tokens = { ...palette.tokens, ...over?.tokens };
  const terminal = { ...palette.terminal, ...over?.terminal };
  const amoled = scheme === "dark" && options.amoled === true;
  const derived =
    amoled && tuned === undefined ? deriveAmoled({ tokens, terminal }) : null;
  const resolved: ResolvedPalette = {
    tokens: { ...tokens, ...derived?.tokens },
    terminal: { ...terminal, ...derived?.terminal },
    variant: picked === undefined ? DEFAULT_VARIANT : (variant as string),
    amoled,
  };
  const syntax = over?.syntax ?? palette.syntax;
  if (syntax !== undefined) resolved.syntax = syntax;
  if (palette.styleTokens !== undefined) {
    resolved.styleTokens = { ...palette.styleTokens };
  }
  return resolved;
}

/** In AMOLED, the terminal's background goes black, unless the side tuned its own form. */
export function resolveTerminal(
  theme: TerminalTheme,
  scheme: ColorScheme,
  variant?: string,
  options: ResolveOptions = {},
): ResolvedTerminal | null {
  const palette: TerminalPalette | undefined = theme[scheme];
  if (palette === undefined) return null;
  const picked = variantOf(palette.variants, variant);
  const tuned = tunedAmoled(scheme, options, palette.variants, picked);
  const amoled = scheme === "dark" && options.amoled === true;
  return {
    terminal: {
      ...palette.terminal,
      ...(tuned ?? picked)?.terminal,
      ...(amoled && tuned === undefined && AMOLED_TERMINAL),
    },
    variant: picked === undefined ? DEFAULT_VARIANT : (variant as string),
    amoled,
  };
}
