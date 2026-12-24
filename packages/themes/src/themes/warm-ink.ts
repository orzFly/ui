import { amoled } from "../amoled.ts";
import { layered } from "../layers.ts";
import { pierreLightSyntax } from "../syntax.ts";
import type { Palette, Theme } from "../types.ts";

const lightPalette: Palette = {
  tokens: layered(
    {
      // Projection of @pierre/diffs 1.3.5 / @shikijs/themes 4.4.3: gitDecoration → terminal ANSI → Pierre's light/dark fallback.
      "diff-addition": "#18a46c",
      "diff-deletion": "#d52c36",
      // Warm paper: off-white cards a step above a cream page, brown-black
      // ink, neutrals pulled toward the paper's hue, and a deep ink green the
      // one strong colour.
      foreground: "#1f1c18",
      card: "#fffefb",
      "card-foreground": "#1f1c18",
      popover: "#fffefb",
      "popover-foreground": "#1f1c18",
      primary: "#214e42",
      "primary-foreground": "#faf9f5",
      muted: "#ece6dc",
      "muted-foreground": "#5e574d",
      destructive: "#b30f2a",
      success: "#0f6a35",
      warning: "#855000",
      border: "#dbd3c5",
      input: "#8f8574",
      ring: "#214e42",
      marker: "#d4d4ca",
      selection: "#cbdcd5",
      "selection-foreground": "#1f1c18",
      "chart-1": "#2f6fd0",
      "chart-2": "#1f8a4c",
      "chart-3": "#b46a00",
      "chart-4": "#b03a96",
      "chart-5": "#0d8585",
      "tag-red": "oklch(0.495 0.16 25)",
      "tag-orange": "oklch(0.485 0.126 55)",
      "tag-yellow": "oklch(0.475 0.103 88)",
      "tag-green": "oklch(0.455 0.14 148)",
      "tag-teal": "oklch(0.45 0.083 190)",
      "tag-blue": "oklch(0.47 0.16 255)",
      "tag-purple": "oklch(0.495 0.16 300)",
      "tag-pink": "oklch(0.5 0.16 350)",
      "tag-gray": "oklch(0.475 0.009 75.166)",
      "sidebar-primary": "#214e42",
      "sidebar-primary-foreground": "#faf9f5",
      "sidebar-border": "#dbd3c5",
      "sidebar-ring": "#214e42",
    },
    "light",
  ),
  terminal: {
    // VS Code Light+ terminal defaults, https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/common/terminalColorRegistry.ts
    // Cursor falls back to the foreground and selection to editor.selectionBackground's default, as in VS Code: https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/browser/xterm/xtermTerminal.ts
    "terminal-background": "#fffefb",
    "terminal-foreground": "#1f1c18",
    "terminal-cursor": "#1f1c18",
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
  tokens: layered(
    {
      "diff-addition": "#07c480",
      "diff-deletion": "#ff2e3f",
      // Warm charcoal: the light side's roles on a brown-black page, the ink
      // green lightened to read on it. oklch throughout, so amoled() can
      // derive the AMOLED variant.
      background: "oklch(0.19 0.008 70)",
      foreground: "oklch(0.93 0.012 85)",
      "card-foreground": "oklch(0.93 0.012 85)",
      "popover-foreground": "oklch(0.93 0.012 85)",
      primary: "oklch(0.76 0.09 165)",
      "primary-foreground": "oklch(0.19 0.008 70)",
      "muted-foreground": "oklch(0.74 0.015 80)",
      destructive: "oklch(0.7 0.17 22)",
      success: "oklch(0.74 0.15 150)",
      warning: "oklch(0.8 0.14 75)",
      border: "oklch(0.33 0.008 70)",
      input: "oklch(0.54 0.012 70)",
      ring: "oklch(0.76 0.09 165)",
      selection: "oklch(0.359 0.049 166.334)",
      "selection-foreground": "oklch(0.93 0.012 85)",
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
      "tag-gray": "oklch(0.72 0.012 85)",
      "sidebar-primary": "oklch(0.76 0.09 165)",
      "sidebar-primary-foreground": "oklch(0.19 0.008 70)",
      "sidebar-ring": "oklch(0.76 0.09 165)",
    },
    "dark",
  ),
  terminal: {
    // VS Code Dark+ terminal defaults, https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/common/terminalColorRegistry.ts
    // Cursor falls back to the foreground and selection to editor.selectionBackground's default, as in VS Code: https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/browser/xterm/xtermTerminal.ts
    "terminal-background": "#161310",
    "terminal-foreground": "#ebe7df",
    "terminal-cursor": "#ebe7df",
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

export const warmInk: Theme = {
  id: "warm-ink",
  label: "Warm Ink",
  light: {
    ...lightPalette,
    syntax: pierreLightSyntax("orz-warm-ink-light", lightPalette.tokens),
  },
  dark: { ...darkPalette, variants: { amoled: amoled(darkPalette) } },
};
