import { labOf, type Rgb } from "./rgb.ts";
import type { Tokens } from "./types.ts";

/** The custom properties `groundOf` writes, in the order it writes them. */
export const GROUND_NAMES = ["ground-c", "ground-h"] as const;

export type GroundName = (typeof GROUND_NAMES)[number];

/** A chroma this small has no hue to speak of; its angle is rounding noise. */
const NO_HUE = 0.0005;

const UNSET: Record<GroundName, string> = {
  "ground-c": "initial",
  "ground-h": "initial",
};

const round = (v: number, places: number) => String(Number(v.toFixed(places)));

/** OKLCh chroma and hue of an opaque-looking colour: `#rgb[a]`, `#rrggbb[aa]` or `oklch(…)`. */
function chromaHue(value: string): [number, number] | null {
  const text = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text);
  if (hex) {
    const digits =
      hex[1].length <= 4 ? [...hex[1]].map((d) => d + d).join("") : hex[1];
    const rgb = [0, 2, 4].map((i) =>
      Number.parseInt(digits.slice(i, i + 2), 16),
    ) as Rgb;
    const [, a, b] = labOf(rgb);
    return [Math.hypot(a, b), (Math.atan2(b, a) * 180) / Math.PI];
  }
  const m =
    /^oklch\(\s*[\d.]+%?\s+([\d.]+)(%?)\s+(-?[\d.]+)(deg)?\s*(\/\s*[\d.]+%?\s*)?\)$/.exec(
      text,
    );
  if (!m) return null;
  // A percentage chroma is of 0.4, as CSS reads it.
  return [Number(m[1]) * (m[2] ? 0.004 : 1), Number(m[3])];
}

/**
 * The page's chroma and hue, as `--orz-ground-c` and `--orz-ground-h`. A key (an
 * outline button, a select, a chosen segment) and a well step their
 * lightness from the card but take these, as theme.css writes them: most
 * light palettes keep their card pure white and put their hue in the page,
 * so a key stepped from the card alone came out grey against a tinted
 * page. CSS cannot take one colour's lightness and another's hue, so they
 * are worked out here, beside the tokens. A page with no hue to give (an
 * AMOLED variant's black, whose card keeps the palette's hue) or one this
 * cannot read (a custom theme's `rgb()`) gives `initial`, which leaves a
 * key the card's own chroma and hue.
 */
export function groundOf(
  tokens: Pick<Tokens, "background">,
): Record<GroundName, string> {
  const found = chromaHue(tokens.background);
  if (found === null || found[0] < NO_HUE) return { ...UNSET };
  const [chroma, hue] = found;
  return {
    "ground-c": round(chroma, 4),
    "ground-h": round(((hue % 360) + 360) % 360, 2),
  };
}
