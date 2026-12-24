import { oklchOf } from "./color.ts";
import type { TerminalTokens, TokenName, Tokens, Variant } from "./types.ts";

/** What AMOLED changes in a terminal: its background, to black. */
export const AMOLED_TERMINAL: Readonly<Partial<TerminalTokens>> = {
  "terminal-background": "#000000",
};

/** The grounds, which go to black. */
const PANELS: readonly TokenName[] = ["background", "sidebar"];

/**
 * Each token that keeps its contrast, and the ground it is read against. A
 * `muted` darker than the page, as `layered` makes it, has none to keep and
 * goes to black with it.
 */
const LIFTED: readonly [TokenName, TokenName][] = [
  ["card", "background"],
  ["popover", "background"],
  ["secondary", "background"],
  ["muted", "background"],
  ["accent", "background"],
  ["sidebar-accent", "sidebar"],
  ["border", "background"],
  ["input", "background"],
  ["marker", "background"],
  ["selection", "background"],
  ["sidebar-border", "sidebar"],
];

/** `oklch(L C H)` or `#rrggbb`, no alpha; anything else (alpha, var()) is null. */
function parse(value: string): [number, string, string] | null {
  const oklch = /^#[0-9a-f]{6}$/i.test(value) ? oklchOf(value) : value;
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(oklch);
  return m ? [Number(m[1]), m[2], m[3]] : null;
}

/** WCAG relative luminance through CSS Color 4's Oklab matrices, not clamped to sRGB. */
function luminance(lightness: number, chroma: number, hue: number): number {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return (
    0.2126 *
      (4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short) +
    0.7152 *
      (-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short) +
    0.0722 *
      (-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short)
  );
}

/** The lightness at which this chroma and hue reach `target` luminance. */
function lightnessFor(target: number, chroma: number, hue: number): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (luminance(mid, chroma, hue) < target) low = mid;
    else high = mid;
  }
  return high;
}

/**
 * The AMOLED variant for a dark palette. The page goes to pure black, and with
 * it whatever lies under it: the shell round it and the groove cut into it. A
 * sidebar lighter than the page drops by as much. What stands on the page
 * (cards, popovers), its highlights, fills and opaque borders keep their
 * luminance ratio to it instead, and the sidebar's own to the sidebar as well:
 * luminance goes roughly as L³, so the same lightness step that reads on the
 * dark page all but vanishes at black. The highlight of a sidebar gone to black
 * keeps the larger ratio it had there. Hue and chroma are kept throughout. It
 * reads `oklch()` and `#rrggbb`, and writes `oklch()`. A value it cannot parse
 * is left out, so the palette's own shows through; one carrying alpha already
 * composites over whatever is beneath it.
 */
export function amoled(palette: {
  tokens: Tokens;
  terminal: TerminalTokens;
}): Variant {
  const tokens: Partial<Tokens> = {};
  const background = parse(palette.tokens.background);
  if (background !== null) {
    const [bl] = background;
    // Each panel's luminance before and after.
    const panels = new Map<TokenName, [number, number]>();
    for (const name of PANELS) {
      const surface = parse(palette.tokens[name]);
      if (surface === null) continue;
      const [l, c, h] = surface;
      // Rounded so float error never prints 0.10000000000000003.
      const lightness = Math.round((l - bl) * 1e4) / 1e4;
      // Chroma means nothing at zero lightness; say black plainly.
      tokens[name] =
        lightness <= 0 ? "oklch(0 0 0)" : `oklch(${lightness} ${c} ${h})`;
      panels.set(name, [
        luminance(l, Number(c), Number(h)),
        lightness <= 0 ? 0 : luminance(lightness, Number(c), Number(h)),
      ]);
    }
    for (const [name, on] of LIFTED) {
      const surface = parse(palette.tokens[name]);
      if (surface === null) continue;
      const [l, c, h] = surface;
      const own = luminance(l, Number(c), Number(h)) + 0.05;
      // The same ratio against each panel as it is now; over black, whose
      // luminance is 0, that is 0.05·(ratio − 1). Rounded up below so the
      // contrast never lands under it.
      const target = Math.max(
        ...[...new Set<TokenName>(["background", on])].flatMap((panel) => {
          const luminances = panels.get(panel);
          if (luminances === undefined) return [];
          const [before, after] = luminances;
          return [(own / (before + 0.05)) * (after + 0.05) - 0.05];
        }),
      );
      tokens[name] =
        target <= 0
          ? "oklch(0 0 0)"
          : `oklch(${Math.ceil(lightnessFor(target, Number(c), Number(h)) * 1e3) / 1e3} ${c} ${h})`;
    }
  }
  return {
    label: "AMOLED",
    tokens,
    terminal: { ...AMOLED_TERMINAL },
  };
}
