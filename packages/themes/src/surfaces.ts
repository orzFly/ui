import { type Lab, labOf, type Rgb, srgb } from "./rgb.ts";
import {
  LANE_TINT,
  labOfLch,
  labOfValue,
  lchOf,
  mixLab,
  mixOklab,
} from "./tag.ts";
import type { ColorScheme, Tokens } from "./types.ts";

/**
 * The surfaces words and marks land on: the five layers, a block that is pressed
 * (`raised`), and what theme.css mixes from them.
 */
export const SURFACE_NAMES = [
  "shell",
  "paper",
  "groove",
  "block",
  "raised",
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

/** `colour` laid on `ground` this thin, as a browser blends the two: in sRGB, to a whole channel. */
export function laidOn(ground: Lab, colour: Lab, share: number): Lab {
  const over = srgb(colour);
  return labOf(
    srgb(ground).map((v, i) => Math.round(v + (over[i] - v) * share)) as Rgb,
  );
}

/**
 * Every surface of a side, in the shares theme.css mixes them by
 * (`--orz-color-groove`, `-raised`, `-field`, `-card-hover`, `-chosen`, and
 * `-highlight` over a popover), which packages/ui/test/surfaces.test.ts holds the two to.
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
    raised: dark ? mixOklab(block, ink, 0.025) : block,
    float,
    field: dark ? mixOklab(muted, paper, 0.32) : mixOklab(block, muted, 0.7),
    hover: dark ? mixOklab(block, ink, 0.05) : mixOklab(block, muted, 0.7),
    chosen: dark
      ? mixOklab(block, labOfValue(tokens.selection), 0.82)
      : mixOklab(block, ink, 0.075),
    // Laid thin, which a browser blends in sRGB rather than in OKLab.
    lit: laidOn(float, ink, dark ? 0.06 : 0.08),
  };
}

/**
 * What a layer carries under a link in the text: the ink laid thin on it, as the pointer comes and as
 * the link is held (theme.css's `--orz-color-tone-2` and `-tone-3`, which packages/ui/test/surfaces.test.ts
 * holds the two to).
 */
export const LINK_TONES = { pointed: 0.08, held: 0.13 } as const;

/** The layers a link in the text stands on. */
export const LINK_LAYERS = [
  "shell",
  "paper",
  "groove",
  "block",
  "float",
] as const satisfies readonly SurfaceName[];

/** The ground of a link on `layer` that is pointed at, or held. */
export function linkGround(
  surfaces: Record<SurfaceName, Lab>,
  layer: (typeof LINK_LAYERS)[number],
  tokens: Pick<Tokens, "foreground">,
  tone: keyof typeof LINK_TONES,
): Lab {
  return laidOn(
    surfaces[layer],
    labOfValue(tokens.foreground),
    LINK_TONES[tone],
  );
}

/** The two colours of a diff. */
export const CHANGES = ["diff-addition", "diff-deletion"] as const;
export type Change = (typeof CHANGES)[number];

/**
 * How a diff tints what changed, as theme.css has it: the lightness its colour is brought to for a
 * line (`--orz-diff-line-l`) and for the words changed inside one (`--orz-diff-word-l`), and the
 * share of the second in a word's ground (`--orz-share-diff-word`). Both go away from the words
 * written on them, so a word stands apart from its line and still reads.
 */
export const CHANGE_TINT = {
  light: { line: 0.72, word: 0.72, share: 0.24 },
  dark: { line: 0.4, word: 0.15, share: 0.5 },
} as const satisfies Record<ColorScheme, object>;

/** The shares pierre mixes a changed line's tint by, and the fainter one beside its number. */
export const LINE_SHARE = {
  light: { line: 0.12, number: 0.09 },
  dark: { line: 0.2, number: 0.15 },
} as const satisfies Record<ColorScheme, object>;

/** The grounds of one change in a diff. */
export interface ChangeGrounds {
  line: Lab;
  number: Lab;
  word: Lab;
}

/** What a diff draws its lines, their numbers and the changed words on, over `ground`: a block. */
export function changeGroundsOf(
  tokens: Pick<Tokens, "card" | Change>,
  scheme: ColorScheme,
  ground: Lab = labOfValue(tokens.card),
): Record<Change, ChangeGrounds> {
  const tint = CHANGE_TINT[scheme];
  const share = LINE_SHARE[scheme];
  const groundsOf = (change: Change): ChangeGrounds => {
    const [, chroma, hue] = lchOf(labOfValue(tokens[change]));
    const at = (lightness: number) => labOfLch([lightness, chroma, hue]);
    return {
      line: mixLab(ground, at(tint.line), share.line),
      number: mixLab(ground, at(tint.line), share.number),
      word: mixOklab(ground, at(tint.word), tint.share),
    };
  };
  return {
    "diff-addition": groundsOf("diff-addition"),
    "diff-deletion": groundsOf("diff-deletion"),
  };
}

/**
 * The floor of a groove that takes `colour`, a status's or a lane's own, as
 * packages/ui's shared `groove-tint` mixes it: on dark the colour is taken down
 * before it goes in, and the floor's own hue with it. `share` is how much of the
 * colour it takes, where a part wants another than a lane's.
 */
export function tintedGroove(
  colour: Lab,
  muted: Lab,
  scheme: ColorScheme,
  share: number = LANE_TINT[scheme],
): Lab {
  if (scheme === "light") return mixOklab(muted, colour, share);
  const [l, c, h] = lchOf(colour);
  const [ground, chroma, hue] = lchOf(muted);
  return mixOklab(
    labOfLch([ground, chroma * 0.55, hue]),
    labOfLch([l * 0.41, c, h]),
    share,
  );
}

/**
 * How dark `control-edge` is drawn in a lane that takes a colour, as a share of its lightness:
 * `inksOf` holds it to the plain groove, and on light an app may hand a lane black, the colour that
 * takes its floor down furthest. On dark no colour brings the floor near the edge. `@orz/ui`'s board
 * draws this share.
 */
export const LANE_EDGE = { light: 0.87, dark: 1 } as const satisfies Record<
  ColorScheme,
  number
>;

/**
 * How far toward the ink the line round the open row's hole is taken from `control-edge` (`@orz/ui`'s
 * checkbox.css): the row stands higher than any surface the edge itself is held to, and picked it is
 * lighter still on dark.
 */
export const HOLE_EDGE = 0.3;

/** The corners of sRGB: black takes a lane's floor furthest down, white or a pale one furthest up. */
const CORNERS: readonly Lab[] = [0, 255].flatMap((r) =>
  [0, 255].flatMap((g) => [0, 255].map((b) => labOf([r, g, b]))),
);

/** A coloured lane's floor in each colour that takes it furthest, as an app may give it any. */
export const furthestLanes = (
  muted: Lab,
  scheme: ColorScheme,
  share?: number,
): Lab[] => CORNERS.map((colour) => tintedGroove(colour, muted, scheme, share));
