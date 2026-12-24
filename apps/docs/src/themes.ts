import { builtinThemes } from "@orz/themes";
import { createThemeStore } from "@orz/ui/theme";
import { THEME_STORAGE_KEY } from "./theme-key.ts";

/** What the site's theme store is made with, and the paint guard in every page's `<head>`. */
export const THEMES = {
  storageKey: THEME_STORAGE_KEY,
  themes: builtinThemes,
  terminalThemes: builtinThemes,
};

/** The site's theme store: the reader's own in a browser, the default theme's on the server. */
export const createThemes = () => createThemeStore(THEMES);
