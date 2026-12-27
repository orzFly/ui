// How far apart a chart's series look, one beside the next, to a reader who sees every colour and to
// one who does not tell red from green. contrast.ts holds each series to what it is drawn on; this
// holds them to each other, and packages/themes/test/series.test.ts every built-in palette to it.
import { labOfValue } from "../packages/themes/src/tag.ts";
import type { Tokens } from "../packages/themes/src/types.ts";
import { apart, VISIONS, type Vision } from "../packages/themes/src/vision.ts";

export {
  APART,
  apart,
  seenAs,
  VISIONS,
  type Vision,
} from "../packages/themes/src/vision.ts";

type Series = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * Each series and the one after it, and the last with the first as well, as round a ring: the fifth in a
 * chart, and in a diagram, whose author may name more, the sixth, the seventh or the eighth.
 */
export const BESIDE: readonly (readonly [Series, Series])[] = [
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 1],
  [5, 6],
  [6, 1],
  [6, 7],
  [7, 1],
  [7, 8],
  [8, 1],
];

/** The sixth to the eighth with every series before them, as a legend names them all at once. */
export const IN_LEGEND: readonly (readonly [Series, Series])[] = (
  [6, 7, 8] as const
).flatMap((one) =>
  ([1, 2, 3, 4, 5, 6, 7] as const)
    .filter((other) => other < one)
    .map((other) => [one, other] as const),
);

/** How far apart each pair of series looks, to every reader. */
export function seriesRows(
  tokens: Pick<Tokens, `chart-${Series}`>,
  pairs = BESIDE,
): { pair: string; vision: Vision; apart: number }[] {
  return pairs.flatMap(([one, other]) =>
    VISIONS.map((vision) => ({
      pair: `chart-${one}/chart-${other}`,
      vision,
      apart: apart(
        labOfValue(tokens[`chart-${one}`]),
        labOfValue(tokens[`chart-${other}`]),
        vision,
      ),
    })),
  );
}
