import { amoled } from "../amoled.ts";
import { oklchOf } from "../color.ts";
import { layered } from "../layers.ts";
import { markerOf } from "../marker.ts";
import { rgbOf } from "../rgb.ts";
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
 * ink like #333, and the company's colour on the primary. The neutrals lean a
 * trace toward that colour's hue, so each dye carries its own page.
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

/**
 * Lightness and chroma of each neutral a side names, for `layered` to build its
 * layers from; the hue is the dye's.
 */
const NEUTRALS = {
  light: {
    card: [1, 0],
    groove: [0.955, 0.006],
    ink: [0.27, 0.01],
    quietInk: [0.47, 0.012],
    rule: [0.84, 0.008],
    field: [0.62, 0.012],
  },
  dark: {
    page: [0.18, 0.01],
    ink: [0.94, 0.008],
    quietInk: [0.74, 0.016],
    rule: [0.42, 0.016],
    field: [0.55, 0.018],
  },
} satisfies Record<ColorScheme, Record<string, [number, number]>>;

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

/** Each neutral of a side, in the dye's hue. */
function neutralsOf<S extends ColorScheme>(dye: Dye, scheme: S) {
  return Object.fromEntries(
    Object.entries(NEUTRALS[scheme]).map(([role, [l, c]]) => [
      role,
      ok(l, c, dye.hue),
    ]),
  ) as Record<keyof (typeof NEUTRALS)[S], string>;
}

/** The colours a side names whichever scheme it is. */
function namedOf(
  dye: Dye,
  scheme: ColorScheme,
  n: Record<"ink" | "quietInk" | "rule" | "field", string>,
  reversed: string,
) {
  const primary = dye[scheme];
  return {
    ...FIXED[scheme],
    foreground: n.ink,
    "card-foreground": n.ink,
    "popover-foreground": n.ink,
    primary,
    "primary-foreground": reversed,
    "muted-foreground": n.quietInk,
    border: n.rule,
    input: n.field,
    ring: primary,
    "selection-foreground": n.ink,
    "sidebar-primary": primary,
    "sidebar-primary-foreground": reversed,
    "sidebar-ring": primary,
  };
}

function lightOf(dye: Dye): Palette {
  const n = neutralsOf(dye, "light");
  const laid = layered(
    {
      ...namedOf(dye, "light", n, "#ffffff"),
      card: n.card,
      popover: n.card,
      muted: n.groove,
      "sidebar-border": n.rule,
    },
    "light",
  );
  const tokens: Tokens = {
    ...laid,
    marker: markerOf(laid),
    selection: selectionOf(laid),
    ...tagColorsOf(laid, "light"),
  };
  return { tokens, terminal: terminalOf("light", n.card, n.ink) };
}

// oklch() throughout, so amoled() can derive the AMOLED variant.
function darkOf(dye: Dye): Palette {
  const n = neutralsOf(dye, "dark");
  const laid = layered(
    { ...namedOf(dye, "dark", n, n.page), background: n.page },
    "dark",
  );
  const tokens: Tokens = {
    ...laid,
    selection: oklchOf(selectionOf(laid)),
    ...tagColorsOf(laid, "dark"),
  };
  return { tokens, terminal: terminalOf("dark", n.page, n.ink) };
}

function terminalOf(
  scheme: ColorScheme,
  ground: string,
  ink: string,
): TerminalTokens {
  return {
    "terminal-background": hex(ground),
    "terminal-foreground": hex(ink),
    "terminal-cursor": hex(ink),
    ...ANSI[scheme],
  };
}

const { kon, ...others } = DYES;
const variants = (paletteOf: (dye: Dye) => Palette): Record<string, Variant> =>
  Object.fromEntries(
    Object.entries(others).map(([id, dye]) => {
      const { tokens, terminal } = paletteOf(dye);
      return [id, { label: dye.label, tokens, terminal }];
    }),
  );
const lightPalette = lightOf(kon);
const darkPalette = darkOf(kon);

export const kabushiki: Theme = {
  id: "kabushiki",
  label: "Kabushiki",
  defaultVariantLabel: kon.label,
  light: {
    ...lightPalette,
    syntax: pierreLightSyntax("orz-kabushiki-light", lightPalette.tokens),
    variants: variants(lightOf),
  },
  dark: {
    ...darkPalette,
    variants: { ...variants(darkOf), amoled: amoled(darkPalette) },
  },
};
