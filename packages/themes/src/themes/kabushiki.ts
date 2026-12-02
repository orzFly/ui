import { amoled } from "../amoled.ts";
import { oklchOf } from "../color.ts";
import { markerOf } from "../marker.ts";
import { contrast, rgbOf } from "../rgb.ts";
import { selectionOf } from "../selection.ts";
import { pierreLightSyntax } from "../syntax.ts";
import { tagColorsOf } from "../tag.ts";
import type {
  ColorScheme,
  Palette,
  TerminalTokens,
  Theme,
  Tokens,
  Variant,
} from "../types.ts";

/*
 * A Japanese company's portal: a grey page with white cards, crisp rules,
 * ink like #333, a cream highlight on the current row, and the company's
 * colour on the primary and the sidebar. The neutrals lean a trace toward
 * that colour's hue, so each dye carries its own page.
 *
 * Each dye is a traditional colour, its value from the Japanese traditional
 * colour lists (和色大辞典, colordic.org): on light the primary is that value,
 * on dark the same hue, lifted so it reads on the dark page and the page's
 * colour reads on it.
 */

interface Dye {
  label: string;
  /** The hue the neutrals lean toward, the light primary's in OKLCH. */
  hue: number;
  light: string;
  dark: string;
}

const DYES: Record<string, Dye> = {
  // 紺, the navy of a company suit.
  kon: {
    label: "Kon",
    hue: 264,
    light: "#223a70",
    dark: "oklch(0.76 0.115 264)",
  },
  // 藍色.
  ai: {
    label: "Ai",
    hue: 237,
    light: "#165e83",
    dark: "oklch(0.76 0.105 237)",
  },
  // 臙脂.
  enji: {
    label: "Enji",
    hue: 21,
    light: "#b94047",
    dark: "oklch(0.74 0.12 21)",
  },
  // 常磐色.
  tokiwa: {
    label: "Tokiwa",
    hue: 154,
    light: "#007b43",
    dark: "oklch(0.76 0.13 154)",
  },
  // 柿色, #ed6d3d, darkened to read as text on the page (it holds 3.06:1 on
  // white).
  kaki: {
    label: "Kaki",
    hue: 40,
    light: "#b54a1f",
    dark: "oklch(0.76 0.12 45)",
  },
  // 江戸紫.
  edomurasaki: {
    label: "Edomurasaki",
    hue: 304,
    light: "#745399",
    dark: "oklch(0.76 0.11 304)",
  },
};

/** Lightness and chroma of each neutral; the hue is the dye's. */
const NEUTRALS: Record<
  ColorScheme,
  Record<
    | "page"
    | "card"
    | "popover"
    | "ink"
    | "quiet"
    | "quietInk"
    | "rule"
    | "field"
    | "sidebar",
    [number, number]
  >
> = {
  light: {
    page: [0.955, 0.006],
    card: [1, 0],
    popover: [1, 0],
    ink: [0.27, 0.01],
    quiet: [0.955, 0.006],
    quietInk: [0.47, 0.012],
    rule: [0.84, 0.008],
    field: [0.62, 0.012],
    sidebar: [0.962, 0.02],
  },
  dark: {
    page: [0.18, 0.01],
    card: [0.18, 0.01],
    popover: [0.21, 0.012],
    ink: [0.94, 0.008],
    quiet: [0.225, 0.012],
    quietInk: [0.74, 0.016],
    rule: [0.42, 0.016],
    field: [0.55, 0.018],
    sidebar: [0.225, 0.012],
  },
};

/** The current row's highlight: a portal's cream marker, on dark a dim amber. */
const HIGHLIGHT: Record<ColorScheme, string> = {
  light: "oklch(0.965 0.05 95)",
  dark: "oklch(0.31 0.035 85)",
};

/** Tessera's status colours, the diff's, and the charts', which carry no dye. */
const FIXED: Record<
  ColorScheme,
  Pick<
    Tokens,
    | "diff-addition"
    | "diff-deletion"
    | "destructive"
    | "success"
    | "warning"
    | "chart-1"
    | "chart-2"
    | "chart-3"
    | "chart-4"
    | "chart-5"
  >
> = {
  light: {
    "diff-addition": "#18a46c",
    "diff-deletion": "#d52c36",
    destructive: "#c00e2c",
    success: "#116e37",
    warning: "#8a5200",
    "chart-1": "#2f6fd0",
    "chart-2": "#1f8a4c",
    "chart-3": "#b46a00",
    "chart-4": "#b03a96",
    "chart-5": "#0d8585",
  },
  dark: {
    "diff-addition": "#07c480",
    "diff-deletion": "#ff2e3f",
    destructive: "oklch(0.7 0.17 22)",
    success: "oklch(0.74 0.15 150)",
    warning: "oklch(0.8 0.14 75)",
    "chart-1": "oklch(0.72 0.12 255)",
    "chart-2": "oklch(0.72 0.15 150)",
    "chart-3": "oklch(0.78 0.14 75)",
    "chart-4": "oklch(0.7 0.16 330)",
    "chart-5": "oklch(0.74 0.12 195)",
  },
};

