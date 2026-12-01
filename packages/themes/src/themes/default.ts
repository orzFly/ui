import { amoled } from "../amoled.ts";
import { markerOf } from "../marker.ts";
import { pierreLightSyntax } from "../syntax.ts";
import type { Palette, Theme, Variant } from "../types.ts";

const lightPalette: Palette = {
  tokens: {
    // Projection of @pierre/diffs 1.3.5 / @shikijs/themes 4.4.3: gitDecoration → terminal ANSI → Pierre's light/dark fallback.
    "diff-addition": "#18a46c",
    "diff-deletion": "#d52c36",
    // Neutral: white cards a step above a grey page, near-black ink, a
    // graphite primary light enough for a raised control's highlight and
    // shade to show on it, and colour left to status and tags.
    background: "#f4f4f2",
    foreground: "#161615",
    card: "#ffffff",
    "card-foreground": "#161615",
    popover: "#ffffff",
    "popover-foreground": "#161615",
    primary: "#3c3c39",
    "primary-foreground": "#ffffff",
    secondary: "#efefec",
    "secondary-foreground": "#161615",
    muted: "#efefec",
    "muted-foreground": "#5b5b57",
    accent: "#eaeae6",
    "accent-foreground": "#161615",
    destructive: "#c00e2c",
    success: "#116e37",
    warning: "#8a5200",
    border: "#dcdcd6",
    input: "#8a8a83",
    ring: "#3c3c39",
    marker: "#d5d5d3",
    selection: "#d8e0ef",
    "selection-foreground": "#161615",
    "chart-1": "#2f6fd0",
    "chart-2": "#1f8a4c",
    "chart-3": "#b46a00",
    "chart-4": "#b03a96",
    "chart-5": "#0d8585",
    "tag-red": "oklch(0.505 0.16 25)",
    "tag-orange": "oklch(0.495 0.126 55)",
    "tag-yellow": "oklch(0.485 0.103 88)",
    "tag-green": "oklch(0.465 0.14 148)",
    "tag-teal": "oklch(0.455 0.083 190)",
    "tag-blue": "oklch(0.475 0.16 255)",
    "tag-purple": "oklch(0.5 0.16 300)",
    "tag-pink": "oklch(0.505 0.16 350)",
    "tag-gray": "oklch(0.485 0.002 106.576)",
    sidebar: "#fafaf8",
    "sidebar-foreground": "#161615",
    "sidebar-primary": "#3c3c39",
    "sidebar-primary-foreground": "#ffffff",
    "sidebar-accent": "#e3e3de",
    "sidebar-accent-foreground": "#161615",
    "sidebar-border": "#dcdcd6",
    "sidebar-ring": "#3c3c39",
  },
  terminal: {
    // VS Code Light+ terminal defaults, https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/common/terminalColorRegistry.ts
    // Cursor falls back to the foreground and selection to editor.selectionBackground's default, as in VS Code: https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/browser/xterm/xtermTerminal.ts
    "terminal-background": "#ffffff",
    "terminal-foreground": "#161615",
    "terminal-cursor": "#161615",
    "terminal-selection": "#add6ff",
    "ansi-black": "#000000",
    "ansi-red": "#cd3131",
    "ansi-green": "#107c10",
    "ansi-yellow": "#949800",
    "ansi-blue": "#0451a5",
    "ansi-magenta": "#bc05bc",
    "ansi-cyan": "#0598bc",
    "ansi-white": "#555555",
    "ansi-bright-black": "#666666",
    "ansi-bright-red": "#f14c4c",
    "ansi-bright-green": "#14ce14",
    "ansi-bright-yellow": "#b5ba00",
    "ansi-bright-blue": "#3b8eea",
    "ansi-bright-magenta": "#d670d6",
    "ansi-bright-cyan": "#29b8db",
    "ansi-bright-white": "#a5a5a5",
  },
};

