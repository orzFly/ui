// How far apart a chart's series look, one beside the next, to a reader who sees every colour and to
// one who does not tell red from green. contrast.ts holds each series to what it is drawn on; this
// holds the five to each other, and packages/themes/test/series.test.ts every built-in palette to it.
import {
  type Lab,
  labOf,
  labOfLinear,
  linearSrgb,
  srgb,
} from "../packages/themes/src/rgb.ts";
import { labOfValue } from "../packages/themes/src/tag.ts";
import type { Tokens } from "../packages/themes/src/types.ts";

/**
 * What a colour is to a reader without the cones for red (`protan`) or for green (`deutan`), a matrix
 * over linear sRGB: G. M. Machado, M. M. Oliveira and L. A. F. Fernandes, "A Physiologically-based
 * Model for Simulation of Color Vision Deficiency", IEEE Transactions on Visualization and Computer
 * Graphics 15(6), 2009, table 1 at severity 1.0. The numbers are the paper's, as its authors list
 * them at https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html, a page
 * that names no licence; the code round them is ours.
 */
const SEEN = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
} as const;

export type Vision = "every colour" | keyof typeof SEEN;
export const VISIONS = ["every colour", "protan", "deutan"] as const;

/**
 * The least two neighbours stand apart, as a hundredth of OKLab's own distance (B. Ottosson,
 * https://bottosson.github.io/posts/oklab/, in the public domain). No WCAG floor covers it, so both
 * are the library's own.
 */
export const APART: Readonly<Record<Vision, number>> = {
  "every colour": 15,
  protan: 8,
  deutan: 8,
};

/** A colour as a browser draws it, seen so. */
export function seenAs(colour: Lab, vision: Vision): Lab {
  const drawn = labOf(srgb(colour));
  if (vision === "every colour") return drawn;
  const linear = linearSrgb(drawn);
  return labOfLinear(
    SEEN[vision].map((row) =>
      Math.min(
        1,
        Math.max(
          0,
          row.reduce((sum, share, i) => sum + share * linear[i], 0),
        ),
      ),
    ) as [number, number, number],
  );
}

/** How far apart two colours look, on the scale of `APART`. */
export function apart(a: Lab, b: Lab, vision: Vision): number {
  const [x, y] = [seenAs(a, vision), seenAs(b, vision)];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

const SERIES = [1, 2, 3, 4, 5] as const;

/** Each series and the one after it, the last with the first as well, as round a ring. */
export function seriesRows(
  tokens: Pick<Tokens, `chart-${(typeof SERIES)[number]}`>,
): { pair: string; vision: Vision; apart: number }[] {
  return SERIES.flatMap((one, i) => {
    const next = SERIES[(i + 1) % SERIES.length];
    return VISIONS.map((vision) => ({
      pair: `chart-${one}/chart-${next}`,
      vision,
      apart: apart(
        labOfValue(tokens[`chart-${one}`]),
        labOfValue(tokens[`chart-${next}`]),
        vision,
      ),
    }));
  });
}
