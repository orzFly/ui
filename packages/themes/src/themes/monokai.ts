import { amoled } from "../amoled.ts";
import { layered } from "../layers.ts";
import type { Palette, Theme } from "../types.ts";

const darkPalette: Palette = {
  tokens: layered(
    {
      "diff-addition": "#86b42b",
      "diff-deletion": "#c4265e",
      background: "oklch(0.24 0.012 110)",
      foreground: "oklch(0.96 0.008 100)",
      primary: "oklch(0.78 0.13 195)",
      "primary-foreground": "oklch(0.24 0.012 110)",
      "muted-foreground": "oklch(0.74 0.02 100)",
      destructive: "oklch(0.7 0.24 5)",
      success: "oklch(0.712 0.167 126.9)",
      warning: "oklch(0.767 0.168 62.4)",
      border: "oklch(0.39 0.013 106)",
      input: "oklch(0.545 0.013 106)",
      ring: "oklch(0.78 0.13 195)",
      selection: "oklch(0.45 0.004 174.316)",
      "chart-1": "oklch(0.78 0.13 195)",
      "chart-2": "oklch(0.84 0.2 130)",
      "chart-3": "oklch(0.66 0.24 5)",
      "chart-4": "oklch(0.78 0.16 60)",
      "chart-5": "oklch(0.88 0.13 110)",
      "tag-red": "oklch(0.755 0.13 25)",
      "tag-orange": "oklch(0.75 0.13 55)",
      "tag-yellow": "oklch(0.74 0.13 88)",
      "tag-green": "oklch(0.725 0.13 148)",
      "tag-teal": "oklch(0.725 0.125 190)",
      "tag-blue": "oklch(0.74 0.13 255)",
      "tag-purple": "oklch(0.75 0.13 300)",
      "tag-pink": "oklch(0.755 0.13 350)",
      "tag-gray": "oklch(0.74 0.008 100)",
      "sidebar-primary": "oklch(0.78 0.13 195)",
      "sidebar-primary-foreground": "oklch(0.24 0.012 110)",
      "sidebar-ring": "oklch(0.78 0.13 195)",
    },
    "dark",
    [
      ["red", 0.8],
      ["blue", 0.7],
      ["gray", 0.92],
    ],
  ),
  syntax: "monokai",
  terminal: {
    // VS Code built-in Monokai, https://raw.githubusercontent.com/microsoft/vscode/main/extensions/theme-monokai/themes/monokai-color-theme.json
    // The cursor is the editor cursor, since no terminal cursor is set; selection is editor.selectionBackground, VS Code's fallback for it.
    "terminal-background": "#1f2019",
    "terminal-foreground": "#f3f2ec",
    "terminal-cursor": "#f8f8f0",
    "terminal-selection": "#878b9180",
    "ansi-black": "#333333",
    "ansi-red": "#c4265e",
    "ansi-green": "#86b42b",
    "ansi-yellow": "#b3b42b",
    "ansi-blue": "#6a7ec8",
    "ansi-magenta": "#8c6bc8",
    "ansi-cyan": "#56adbc",
    "ansi-white": "#e3e3dd",
    "ansi-bright-black": "#666666",
    "ansi-bright-red": "#f92672",
    "ansi-bright-green": "#a6e22e",
    "ansi-bright-yellow": "#e2e22e",
    "ansi-bright-blue": "#819aff",
    "ansi-bright-magenta": "#ae81ff",
    "ansi-bright-cyan": "#66d9ef",
    "ansi-bright-white": "#f8f8f2",
  },
};

export const monokai: Theme = {
  id: "monokai",
  label: "Monokai",
  dark: { ...darkPalette, variants: { amoled: amoled(darkPalette) } },
};
