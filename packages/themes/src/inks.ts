import type { Lab } from "./rgb.ts";
import {
  FIVE_SERIES,
  type MoreSeriesName,
  WRITTEN_SERIES,
  writtenSeriesOf,
} from "./series.ts";
import { reads, settled, thinned } from "./settle.ts";
import {
  type Change,
  LINK_LAYERS,
  linkGround,
  type SurfaceTokens,
  surfacesOf,
} from "./surfaces.ts";
import { labOfLch, labOfValue, mixOklab } from "./tag.ts";
import { TINT_INKS, tintInksOf } from "./tints.ts";
import type { ColorScheme, Tokens } from "./types.ts";

/** The custom properties `inksOf` writes, in the order it writes them. */
export const INK_NAMES = [
  "muted-foreground-raised",
  "primary-ink",
  "primary-ink-raised",
  "destructive-ink",
  "success-ink",
  "warning-ink",
  "diff-addition-ink",
  "diff-deletion-ink",
  "control-edge",
  "chart-selection",
  "ink-bound",
  ...WRITTEN_SERIES,
  ...TINT_INKS,
] as const;

export type InkName = (typeof INK_NAMES)[number];

/** WCAG AA for normal-size text. */
const TEXT = 4.5;

/** WCAG 1.4.11's 3:1 for a mark, as a chart's series are held to on a card. */
const MARK = 3;

/**
 * WCAG 1.4.11's 3:1 for the edge a control is found by, and a hair over: a browser may round a
 * channel the other way from `srgb`, which takes as much as this off a ratio, and here nothing else
 * is there to see the control by.
 */
const EDGE = 3.04;

/**
 * WCAG AA, and a hair over, for the words on the ground that comes up round a link: laid thin over a
 * layer that is mixed itself, it is drawn as much as a channel darker or lighter than worked out here.
 */
const ON_TONE = 4.56;

/** The share of a status colour in the tint its own words may sit on. */
const TINT = 0.13;

/** The share of one in the wash a log lays under a line that calls for something, and a little over. */
const WASH = 0.08;

/** The chroma a colour is taken down to at its bound: past it red and blue leave sRGB far behind. */
export const BOUND_CHROMA = { light: 0.16, dark: 0.14 } as const;

/** The lightness it is where a palette's grounds cannot be read, which holds in every built-in one. */
const WIDEST = { light: "0.44", dark: "0.94" } as const;

/**
 * How light on a dark side, or how dark on a light one, a colour of any hue has to be to read on a
 * block, under the pointer too and washed in a status's colour: an OKLCH lightness.
 */
function boundOf(grounds: readonly Lab[], scheme: ColorScheme): string {
  const chroma = BOUND_CHROMA[scheme];
  const hues = Array.from({ length: 24 }, (_, i) => i * 15);
  const holds = (l: number) => {
    const read = reads(TEXT, grounds);
    return hues.every((h) =>
      [chroma, chroma / 2, 0].every((c) => read(labOfLch([l, c, h]))),
    );
  };
  // In steps of 0.005, from the side's far end: the last that holds before one that does not.
  const at = (step: number) =>
    scheme === "dark" ? 1 - step * 0.005 : step * 0.005;
  let low = 0;
  let high = 200;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (holds(at(mid))) low = mid;
    else high = mid;
  }
  return String(Number(at(low).toFixed(3)));
}

/**
 * A diff's two colours as words, a count of lines, stepped until they read on what a patch's header
 * stands on. By themselves, as one that cannot be read here leaves the rest as they are.
 */
function changeInks(
  tokens: SurfaceTokens & Pick<Tokens, Change>,
  scheme: ColorScheme,
): Record<`${Change}-ink`, string> {
  try {
    const on = surfacesOf(tokens, scheme);
    const ink = (change: Change) =>
      settled(
        tokens[change],
        scheme,
        reads(TEXT, [
          on.paper,
          on.groove,
          on.block,
          on.float,
          // On dark a lit row's words are all in the ink.
          ...(scheme === "light" ? [on.lit] : []),
        ]),
      );
    return {
      "diff-addition-ink": ink("diff-addition"),
      "diff-deletion-ink": ink("diff-deletion"),
    };
  } catch {
    return {
      "diff-addition-ink": tokens["diff-addition"],
      "diff-deletion-ink": tokens["diff-deletion"],
    };
  }
}

/**
 * The edge of a box to tick, stepped from `input` until it stands off whatever holds the box, a row
 * under the pointer too, and off the box's own fill. By itself, as a custom theme's `input` laid thin
 * (`oklch(… / 15%)`) cannot be read here and leaves the rest as they are.
 */
function controlEdge(
  tokens: SurfaceTokens & Pick<Tokens, "input">,
  scheme: ColorScheme,
): string {
  try {
    const on = surfacesOf(tokens, scheme);
    return settled(
      tokens.input,
      scheme,
      reads(EDGE, [
        on.shell,
        on.paper,
        on.groove,
        on.block,
        on.field,
        on.hover,
        on.float,
      ]),
    );
  } catch {
    return tokens.input;
  }
}

