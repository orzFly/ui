import { reads, settled } from "./settle.ts";
import { type SurfaceTokens, surfacesOf } from "./surfaces.ts";
import {
  gamutChroma,
  labOfValue,
  lchOf,
  type TagColor,
  type TagTokenName,
} from "./tag.ts";
import type { ColorScheme, Tokens } from "./types.ts";

/** The series a chart takes, in order. */
export const FIVE_SERIES = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
] as const;
type FiveSeries = (typeof FIVE_SERIES)[number];

/** The series a diagram may draw past them. */
export const MORE_SERIES = ["chart-6", "chart-7", "chart-8"] as const;
export type MoreSeriesName = (typeof MORE_SERIES)[number];

/** One of them: a tag colour of the palette's, at a lightness of its own. */
type Step = readonly [tag: TagColor, lightness: number];
export type MoreSeries = readonly [Step, Step, Step];

/**
 * For a palette that names none, a custom theme's: of all picks, the one that parts the neighbours in
 * the most built-in palettes.
 */
const UNNAMED: Record<ColorScheme, MoreSeries> = {
  light: [
    ["teal", 0.28],
    ["orange", 0.39],
    ["pink", 0.28],
  ],
  dark: [
    ["teal", 0.86],
    ["orange", 0.78],
    ["pink", 0.92],
  ],
};

const TEXT = 4.5;
const MARK = 3;

const round = (v: number) => Math.round(v * 1e3) / 1e3;

/** The most chroma a colour this light keeps: one as pale as 0.92 and as strong as a tag is a neon. */
const paleChroma = (lightness: number) => 0.08 + (0.92 - lightness) * 0.6;

/**
 * The sixth to the eighth series, drawn from the palette's own tag colours, so each keeps its name from
 * a light side to a dark one, and no stronger than the strongest of the five, so they are of a kind. The
 * lightness is what tells them apart: each from the one before it, and from the first, which a ring's
 * last lies beside. packages/themes/test/series.test.ts holds the built-in themes' picks to that. A
 * diagram writes on them in the page's colour, so each is stepped until that reads on it, and it on
 * every ground.
 */
export function moreSeriesOf(
  tokens: SurfaceTokens & Pick<Tokens, FiveSeries | TagTokenName>,
  scheme: ColorScheme,
  steps: MoreSeries = UNNAMED[scheme],
): Record<MoreSeriesName, string> {
  const on = surfacesOf(tokens, scheme);
  const seen = reads(MARK, [on.paper, on.block, on.groove, on.float]);
  const written = reads(TEXT, [on.paper]);
  const strongest = Math.max(
    ...FIVE_SERIES.map((name) => lchOf(labOfValue(tokens[name]))[1]),
  );
  return Object.fromEntries(
    MORE_SERIES.map((name, i) => {
      const [tag, lightness] = steps[i];
      const [, own, hue] = lchOf(labOfValue(tokens[`tag-${tag}`]));
      const chroma = gamutChroma(
        lightness,
        hue,
        Math.min(own, strongest, paleChroma(lightness)),
      );
      return [
        name,
        settled(
          `oklch(${lightness} ${chroma} ${round(hue)})`,
          scheme,
          (lab) => seen(lab) && written(lab),
        ),
      ];
    }),
  ) as Record<MoreSeriesName, string>;
}
