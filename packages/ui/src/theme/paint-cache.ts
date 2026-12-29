import {
  type ColorScheme,
  renderDeclarations,
  renderPageAnsiDeclarations,
  renderTerminalDeclarations,
  resolvePalette,
  resolveTerminal,
  type Skin,
  type TerminalTheme,
  type Theme,
} from "@orz/themes";
import {
  fitPick,
  type ThemePick,
  type ThemePref,
  type ThemeSlots,
} from "./pref.ts";

/** One side of the paint cache: the declarations each scheme would write. */
export interface PaintSide {
  theme: string;
  variant?: string;
  /** Read back by a store that does not persist its pref; the paint guard reads only the sides. */
  amoled?: true;
  light?: string;
  dark?: string;
  /** What the paint guard dresses each scheme in. */
  skins?: Partial<Record<ColorScheme, Skin>>;
}

/** What a page paints before its store is up: the store writes it, and the paint guard replays it. */
export interface PaintCache {
  ui?: PaintSide;
  terminal?: PaintSide;
}

/** The schemes a pick fitted to its theme can show: both under system on a two-palette theme. */
export function schemesFor(pick: ThemePick): ColorScheme[] {
  return pick.mode === "system" ? ["light", "dark"] : [pick.mode];
}

/** How the pick shows a side, for `resolvePalette` and `resolveTerminal`. */
export const optionsOf = (pick: ThemePick) => ({
  amoled: pick.amoled === true,
});

/** The cache of a pref already normalized against `slots`. */
export function paintCacheOf(
  pref: ThemePref,
  { themes, terminalThemes }: ThemeSlots,
): PaintCache {
  const cache: PaintCache = {};
  if (pref.ui && themes) {
    const id = pref.ui.theme;
    const theme = themes.find((t) => t.id === id) as Theme;
    const ui = fitPick(pref.ui, theme);
    const side: PaintSide = { theme: ui.theme };
    if (ui.variant) side.variant = ui.variant;
    if (ui.amoled) side.amoled = true;
    for (const scheme of schemesFor(ui)) {
      const palette = resolvePalette(theme, scheme, ui.variant, optionsOf(ui));
      if (palette === null) continue;
      side[scheme] = [
        renderDeclarations(palette.tokens, scheme),
        renderTerminalDeclarations(palette.terminal),
        ...(pref.terminal && terminalThemes
          ? [renderPageAnsiDeclarations(palette.terminal)]
          : []),
      ].join(" ");
      if (palette.skin !== undefined)
        side.skins = { ...side.skins, [scheme]: palette.skin };
    }
    cache.ui = side;
  }
  if (pref.terminal && terminalThemes) {
    const id = pref.terminal.theme;
    const theme = terminalThemes.find((t) => t.id === id) as TerminalTheme;
    const pick = fitPick(pref.terminal, theme);
    const side: PaintSide = { theme: pick.theme };
    if (pick.variant) side.variant = pick.variant;
    if (pick.amoled) side.amoled = true;
    for (const scheme of schemesFor(pick)) {
      const own = resolveTerminal(theme, scheme, pick.variant, optionsOf(pick));
      if (own !== null) side[scheme] = renderTerminalDeclarations(own.terminal);
    }
    cache.terminal = side;
  }
  return cache;
}
