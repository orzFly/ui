import {
  AMOLED_VARIANT,
  type ColorScheme,
  DEFAULT_SYNTAX,
  resolvePalette,
  type SyntaxInk,
  syntaxInk,
  type TextMateTheme,
  type Theme,
} from "@orz/themes";
import type { ThemePick } from "./pref.ts";

/** A syntax theme for each scheme: a name pierre resolves, or a theme drawn for the palette. */
export type SyntaxSlots = Record<ColorScheme, string | TextMateTheme>;

/** The syntax `resolvePalette` would give the side, read without resolving its tokens. */
function syntaxOf(
  theme: Theme,
  scheme: ColorScheme,
  variant: string | undefined,
  amoled: boolean,
): string | TextMateTheme | undefined {
  const palette = theme[scheme];
  const variants = palette?.variants;
  const own = (id: string | undefined) =>
    id !== undefined && variants && Object.hasOwn(variants, id)
      ? variants[id]
      : undefined;
  // In AMOLED the default variant shows the side's own AMOLED form, which
  // may carry a syntax of its own.
  const shown =
    own(variant) ??
    (amoled && scheme === "dark" ? own(AMOLED_VARIANT) : undefined);
  return shown?.syntax ?? palette?.syntax;
}

/**
 * The syntax themes for what `useTheme()` shows, a preview included, so they
 * follow a hovered variant as the page does. Under "system" each slot takes its
 * own palette's, because the light/dark choice is then made by CSS rather than
 * by a render. A pinned mode or a one-palette theme fills both slots from the
 * side on screen: the slot the browser will not paint is irrelevant. A palette
 * that names none keeps that slot of `DEFAULT_SYNTAX`. Either way
 * `slots[colorScheme]` is the side on screen's.
 */
export function syntaxSlots(shown: {
  theme: Theme;
  pick: ThemePick;
  colorScheme: ColorScheme;
}): SyntaxSlots {
  const { theme, pick, colorScheme } = shown;
  const both = pick.mode === "system" && theme.light && theme.dark;
  const slot = (scheme: ColorScheme) =>
    syntaxOf(
      theme,
      both ? scheme : colorScheme,
      pick.variant,
      pick.amoled === true,
    ) ?? DEFAULT_SYNTAX[scheme];
  return { light: slot("light"), dark: slot("dark") };
}

// By theme, then by the side and how it is shown: every code block on a page asks.
const inks = new WeakMap<Theme, Map<string, SyntaxInk>>();

function inkOf(
  theme: Theme,
  scheme: ColorScheme,
  variant: string | undefined,
  amoled: boolean,
): SyntaxInk | undefined {
  const known = inks.get(theme) ?? new Map<string, SyntaxInk>();
  inks.set(theme, known);
  const key = `${scheme} ${amoled} ${variant ?? ""}`;
  let ink = known.get(key);
  if (ink === undefined) {
    const palette = resolvePalette(theme, scheme, variant, { amoled });
    if (palette === null) return undefined;
    ink = syntaxInk(palette.tokens, scheme);
    known.set(key, ink);
  }
  return ink;
}

/**
 * What steps the colours of each slot's syntax theme to 4.5:1 on that side's grounds, for a theme
 * `syntaxSlots` gives by name: one from a collection is drawn for a page of its own, not for this
 * palette's blocks. One given as an object was held to its palette when it was made.
 */
export function syntaxInks(shown: {
  theme: Theme;
  pick: ThemePick;
  colorScheme: ColorScheme;
}): Record<ColorScheme, SyntaxInk> {
  const { theme, pick, colorScheme } = shown;
  const both = pick.mode === "system" && theme.light && theme.dark;
  const slot = (scheme: ColorScheme) =>
    inkOf(
      theme,
      both ? scheme : colorScheme,
      pick.variant,
      pick.amoled === true,
    ) ?? AS_WRITTEN;
  return { light: slot("light"), dark: slot("dark") };
}

/** For a side the theme does not have, which no palette says the grounds of. */
const AS_WRITTEN: SyntaxInk = {
  grounds: "",
  of: (colour) => colour,
  mark: (colour) => colour,
};
