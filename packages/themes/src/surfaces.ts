import type { Lab } from "./rgb.ts";
import { labOfLch, labOfValue, lchOf, mixOklab } from "./tag.ts";
import type { ColorScheme, Tokens } from "./types.ts";

/** The surfaces words and marks land on: the five layers, and what theme.css mixes from them. */
export const SURFACE_NAMES = [
  "shell",
  "paper",
  "groove",
  "block",
  "float",
  "field",
  "hover",
  "chosen",
  "lit",
] as const;
export type SurfaceName = (typeof SURFACE_NAMES)[number];

/** The tokens the surfaces are mixed from. */
export type SurfaceTokens = Pick<
  Tokens,
  | "sidebar"
  | "background"
  | "muted"
  | "card"
  | "popover"
  | "selection"
  | "foreground"
>;

/**
 * Every surface of a side, in the shares theme.css mixes them by
 * (`--orz-color-groove`, `-field`, `-card-hover`, `-chosen`, and `-highlight` over
 * a popover), which packages/ui/test/surfaces.test.ts holds the two to.
 */
export function surfacesOf(
  tokens: SurfaceTokens,
  scheme: ColorScheme,
): Record<SurfaceName, Lab> {
  const ink = labOfValue(tokens.foreground);
  const paper = labOfValue(tokens.background);
  const muted = labOfValue(tokens.muted);
  const block = labOfValue(tokens.card);
  const float = labOfValue(tokens.popover);
  const dark = scheme === "dark";
  return {
    shell: labOfValue(tokens.sidebar),
    paper,
    groove: dark ? muted : mixOklab(muted, ink, 0.035),
    block,
    float,
    field: dark ? mixOklab(muted, paper, 0.32) : mixOklab(block, muted, 0.7),
    hover: dark ? mixOklab(block, ink, 0.05) : mixOklab(block, muted, 0.7),
    chosen: dark
      ? mixOklab(block, labOfValue(tokens.selection), 0.82)
      : mixOklab(block, ink, 0.075),
    lit: mixOklab(float, ink, dark ? 0.06 : 0.08),
  };
}

/**
 * The floor of a groove that takes `colour`, a status's or a lane's own, as
 * packages/ui's shared `groove-tint` mixes it: on dark the colour is taken down
 * before it goes in, and the floor's own hue with it.
 */
export function tintedGroove(
  colour: Lab,
  muted: Lab,
  scheme: ColorScheme,
): Lab {
  if (scheme === "light") return mixOklab(muted, colour, 0.12);
  const [l, c, h] = lchOf(colour);
  const [ground, chroma, hue] = lchOf(muted);
  return mixOklab(
    labOfLch([ground, chroma * 0.55, hue]),
    labOfLch([l * 0.41, c, h]),
    0.15,
  );
}
