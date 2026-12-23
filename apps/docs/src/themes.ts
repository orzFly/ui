import { builtinThemes } from "@orz/themes";
import { createThemeStore } from "@orz/ui/theme";
import { THEME_STORAGE_KEY } from "./theme-key.ts";

/** The site's theme store: the reader's own in a browser, the default theme's on the server. */
export const createThemes = () =>
  createThemeStore({
    storageKey: THEME_STORAGE_KEY,
    themes: builtinThemes,
    terminalThemes: builtinThemes,
  });
