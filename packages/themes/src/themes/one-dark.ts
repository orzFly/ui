import { amoled } from "../amoled.ts";
import { layered } from "../layers.ts";
import type { Palette, Theme } from "../types.ts";

const darkPalette: Palette = {
  tokens: layered(
    {
      "diff-addition": "#8cc265",
      "diff-deletion": "#e05561",
      background: "oklch(0.28 0.012 265)",
      foreground: "oklch(0.86 0.012 265)",
      primary: "oklch(0.72 0.14 245)",
      "primary-foreground": "oklch(0.28 0.012 265)",
      "muted-foreground": "oklch(0.73 0.015 263)",
      destructive: "oklch(0.7 0.15 20)",
      success: "oklch(0.755 0.136 133.5)",
      warning: "oklch(0.704 0.112 62.1)",
      border: "oklch(0.4 0.013 263)",
      input: "oklch(0.575 0.013 263)",
      ring: "oklch(0.72 0.14 245)",
      selection: "oklch(0.412 0.013 261.751)",
      "chart-1": "oklch(0.72 0.14 245)",
      "chart-2": "oklch(0.81 0.13 140)",
      "chart-3": "oklch(0.7 0.15 20)",
      "chart-4": "oklch(0.74 0.11 195)",
      "chart-5": "oklch(0.8 0.11 75)",
      "tag-red": "oklch(0.8 0.114 25)",
      "tag-orange": "oklch(0.8 0.13 55)",
      "tag-yellow": "oklch(0.79 0.13 88)",
      "tag-green": "oklch(0.77 0.13 148)",
      "tag-teal": "oklch(0.775 0.13 190)",
      "tag-blue": "oklch(0.785 0.11 255)",
      "tag-purple": "oklch(0.795 0.122 300)",
      "tag-pink": "oklch(0.8 0.13 350)",
      "tag-gray": "oklch(0.785 0.012 265)",
      "sidebar-primary": "oklch(0.72 0.14 245)",
      "sidebar-primary-foreground": "oklch(0.28 0.012 265)",
      "sidebar-ring": "oklch(0.72 0.14 245)",
    },
    "dark",
    [
      ["teal", 0.9],
      ["purple", 0.84],
      ["yellow", 0.92],
    ],
  ),
  syntax: "one-dark-pro",
  terminal: {
    // One Dark Pro, https://raw.githubusercontent.com/Binaryify/OneDark-Pro/master/themes/OneDark-Pro.json
    // One Dark Pro sets no terminal cursor, so it is the foreground: https://raw.githubusercontent.com/Binaryify/OneDark-Pro/master/themes/OneDark-Pro.json
    "terminal-background": "#26292f",
    "terminal-foreground": "#cdd1d9",
    "terminal-cursor": "#cdd1d9",
    "terminal-selection": "#abb2bf30",
    "ansi-black": "#3f4451",
    "ansi-red": "#e05561",
    "ansi-green": "#8cc265",
    "ansi-yellow": "#d18f52",
    "ansi-blue": "#4aa5f0",
    "ansi-magenta": "#c162de",
    "ansi-cyan": "#42b3c2",
    "ansi-white": "#d7dae0",
    "ansi-bright-black": "#4f5666",
    "ansi-bright-red": "#ff616e",
    "ansi-bright-green": "#a5e075",
    "ansi-bright-yellow": "#f0a45d",
    "ansi-bright-blue": "#4dc4ff",
    "ansi-bright-magenta": "#de73ff",
    "ansi-bright-cyan": "#4cd1e0",
    "ansi-bright-white": "#e6e6e6",
  },
};

export const oneDark: Theme = {
  id: "one-dark",
  label: "One Dark",
  dark: { ...darkPalette, variants: { amoled: amoled(darkPalette) } },
};
