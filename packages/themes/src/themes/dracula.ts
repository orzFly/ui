import { amoled } from "../amoled.ts";
import { layered } from "../layers.ts";
import type { Palette, Theme } from "../types.ts";

const darkPalette: Palette = {
  tokens: layered(
    {
      "diff-addition": "#50fa7b",
      "diff-deletion": "#ff5555",
      background: "oklch(0.28 0.028 285)",
      foreground: "oklch(0.95 0.012 95)",
      primary: "oklch(0.74 0.16 300)",
      "primary-foreground": "oklch(0.28 0.028 285)",
      "muted-foreground": "oklch(0.76 0.035 280)",
      destructive: "oklch(0.72 0.2 22)",
      success: "oklch(0.871 0.22 148)",
      warning: "oklch(0.955 0.134 112.8)",
      border: "oklch(0.39 0.03 285)",
      input: "oklch(0.575 0.03 285)",
      ring: "oklch(0.74 0.16 300)",
      selection: "oklch(0.403 0.032 277.832)",
      "chart-1": "oklch(0.74 0.16 300)",
      "chart-2": "oklch(0.82 0.19 150)",
      "chart-3": "oklch(0.74 0.17 350)",
      "chart-4": "oklch(0.83 0.13 200)",
      "chart-5": "oklch(0.8 0.13 65)",
      "tag-red": "oklch(0.8 0.114 25)",
      "tag-orange": "oklch(0.8 0.13 55)",
      "tag-yellow": "oklch(0.785 0.13 88)",
      "tag-green": "oklch(0.77 0.13 148)",
      "tag-teal": "oklch(0.77 0.13 190)",
      "tag-blue": "oklch(0.785 0.11 255)",
      "tag-purple": "oklch(0.795 0.122 300)",
      "tag-pink": "oklch(0.8 0.13 350)",
      "tag-gray": "oklch(0.785 0.012 95)",
      "sidebar-primary": "oklch(0.74 0.16 300)",
      "sidebar-primary-foreground": "oklch(0.28 0.028 285)",
      "sidebar-ring": "oklch(0.74 0.16 300)",
    },
    "dark",
    [
      ["teal", 0.7],
      ["yellow", 0.72],
      ["gray", 0.82],
    ],
  ),
  syntax: "dracula",
  terminal: {
    // Dracula spec, https://raw.githubusercontent.com/dracula/spec/master/dracula-spec.md
    // The spec sets no cursor, so it is the foreground: https://raw.githubusercontent.com/dracula/spec/master/dracula-spec.md
    "terminal-background": "#272736",
    "terminal-foreground": "#f1efe6",
    "terminal-cursor": "#f1efe6",
    "terminal-selection": "#44475a",
    "ansi-black": "#21222c",
    "ansi-red": "#ff5555",
    "ansi-green": "#50fa7b",
    "ansi-yellow": "#f1fa8c",
    "ansi-blue": "#bd93f9",
    "ansi-magenta": "#ff79c6",
    "ansi-cyan": "#8be9fd",
    "ansi-white": "#f8f8f2",
    "ansi-bright-black": "#6272a4",
    "ansi-bright-red": "#ff6e6e",
    "ansi-bright-green": "#69ff94",
    "ansi-bright-yellow": "#ffffa5",
    "ansi-bright-blue": "#d6acff",
    "ansi-bright-magenta": "#ff92df",
    "ansi-bright-cyan": "#a4ffff",
    "ansi-bright-white": "#ffffff",
  },
};

export const dracula: Theme = {
  id: "dracula",
  label: "Dracula",
  dark: { ...darkPalette, variants: { amoled: amoled(darkPalette) } },
};
