import { describe, expect, it } from "vitest";
import { APART, seriesRows, VISIONS } from "../../../scripts/colour-vision.ts";
import { labOfValue, lchOf } from "../src/tag.ts";
import { failures, resolvedPalettes } from "./palettes.ts";

// A line, a segment of a stack and a slice of a ring are read against the one beside them, and a ring's
// last is beside its first. That each is seen on the chart's ground is contrast.test.ts's.
describe.each(VISIONS)(
  "a chart's series, to a reader who sees %s",
  (vision) => {
    const floor = APART[vision];
    it(`stand ${floor} off the one beside, in every palette`, () => {
      const rows = resolvedPalettes.flatMap(({ name, tokens }) =>
        seriesRows(tokens)
          .filter((row) => row.vision === vision)
          .map((row) => ({ name: `${name} ${row.pair}`, ratio: row.apart })),
      );
      expect(rows).toHaveLength(resolvedPalettes.length * 5);
      expect(failures(`series ${vision}`, rows, floor)).toEqual([]);
    });
  },
);

// Or a line would change its colour with the page's mode. Their lightness differs, so it is the hue
// that is told: each series is nearer its own on the other side than any other's.
it("keep their order from a theme's light side to its dark one", () => {
  const swapped = resolvedPalettes
    .filter(({ scheme }) => scheme === "light")
    .flatMap(({ name, tokens }) => {
      const dark = resolvedPalettes.find(
        (each) => each.name === name.replace(" light ", " dark "),
      )?.tokens;
      if (dark === undefined) return [];
      const hues = (of: typeof tokens) =>
        ([2, 3, 4, 5] as const).map(
          (i) => lchOf(labOfValue(of[`chart-${i}`]))[2],
        );
      const [own, other] = [hues(tokens), hues(dark)];
      return own.flatMap((hue, i) => {
        const turns = other.map((each) => {
          const turn = Math.abs(each - hue) % 360;
          return Math.min(turn, 360 - turn);
        });
        return turns.indexOf(Math.min(...turns)) === i
          ? []
          : [`${name} chart-${i + 2}`];
      });
    });
  expect(swapped).toEqual([]);
});
