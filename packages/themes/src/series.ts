import type { Lab } from "./rgb.ts";
import { atLightness, reads, settled } from "./settle.ts";
import { type SurfaceTokens, surfacesOf } from "./surfaces.ts";
import {
  gamutChroma,
  labOfValue,
  lchOf,
  type TagColor,
  type TagTokenName,
} from "./tag.ts";
import type { ColorScheme, Tokens } from "./types.ts";
import { APART, seenAs, VISIONS } from "./vision.ts";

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

/** The five as a diagram draws them, which writes on them where a chart writes nothing. */
export const WRITTEN_SERIES = [
  "chart-1-written",
  "chart-2-written",
  "chart-3-written",
  "chart-4-written",
  "chart-5-written",
] as const;
export type WrittenSeriesName = (typeof WRITTEN_SERIES)[number];

/** What a diagram writes on a series in, as on any fill: `reversedOn`'s white and its near black. */
export const WRITTEN_IN: Readonly<Record<ColorScheme, string>> = {
  light: "#ffffff",
  dark: "#161616",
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
 * diagram writes on them, so each is stepped until the words read on it, and it on every ground.
 */
export function moreSeriesOf(
  tokens: SurfaceTokens & Pick<Tokens, FiveSeries | TagTokenName>,
  scheme: ColorScheme,
  steps: MoreSeries = UNNAMED[scheme],
): Record<MoreSeriesName, string> {
  const on = surfacesOf(tokens, scheme);
  const seen = reads(MARK, [on.paper, on.block, on.groove, on.float]);
  const written = reads(TEXT, [labOfValue(WRITTEN_IN[scheme])]);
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

/** How much further than it has to a series may step, to stand off the one beside it. */
const ROOM = 16;

interface Stepped {
  value: string;
  seen: readonly Lab[];
  /** How far it is stepped, squared: many small steps rather than a large one. */
  cost: number;
}

/** A colour as each reader sees it, in the order of `VISIONS`. */
const seenByAll = (value: string) =>
  VISIONS.map((vision) => seenAs(labOfValue(value), vision));

/** Whether the two stand apart to every reader, by a share of the least they should. */
const stand = (one: readonly Lab[], other: readonly Lab[], share = 1) =>
  VISIONS.every((vision, i) => {
    const [a, b] = [one[i], other[i]];
    const apart = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    return apart >= ((APART[vision] * share) / 100) ** 2;
  });

/** What `value` may be drawn as: from the first step the words read on it, away from them. */
function stepsOf(
  value: string,
  scheme: ColorScheme,
  holds: (lab: Lab) => boolean,
): Stepped[] {
  const [from] = lchOf(labOfValue(value));
  const away = scheme === "dark" ? 0.01 : -0.01;
  const steps: Stepped[] = [];
  for (let step = 0; steps.length <= ROOM; step++) {
    const lightness = round(from + away * step);
    if (lightness < 0 || lightness > 1) break;
    const drawn = step === 0 ? value : atLightness(value, lightness);
    if (steps.length > 0 || holds(labOfValue(drawn)))
      steps.push({ value: drawn, seen: seenByAll(drawn), cost: step ** 2 });
  }
  return steps;
}

/**
 * One step of each, every one apart from the next and the last from the first, that together step the
 * least; undefined where no such ring is.
 */
function leastRing(steps: readonly (readonly Stepped[])[]) {
  const last = steps.length - 1;
  // Which of the next each may stand before, asked once: the search below meets every pair often.
  const after = steps
    .slice(0, -1)
    .map((each, i) =>
      each.map((step) =>
        steps[i + 1].filter((next) => stand(step.seen, next.seen)),
      ),
    );
  let best: { cost: number; ring: Stepped[] } | undefined;
  for (const [first, seconds] of after[0]?.entries() ?? []) {
    const start = steps[0][first];
    // The cheapest way from each step on to a last that stands off the first, worked out from the end.
    let ways = new Map(
      steps[last]
        .filter((step) => stand(step.seen, start.seen))
        .map((step) => [step, { cost: step.cost, ring: [step] }]),
    );
    for (let i = last - 1; i > 0; i--) {
      const longer: typeof ways = new Map();
      steps[i].forEach((step, at) => {
        let least: { cost: number; ring: Stepped[] } | undefined;
        for (const next of after[i][at]) {
          const way = ways.get(next);
          if (way && (least === undefined || way.cost < least.cost))
            least = way;
        }
        if (least)
          longer.set(step, {
            cost: step.cost + least.cost,
            ring: [step, ...least.ring],
          });
      });
      ways = longer;
    }
    for (const second of seconds) {
      const way = ways.get(second);
      if (way && (best === undefined || start.cost + way.cost < best.cost))
        best = { cost: start.cost + way.cost, ring: [start, ...way.ring] };
    }
  }
  return best?.ring;
}

/**
 * The first five as a diagram draws them. A chart's hold 3:1 on their ground and carry no words; a
 * diagram writes a share on a slice and a name on a branch. So where one of a palette's leaves those
 * short, it is stepped away from them, and those beside it as far as they need to be told from it
 * still, round the ring a pie closes: of all ways to do so, the one that steps the least. Where there
 * is none, as a custom theme's may leave, each is stepped until its words read, and no further.
 */
export function writtenSeriesOf(
  tokens: Pick<Tokens, FiveSeries | MoreSeriesName>,
  scheme: ColorScheme,
): Record<WrittenSeriesName, string> {
  const own = FIVE_SERIES.map((name) => tokens[name]);
  const named = (values: readonly string[]) =>
    Object.fromEntries(
      WRITTEN_SERIES.map((name, i) => [name, values[i]]),
    ) as Record<WrittenSeriesName, string>;
  try {
    const holds = reads(TEXT, [labOfValue(WRITTEN_IN[scheme])]);
    if (own.every((value) => holds(labOfValue(value)))) return named(own);
    const more = MORE_SERIES.map((name) => seenByAll(tokens[name]));
    const steps = own.map((value) => stepsOf(value, scheme, holds));
    // The sixth follows the fifth, and any of the three may be the last of a ring, beside the first.
    const clear = steps.map((each, i) =>
      each.filter((step) =>
        more.every((other, j) =>
          stand(step.seen, other, i === 0 || (i === 4 && j === 0) ? 1 : 0.5),
        ),
      ),
    );
    const best = leastRing(clear);
    return named(
      best === undefined
        ? steps.map((each, i) => each[0]?.value ?? own[i])
        : best.map(({ value }) => value),
    );
  } catch {
    return named(own);
  }
}
