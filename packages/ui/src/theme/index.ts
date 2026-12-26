export type {
  AnyCustomTheme,
  ColorScheme,
  CustomSide,
  CustomTerminal,
  CustomTerminalTheme,
  CustomTheme,
  Palette,
  Skin,
  SyntaxInk,
  TerminalPalette,
  TerminalTheme,
  TerminalTokenName,
  TerminalTokens,
  TerminalVariant,
  TextMateTheme,
  Theme,
  TokenName,
  Tokens,
  Variant,
} from "@orz/themes";
export { DEFAULT_SYNTAX, settledSyntax } from "@orz/themes";
export {
  themePaintCookieStyle,
  themePaintGuardScript,
} from "./paint-guard.ts";
export {
  normalizePref,
  parseStoredPref,
  type ThemeMode,
  type ThemePick,
  type ThemePref,
} from "./pref.ts";
export {
  ThemeProvider,
  useTerminalTheme,
  useTheme,
  useThemeSlots,
} from "./provider.tsx";
export {
  createThemeStore,
  type PreviewPick,
  type ResolvedTerminalTheme,
  type ResolvedTheme,
  type ThemePreview,
  type ThemeStore,
  type ThemeStoreOptions,
} from "./store.ts";
export { type SyntaxSlots, syntaxInks, syntaxSlots } from "./syntax.ts";