/**
 * What lies under a stretch selected in a chart: `selection` laid into the card the chart stands on,
 * as thick as leaves each of its series 3:1. By itself, as the edge of a control is.
 */
function chartSelection(
  tokens: Pick<Tokens, "card" | "selection" | (typeof FIVE_SERIES)[number]>,
): string {
  try {
    const series = FIVE_SERIES.map((name) => labOfValue(tokens[name]));
    return thinned(tokens.selection, tokens.card, reads(MARK, series));
  } catch {
    return tokens.selection;
  }
}

/**
 * The words a side draws where a token's own colour falls short of 4.5:1. The
 * primary and a status's colour fill a button as the theme publishes them, and
 * written on a card or a popover, a link or an error, they are `primary-ink`,
 * `destructive-ink` and the like, the same colour stepped until it reads there. The quiet words of a popover, of a row under
 * the pointer and of a picked one are `muted-foreground-raised`, as those lie
 * higher than the page. A link under the pointer or held is `primary-ink-raised`, the same step for
 * the ground that comes up round its words. A diff's two colours have an ink each, for its counts and the bar beside
 * a changed line. `control-edge` is a line, not a word: the rim of a box to tick, a radio and a
 * switch, which until they are on have nothing else to be found by, and on dark the line round a
 * control that stays on, held to 3:1 where a field's `input` is held to nothing. Each is as the theme has it where that reads already.
 * `chart-selection` is no word either but a ground, that of a stretch selected in a chart: `selection`
 * laid into a card as thick as leaves the five series 3:1 on it.
 * `ink-bound` is no colour but a lightness, for a colour no theme names, a log's
 * or one a person picked: held to it, whatever its hue, it reads on a card. The five after it are no
 * words but what a diagram writes on: a chart's series, stepped until the words on them read
 * (`writtenSeriesOf`). The last three are what it writes in where it lays a series thin
 * (`tintInksOf`).
 *
 * They are worked out here, beside the tokens, as CSS cannot measure a ratio.
 * Where a token is written in a form this cannot read (a custom theme's
 * `rgb()`), each is the token itself.
 */
export function inksOf(
  tokens: SurfaceTokens &
    Pick<
      Tokens,
      | "muted-foreground"
      | "primary"
      | "destructive"
      | "success"
      | "warning"
      | "input"
      | Change
      | (typeof FIVE_SERIES)[number]
      | MoreSeriesName
    >,
  scheme: ColorScheme,
): Record<InkName, string> {
  const series = writtenSeriesOf(tokens, scheme);
  const drawn = { ...series, ...tintInksOf(tokens, scheme, series) };
  try {
    const on = surfacesOf(tokens, scheme);
    const written = (
      name: "primary" | "destructive" | "success" | "warning",
      ...more: Lab[]
    ) =>
      settled(
        tokens[name],
        scheme,
        reads(TEXT, [
          on.shell,
          on.paper,
          on.groove,
          on.block,
          on.float,
          ...more,
        ]),
      );
    const status = (name: "destructive" | "success" | "warning") =>
      written(name, mixOklab(on.block, labOfValue(tokens[name]), TINT));
    const inks = {
      destructive: status("destructive"),
      success: status("success"),
      warning: status("warning"),
    };
    const washed = [inks.destructive, inks.warning].map((ink) =>
      mixOklab(on.block, labOfValue(ink), WASH),
    );
    return {
      "muted-foreground-raised": settled(
        tokens["muted-foreground"],
        scheme,
        reads(TEXT, [on.float, on.hover, on.chosen, on.lit]),
      ),
      // A link and a query's keyword are read in a lit and a picked row too.
      "primary-ink": written("primary", on.hover, on.chosen, on.lit),
      "primary-ink-raised": settled(
        written("primary", on.hover, on.chosen, on.lit),
        scheme,
        reads(
          ON_TONE,
          LINK_LAYERS.flatMap((layer) => [
            linkGround(on, layer, tokens, "pointed"),
            linkGround(on, layer, tokens, "held"),
          ]),
        ),
      ),
      "destructive-ink": inks.destructive,
      "success-ink": inks.success,
      "warning-ink": inks.warning,
      ...changeInks(tokens, scheme),
      "control-edge": controlEdge(tokens, scheme),
      "chart-selection": chartSelection(tokens),
      "ink-bound": boundOf([on.block, on.hover, ...washed], scheme),
      ...drawn,
    };
  } catch {
    return {
      "muted-foreground-raised": tokens["muted-foreground"],
      "primary-ink": tokens.primary,
      "primary-ink-raised": tokens.primary,
      "destructive-ink": tokens.destructive,
      "success-ink": tokens.success,
      "warning-ink": tokens.warning,
      ...changeInks(tokens, scheme),
      "control-edge": controlEdge(tokens, scheme),
      "chart-selection": chartSelection(tokens),
      "ink-bound": WIDEST[scheme],
      ...drawn,
    };
  }
}