const darkPalette: Palette = {
  tokens: {
    "diff-addition": "#07c480",
    "diff-deletion": "#ff2e3f",
    // The light side's roles on a near-black page, cards a step lighter and
    // primary a light graphite, a step under the ink as the light side's is
    // a step over it. oklch throughout, so amoled() can derive the
    // AMOLED variant.
    background: "oklch(0.17 0.004 286)",
    foreground: "oklch(0.94 0.003 286)",
    card: "oklch(0.215 0.004 286)",
    "card-foreground": "oklch(0.94 0.003 286)",
    popover: "oklch(0.23 0.004 286)",
    "popover-foreground": "oklch(0.94 0.003 286)",
    primary: "oklch(0.82 0.004 286)",
    "primary-foreground": "oklch(0.19 0.004 286)",
    secondary: "oklch(0.25 0.004 286)",
    "secondary-foreground": "oklch(0.94 0.003 286)",
    muted: "oklch(0.25 0.004 286)",
    "muted-foreground": "oklch(0.72 0.01 286)",
    accent: "oklch(0.285 0.004 286)",
    "accent-foreground": "oklch(0.94 0.003 286)",
    destructive: "oklch(0.7 0.17 22)",
    success: "oklch(0.74 0.15 150)",
    warning: "oklch(0.8 0.14 75)",
    border: "oklch(0.31 0.004 286)",
    input: "oklch(0.53 0.004 286)",
    ring: "oklch(0.82 0.004 286)",
    marker: "oklch(0.349 0.003 286.221)",
    selection: "oklch(0.358 0.044 266.75)",
    "selection-foreground": "oklch(0.94 0.003 286)",
    "chart-1": "oklch(0.72 0.12 255)",
    "chart-2": "oklch(0.72 0.15 150)",
    "chart-3": "oklch(0.78 0.14 75)",
    "chart-4": "oklch(0.7 0.16 330)",
    "chart-5": "oklch(0.74 0.12 195)",
    "tag-red": "oklch(0.72 0.13 25)",
    "tag-orange": "oklch(0.72 0.13 55)",
    "tag-yellow": "oklch(0.72 0.13 88)",
    "tag-green": "oklch(0.72 0.13 148)",
    "tag-teal": "oklch(0.72 0.124 190)",
    "tag-blue": "oklch(0.72 0.13 255)",
    "tag-purple": "oklch(0.72 0.13 300)",
    "tag-pink": "oklch(0.72 0.13 350)",
    "tag-gray": "oklch(0.72 0.003 286)",
    sidebar: "oklch(0.19 0.004 286)",
    "sidebar-foreground": "oklch(0.94 0.003 286)",
    "sidebar-primary": "oklch(0.82 0.004 286)",
    "sidebar-primary-foreground": "oklch(0.19 0.004 286)",
    "sidebar-accent": "oklch(0.28 0.004 286)",
    "sidebar-accent-foreground": "oklch(0.94 0.003 286)",
    "sidebar-border": "oklch(0.31 0.004 286)",
    "sidebar-ring": "oklch(0.82 0.004 286)",
  },
  terminal: {
    // VS Code Dark+ terminal defaults, https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/common/terminalColorRegistry.ts
    // Cursor falls back to the foreground and selection to editor.selectionBackground's default, as in VS Code: https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/browser/xterm/xtermTerminal.ts
    "terminal-background": "#0f0f11",
    "terminal-foreground": "#ebebed",
    "terminal-cursor": "#ebebed",
    "terminal-selection": "#264f78",
    "ansi-black": "#000000",
    "ansi-red": "#cd3131",
    "ansi-green": "#0dbc79",
    "ansi-yellow": "#e5e510",
    "ansi-blue": "#2472c8",
    "ansi-magenta": "#bc3fbc",
    "ansi-cyan": "#11a8cd",
    "ansi-white": "#e5e5e5",
    "ansi-bright-black": "#666666",
    "ansi-bright-red": "#f14c4c",
    "ansi-bright-green": "#23d18b",
    "ansi-bright-yellow": "#f5f543",
    "ansi-bright-blue": "#3b8eea",
    "ansi-bright-magenta": "#d670d6",
    "ansi-bright-cyan": "#29b8db",
    "ansi-bright-white": "#e5e5e5",
  },
};

// Accents, as a desktop offers them: the primary given a hue, on light dark
// enough for white words on it, on dark light enough for the ink's, as the
// primary button and whatever is on are drawn in it, reversed.
const ACCENTS: Record<string, { label: string; light: string; dark: string }> =
  {
    blue: {
      label: "Blue",
      light: "oklch(0.46 0.15 262)",
      dark: "oklch(0.76 0.11 262)",
    },
    indigo: {
      label: "Indigo",
      light: "oklch(0.45 0.17 280)",
      dark: "oklch(0.75 0.12 280)",
    },
    violet: {
      label: "Violet",
      light: "oklch(0.47 0.17 305)",
      dark: "oklch(0.76 0.12 305)",
    },
    teal: {
      label: "Teal",
      light: "oklch(0.5 0.1 195)",
      dark: "oklch(0.78 0.09 195)",
    },
    green: {
      label: "Green",
      light: "oklch(0.5 0.13 150)",
      dark: "oklch(0.78 0.12 150)",
    },
    amber: {
      label: "Amber",
      light: "oklch(0.55 0.13 70)",
      dark: "oklch(0.8 0.12 75)",
    },
    vermilion: {
      label: "Vermilion",
      light: "oklch(0.55 0.18 35)",
      dark: "oklch(0.75 0.13 35)",
    },
    crimson: {
      label: "Crimson",
      light: "oklch(0.5 0.18 15)",
      dark: "oklch(0.72 0.13 15)",
    },
  };

// The marker square follows the accent, worked out as for a palette that
// names none, so a marker badge's count holds 4.5:1 on it.
function accents(
  palette: Palette,
  scheme: "light" | "dark",
): Record<string, Variant> {
  return Object.fromEntries(
    Object.entries(ACCENTS).map(([id, accent]) => {
      const primary = accent[scheme];
      return [
        id,
        {
          label: accent.label,
          tokens: {
            primary,
            ring: primary,
            "sidebar-primary": primary,
            "sidebar-ring": primary,
            marker: markerOf({ ...palette.tokens, primary }),
          },
        },
      ];
    }),
  );
}

export const defaultTheme: Theme = {
  id: "default",
  label: "Tessera",
  defaultVariantLabel: "Graphite",
  light: {
    ...lightPalette,
    syntax: pierreLightSyntax("orz-default-light", lightPalette.tokens),
    variants: accents(lightPalette, "light"),
  },
  dark: {
    ...darkPalette,
    variants: {
      ...accents(darkPalette, "dark"),
      amoled: amoled(darkPalette),
    },
  },
};
