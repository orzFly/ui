import {
  AMOLED_VARIANT,
  type ColorScheme,
  DEFAULT_VARIANT,
  type TerminalTheme,
  type Theme,
} from "@orz/themes";

export type ThemeMode = "system" | ColorScheme;
export interface ThemePick {
  theme: string;
  /**
   * The mode asked for. A theme with one side shows that side whatever this says, and the next
   * theme takes it up again.
   */
  mode: ThemeMode;
  /** One id for the whole theme; absent = "default". */
  variant?: string;
  /** The dark side in AMOLED, wherever the pick shows dark. Stored only when true. */
  amoled?: boolean;
}
export interface ThemePref {
  /** Present exactly when the store has a UI slot. */
  ui?: ThemePick;
  /** Absent = the terminal follows the UI pick. */
  terminal?: ThemePick;
}

export interface ThemeSlots {
  themes?: readonly Theme[];
  terminalThemes?: readonly TerminalTheme[];
}

/**
 * The slugs `@orz/ui` stored before themes became data, so a pref saved by
 * an app that adopts the store keeps its theme.
 */
export const LEGACY_THEME_PREFS: Readonly<Record<string, ThemePick>> = {
  system: { theme: "default", mode: "system" },
  light: { theme: "default", mode: "light" },
  dark: { theme: "default", mode: "dark" },
  "pico-light": { theme: "picotera", mode: "light" },
  "tera-dark": { theme: "picotera", mode: "dark" },
  "solarized-light": { theme: "solarized", mode: "light" },
  "solarized-dark": { theme: "solarized", mode: "dark" },
  "vs-light": { theme: "vs", mode: "light" },
  "vs-dark": { theme: "vs", mode: "dark" },
  "github-light": { theme: "github", mode: "light" },
  "github-dark": { theme: "github", mode: "dark" },
  "catppuccin-latte": { theme: "catppuccin", mode: "light" },
  "catppuccin-mocha": { theme: "catppuccin", mode: "dark" },
  "gruvbox-light": { theme: "gruvbox", mode: "light" },
  "gruvbox-dark": { theme: "gruvbox", mode: "dark" },
  dracula: { theme: "dracula", mode: "dark" },
  nord: { theme: "nord", mode: "dark" },
  "tokyo-night": { theme: "tokyo-night", mode: "dark" },
  "one-dark": { theme: "one-dark", mode: "dark" },
  monokai: { theme: "monokai", mode: "dark" },
};

const MODES: readonly unknown[] = ["system", "light", "dark"];

/**
 * A pick from untrusted JSON, or undefined when it names no theme. AMOLED was
 * a variant before it was part of the pick, and reads as such.
 */
function pickOf(value: unknown): ThemePick | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { theme, mode, variant, amoled } = value as Record<string, unknown>;
  if (typeof theme !== "string") return undefined;
  const pick: ThemePick = {
    theme,
    mode: MODES.includes(mode) ? (mode as ThemeMode) : "system",
  };
  if (variant === AMOLED_VARIANT) pick.amoled = true;
  else if (typeof variant === "string") pick.variant = variant;
  if (amoled === true) pick.amoled = true;
  return pick;
}

function definesVariant(theme: TerminalTheme, id: string): boolean {
  return [theme.light, theme.dark].some(
    (palette) =>
      palette?.variants !== undefined && Object.hasOwn(palette.variants, id),
  );
}

/**
 * The pick as the store keeps it for one theme: a variant the theme defines, the mode and AMOLED as
 * asked for. A theme with one side cannot show every mode, but the reader did not choose one by
 * picking it: Auto comes back with the next theme that has both.
 */
function keepPick(pick: ThemePick, theme: TerminalTheme): ThemePick {
  const out: ThemePick = { theme: theme.id, mode: pick.mode };
  if (
    pick.variant !== undefined &&
    pick.variant !== DEFAULT_VARIANT &&
    definesVariant(theme, pick.variant)
  ) {
    out.variant = pick.variant;
  }
  if (pick.amoled === true) out.amoled = true;
  return out;
}

/**
 * What a pick shows on one theme: a mode it has a side for, a variant it
 * defines, and AMOLED only where there is a dark side to show in it.
 */
export function fitPick(pick: ThemePick, theme: TerminalTheme): ThemePick {
  const out = keepPick(pick, theme);
  if (!theme.light || !theme.dark) out.mode = theme.light ? "light" : "dark";
  if (!theme.dark) delete out.amoled;
  return out;
}

const SYSTEM = (theme: TerminalTheme): ThemePick => ({
  theme: theme.id,
  mode: "system",
});

/**
 * The pref made valid for the slots the store has. A UI pick naming no theme
 * falls back to the first in `fallback`'s list, by default the slot's own.
 * A mode stays as asked for, though the theme may have no side for it.
 */
export function normalizePref(
  pref: ThemePref,
  slots: ThemeSlots,
  fallback: ThemeSlots = slots,
): ThemePref {
  const out: ThemePref = {};
  const ui = pickOf(pref.ui);
  const terminal = pickOf(pref.terminal);
  const uiSlot = slots.themes !== undefined && slots.themes.length > 0;

  if (uiSlot) {
    const themes = slots.themes as readonly Theme[];
    const theme = ui && themes.find((t) => t.id === ui.theme);
    out.ui =
      ui && theme
        ? keepPick(ui, theme)
        : SYSTEM((fallback.themes ?? themes)[0] as Theme);
  }

  const terminalThemes = slots.terminalThemes;
  if (terminalThemes !== undefined && terminalThemes.length > 0) {
    const theme =
      terminal && terminalThemes.find((t) => t.id === terminal.theme);
    if (terminal && theme) out.terminal = keepPick(terminal, theme);
    // Without a UI to follow, the terminal always has a pick of its own.
    else if (!uiSlot) {
      out.terminal = SYSTEM((fallback.terminalThemes ?? terminalThemes)[0]);
    }
  }
  return out;
}

/**
 * The stored pref in the current shape, not yet fitted to any theme list:
 * the store keeps it as asked for, so a pick on a theme that arrives later
 * (a custom one) survives until it does.
 */
export function readStoredPref(raw: string | null): ThemePref {
  let parsed: unknown = raw;
  if (raw !== null) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      // a bare legacy slug is not JSON
    }
  }
  if (typeof parsed === "string") {
    const legacy = Object.hasOwn(LEGACY_THEME_PREFS, parsed)
      ? LEGACY_THEME_PREFS[parsed]
      : undefined;
    return legacy ? { ui: legacy } : {};
  }
  if (typeof parsed === "object" && parsed !== null) {
    const record = parsed as Record<string, unknown>;
    // The JSON shape @orz/ui stored a pick in before it had two slots.
    if ("theme" in record) {
      const ui = pickOf(record);
      return ui ? { ui } : {};
    }
    const out: ThemePref = {};
    const ui = pickOf(record.ui);
    const terminal = pickOf(record.terminal);
    if (ui) out.ui = ui;
    if (terminal) out.terminal = terminal;
    return out;
  }
  return {};
}

/** JSON in the current shape, else a legacy shape, else the fallback. */
export function parseStoredPref(
  raw: string | null,
  slots: ThemeSlots,
): ThemePref {
  return normalizePref(readStoredPref(raw), slots);
}
