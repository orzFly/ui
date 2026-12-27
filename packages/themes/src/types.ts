import type { TagTokenName } from "./tag.ts";

export type ColorScheme = "light" | "dark";

/** The 50 UI custom properties, named as in CSS without the leading `--orz-`. */
export type TokenName =
  | "background"
  | "foreground"
  | "card"
  | "card-foreground"
  | "popover"
  | "popover-foreground"
  | "primary"
  | "primary-foreground"
  | "secondary"
  | "secondary-foreground"
  | "muted"
  | "muted-foreground"
  | "accent"
  | "accent-foreground"
  | "destructive"
  | "success"
  | "warning"
  | "border"
  | "input"
  | "ring"
  | "marker"
  | "selection"
  | "selection-foreground"
  | "chart-1"
  | "chart-2"
  | "chart-3"
  | "chart-4"
  | "chart-5"
  | "chart-6"
  | "chart-7"
  | "chart-8"
  | TagTokenName
  | "sidebar"
  | "sidebar-foreground"
  | "sidebar-primary"
  | "sidebar-primary-foreground"
  | "sidebar-accent"
  | "sidebar-accent-foreground"
  | "sidebar-border"
  | "sidebar-ring"
  | "diff-addition"
  | "diff-deletion";
export type Tokens = Record<TokenName, string>;

/** The 20 terminal custom properties: the terminal's own surface, cursor and selection, and the 16 ANSI colours. */
export type TerminalTokenName =
  | "terminal-background"
  | "terminal-foreground"
  | "terminal-cursor"
  | "terminal-selection"
  | "ansi-black"
  | "ansi-red"
  | "ansi-green"
  | "ansi-yellow"
  | "ansi-blue"
  | "ansi-magenta"
  | "ansi-cyan"
  | "ansi-white"
  | "ansi-bright-black"
  | "ansi-bright-red"
  | "ansi-bright-green"
  | "ansi-bright-yellow"
  | "ansi-bright-blue"
  | "ansi-bright-magenta"
  | "ansi-bright-cyan"
  | "ansi-bright-white";
export type TerminalTokens = Record<TerminalTokenName, string>;

/**
 * A TextMate theme as shiki reads it, cut down to what a palette's own theme
 * sets. Plain data, so a theme stays JSON and this package needs no shiki.
 */
export interface TextMateTheme {
  /** The highlighter registers it under this name, which no bundled theme has. */
  name: string;
  type: ColorScheme;
  colors: {
    "editor.foreground": string;
    "editor.background": string;
    /** What pierre tints an added line from; absent, a green of its own. */
    "gitDecoration.addedResourceForeground"?: string;
    /** What pierre tints a deleted line from; absent, a red of its own. */
    "gitDecoration.deletedResourceForeground"?: string;
    /** What pierre draws the icon of a changed file in; absent, a blue of its own. */
    "gitDecoration.modifiedResourceForeground"?: string;
  };
  tokenColors: {
    scope: string[];
    settings: { foreground: string; fontStyle?: string };
  }[];
}

/** A look of a theme's own: the stylesheet that draws it, and the name the Vite plugin knows it by. */
export interface Skin {
  /** The key it has in `orz({ skins })`, and the root's `data-skin`. */
  name: string;
  /**
   * Its stylesheet's address, which a theme store loads when it first shows the skin. Absent: the
   * page has it already.
   */
  href?: string;
}

/** The chromatic roles a palette's own syntax theme is drawn from. */
export interface SyntaxRoles {
  keyword: string;
  string: string;
  /** Numbers, booleans, `null` and named constants. */
  constant: string;
  function: string;
  type: string;
  property: string;
  parameter: string;
}

export interface TerminalVariant {
  label: string;
  terminal?: Partial<TerminalTokens>;
}
export interface Variant extends TerminalVariant {
  /** Overrides on top of the palette's UI tokens. */
  tokens?: Partial<Tokens>;
  /** Overrides the palette's syntax theme. */
  syntax?: string | TextMateTheme;
}

export interface TerminalPalette {
  /** "Latte", "Mocha", "Pico"; a picker shows it after the theme label. */
  label?: string;
  terminal: TerminalTokens;
  /** Keyed by variant id. "default" is reserved: it names the palette itself. */
  variants?: Record<string, TerminalVariant>;
}
export interface Palette extends TerminalPalette {
  tokens: Tokens;
  /**
   * A shiki theme from pierre's bundled collection, by name, or a theme drawn
   * for this palette; absent = `DEFAULT_SYNTAX`'s for the palette's scheme.
   */
  syntax?: string | TextMateTheme;
  /** Drawn in place of the default looks the app's build lists for it. Absent: the default look. */
  skin?: Skin;
  variants?: Record<string, Variant>;
}

interface ThemeHead {
  id: string;
  label: string;
  /** What a picker calls the `default` variant; "Default" when absent. */
  defaultVariantLabel?: string;
}

export type TerminalTheme = ThemeHead &
  (
    | { light: TerminalPalette; dark?: TerminalPalette }
    | { light?: TerminalPalette; dark: TerminalPalette }
  );
export type Theme = ThemeHead &
  ({ light: Palette; dark?: Palette } | { light?: Palette; dark: Palette });

export type CustomTerminal =
  | {
      base: { theme: string; scheme?: ColorScheme; variant?: string };
      tokens?: Partial<TerminalTokens>;
    }
  | { tokens: TerminalTokens };
export type CustomSide =
  | {
      base: { theme: string; variant?: string };
      tokens?: Partial<Tokens>;
      terminal?: CustomTerminal;
    }
  | { tokens: Tokens; terminal: CustomTerminal };
export type CustomTheme = {
  id: string;
  /** Absent in everything written before terminal custom themes existed; writers omit it. */
  kind?: "ui";
  label: string;
  light?: CustomSide;
  dark?: CustomSide;
};
/** A custom theme made of terminal colours alone; composes into a `TerminalTheme`. */
export type CustomTerminalTheme = {
  id: string;
  kind: "terminal";
  label: string;
  light?: CustomTerminal;
  dark?: CustomTerminal;
};
/** What a store's custom list holds. */
export type AnyCustomTheme = CustomTheme | CustomTerminalTheme;

export interface ResolvedPalette {
  tokens: Tokens;
  terminal: TerminalTokens;
  syntax?: string | TextMateTheme;
  /** The side's skin, whatever the variant. */
  skin?: Skin;
  /** The variant actually applied on this side: the requested id, or "default". */
  variant: string;
  /** True when this side is drawn in AMOLED. */
  amoled: boolean;
}
export interface ResolvedTerminal {
  terminal: TerminalTokens;
  variant: string;
  /** True when this side's terminal is drawn in AMOLED. */
  amoled: boolean;
}

export interface ResolveOptions {
  /**
   * Show the dark side in AMOLED: the palette's own `variants.amoled` for its default variant,
   * otherwise `amoled()` over the variant resolved. Ignored on the light side.
   */
  amoled?: boolean;
}
