import { describe, expect, it } from "vitest";
import {
  APART,
  BESIDE,
  IN_LEGEND,
  seriesRows,
  VISIONS,
} from "../../../scripts/colour-vision.ts";
import { inksOf } from "../src/index.ts";
import { contrast, srgb } from "../src/rgb.ts";
import {
  FIVE_SERIES,
  MORE_SERIES,
  WRITTEN_IN,
  WRITTEN_SERIES,
  writtenSeriesOf,
} from "../src/series.ts";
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

/** Every palette with its first five as a diagram draws them. */
const inDiagrams = resolvedPalettes.map(({ name, tokens, scheme }) => {
  const inks = inksOf(tokens, scheme);
  return {
    name,
    scheme,
    tokens,
    drawn: {
      ...tokens,
      ...Object.fromEntries(
        FIVE_SERIES.map((series, i) => [
          series,
          inks[WRITTEN_SERIES[i] as (typeof WRITTEN_SERIES)[number]],
        ]),
      ),
    },
  };
});

const written = (value: string, scheme: keyof typeof WRITTEN_IN) =>
  contrast(srgb(labOfValue(value)), srgb(labOfValue(WRITTEN_IN[scheme])));

// contrast.test.ts holds the words on them to 4.5:1.
describe.each(VISIONS)(
  "a diagram's series, to a reader who sees %s",
  (vision) => {
    const rowsOf = (pairs: typeof BESIDE) =>
      inDiagrams.flatMap(({ name, drawn }) =>
        seriesRows(drawn, pairs)
          .filter((row) => row.vision === vision)
          .map((row) => ({ name: `${name} ${row.pair}`, ratio: row.apart })),
      );

    it("still stand off the one beside, in every palette", () => {
      const floor = APART[vision];
      expect(failures(`drawn ${vision}`, rowsOf(BESIDE), floor)).toEqual([]);
    });

    it("still leave the sixth to eighth half of that from every other", () => {
      const floor = APART[vision] / 2;
      expect(failures(`named ${vision}`, rowsOf(IN_LEGEND), floor)).toEqual([]);
    });
  },
);

describe("writtenSeriesOf", () => {
  it("leaves a palette alone where the words read on all five", () => {
    const moved = inDiagrams.filter(({ tokens, drawn }) =>
      FIVE_SERIES.some((name) => tokens[name] !== drawn[name]),
    );
    // No dark one: near black reads on what holds 3:1 on a dark ground.
    expect(moved.map(({ scheme }) => scheme)).not.toContain("dark");
    for (const { tokens, scheme } of moved)
      expect(
        Math.min(...FIVE_SERIES.map((name) => written(tokens[name], scheme))),
      ).toBeLessThan(4.5);
  });

  // A pastel, and five of one colour: no step parts the second.
  it.each([
    ["none reads", ["#ffd1dc", "#c1e1c1", "#aec6cf", "#fdfd96", "#ffb347"]],
    ["all are alike", ["#d08770", "#d08770", "#d08770", "#d08770", "#d08770"]],
  ])("steps a custom theme's five until the words read where %s", (_, five) => {
    const light = inDiagrams.find(({ scheme }) => scheme === "light");
    if (light === undefined) throw new Error("no light palette");
    const own = Object.fromEntries(
      FIVE_SERIES.map((name, i) => [name, five[i] as string]),
    );
    const drawn = writtenSeriesOf({ ...light.tokens, ...own }, "light");
    for (const value of Object.values(drawn))
      expect(written(value, "light")).toBeGreaterThanOrEqual(4.5);
  });

  it("gives the five themselves where one is in a form it cannot read", () => {
    const light = inDiagrams.find(({ scheme }) => scheme === "light");
    if (light === undefined) throw new Error("no light palette");
    const tokens = { ...light.tokens, "chart-2": "rgb(31 138 76)" };
    expect(Object.values(writtenSeriesOf(tokens, "light"))).toEqual(
      FIVE_SERIES.map((name) => tokens[name]),
    );
  });
});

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
