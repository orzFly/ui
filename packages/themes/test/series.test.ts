import { describe, expect, it } from "vitest";
import {
  APART,
  BESIDE,
  IN_LEGEND,
  seriesRows,
  VISIONS,
} from "../../../scripts/colour-vision.ts";
import { MORE_SERIES } from "../src/series.ts";
import { labOfValue, lchOf, TAG_COLORS } from "../src/tag.ts";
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
      expect(rows).toHaveLength(resolvedPalettes.length * BESIDE.length);
      expect(failures(`series ${vision}`, rows, floor)).toEqual([]);
    });

    // Not the whole floor: eight colours that hold 3:1 on a ground, and hold words, leave a palette of
    // pastels no room for it. Half is what the closest have.
    it(`leave a diagram's sixth to eighth ${floor / 2} from every other, in every palette`, () => {
      const rows = resolvedPalettes.flatMap(({ name, tokens }) =>
        seriesRows(tokens, IN_LEGEND)
          .filter((row) => row.vision === vision)
          .map((row) => ({ name: `${name} ${row.pair}`, ratio: row.apart })),
      );
      expect(failures(`legend ${vision}`, rows, floor / 2)).toEqual([]);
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

it("keep a diagram's sixth to eighth in one tag's hue on both sides of a theme", () => {
  /** The tag a series is drawn in, by its hue: `gray` by having next to none. */
  const tagOf = (
    tokens: (typeof resolvedPalettes)[number]["tokens"],
    name: (typeof MORE_SERIES)[number],
  ) => {
    const [, chroma, hue] = lchOf(labOfValue(tokens[name]));
    const turn = (tag: (typeof TAG_COLORS)[number]) => {
      const [, own, at] = lchOf(labOfValue(tokens[`tag-${tag}`]));
      if (tag === "gray" || own < 0.03) return chroma < 0.03 ? 0 : 360;
      return Math.min(Math.abs(at - hue), 360 - Math.abs(at - hue));
    };
    return [...TAG_COLORS].sort((a, b) => turn(a) - turn(b))[0];
  };
  const turned = resolvedPalettes
    .filter(({ scheme }) => scheme === "light")
    .flatMap(({ name, tokens }) => {
      const dark = resolvedPalettes.find(
        (each) => each.name === name.replace(" light ", " dark "),
      )?.tokens;
      if (dark === undefined) return [];
      return MORE_SERIES.filter(
        (series) => tagOf(tokens, series) !== tagOf(dark, series),
      ).map((series) => `${name} ${series}`);
    });
  expect(turned).toEqual([]);
});