// VS Code Light+ / Dark+ terminal defaults, https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/common/terminalColorRegistry.ts
// The selection is editor.selectionBackground's default, as in VS Code: https://raw.githubusercontent.com/microsoft/vscode/main/src/vs/workbench/contrib/terminal/browser/xterm/xtermTerminal.ts
const ANSI: Record<
  ColorScheme,
  Omit<
    TerminalTokens,
    "terminal-background" | "terminal-foreground" | "terminal-cursor"
  >
> = {
  light: {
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
  dark: {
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

const ok = (lightness: number, chroma: number, hue: number) =>
  `oklch(${lightness} ${chroma} ${chroma === 0 ? 0 : hue})`;
const hex = (value: string) =>
  `#${rgbOf(value)
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;

/**
 * The current place on the sidebar: the sidebar stepped in lightness (deeper
 * on light, lighter on dark) only until it stands 1.2:1 off it, the floor
 * test/contrast.test.ts holds, so status text keeps 4.5:1 on it.
 */
function sidebarAccent(scheme: ColorScheme, hue: number): string {
  const [lightness] = NEUTRALS[scheme].sidebar;
  const chroma = scheme === "light" ? 0.04 : 0.03;
  const step = scheme === "light" ? -0.002 : 0.002;
  const sidebar = rgbOf(ok(lightness, NEUTRALS[scheme].sidebar[1], hue));
  for (let i = 1; i <= 200; i++) {
    const fill = ok(
      Math.round((lightness + i * step) * 1e3) / 1e3,
      chroma,
      hue,
    );
    if (contrast(rgbOf(fill), sidebar) >= 1.2) return fill;
  }
  throw new Error(`kabushiki: no ${scheme} sidebar accent at hue ${hue}`);
}

function paletteOf(dye: Dye, scheme: ColorScheme): Palette {
  const n = Object.fromEntries(
    Object.entries(NEUTRALS[scheme]).map(([role, [l, c]]) => [
      role,
      ok(l, c, dye.hue),
    ]),
  ) as Record<keyof (typeof NEUTRALS)["light"], string>;
  const primary = dye[scheme];
  const tokens = {
    ...FIXED[scheme],
    background: n.page,
    foreground: n.ink,
    card: n.card,
    "card-foreground": n.ink,
    popover: n.popover,
    "popover-foreground": n.ink,
    primary,
    "primary-foreground": scheme === "light" ? "#ffffff" : n.page,
    secondary: n.quiet,
    "secondary-foreground": n.ink,
    muted: n.quiet,
    "muted-foreground": n.quietInk,
    accent: HIGHLIGHT[scheme],
    "accent-foreground": n.ink,
    border: n.rule,
    input: n.field,
    ring: primary,
    "selection-foreground": n.ink,
    sidebar: n.sidebar,
    "sidebar-foreground": n.ink,
    "sidebar-primary": primary,
    "sidebar-primary-foreground": scheme === "light" ? "#ffffff" : n.page,
    "sidebar-accent": sidebarAccent(scheme, dye.hue),
    "sidebar-accent-foreground": n.ink,
    "sidebar-border": n.rule,
    "sidebar-ring": primary,
  } as Tokens;
  // oklch() throughout the dark side, so amoled() can derive the AMOLED variant.
  const dark = (value: string) => (scheme === "dark" ? oklchOf(value) : value);
  tokens.marker = dark(markerOf(tokens));
  tokens.selection = dark(selectionOf(tokens));
  Object.assign(tokens, tagColorsOf(tokens, scheme));
  const ground = scheme === "light" ? n.card : n.page;
  return {
    tokens,
    terminal: {
      "terminal-background": hex(ground),
      "terminal-foreground": hex(n.ink),
      "terminal-cursor": hex(n.ink),
      ...ANSI[scheme],
    },
  };
}

const { kon, ...others } = DYES;
const variants = (scheme: ColorScheme): Record<string, Variant> =>
  Object.fromEntries(
    Object.entries(others).map(([id, dye]) => {
      const { tokens, terminal } = paletteOf(dye, scheme);
      return [id, { label: dye.label, tokens, terminal }];
    }),
  );
const lightPalette = paletteOf(kon, "light");
const darkPalette = paletteOf(kon, "dark");

export const kabushiki: Theme = {
  id: "kabushiki",
  label: "Kabushiki",
  defaultVariantLabel: kon.label,
  light: {
    ...lightPalette,
    syntax: pierreLightSyntax("orz-kabushiki-light", lightPalette.tokens),
    variants: variants("light"),
  },
  dark: {
    ...darkPalette,
    variants: { ...variants("dark"), amoled: amoled(darkPalette) },
  },
};
