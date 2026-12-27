import { describe, expect, it } from "vitest";
import { apart } from "../../../scripts/colour-vision.ts";
import { inksOf } from "../src/inks.ts";
import { contrast, srgb } from "../src/rgb.ts";
import { surfacesOf } from "../src/surfaces.ts";
import { labOfValue, lchOf } from "../src/tag.ts";
import { resolvedPalettes } from "./palettes.ts";

/** Hues, by OKLCH: Gruvbox's olive to Tokyo Night's teal, and a pinkish red to an orange one. */
const HUES = {
  "diff-addition": [100, 215],
  "diff-deletion": [340, 420],
} as const;

/** The library's own floor, in OKLab ×100: the nearest pair, Frappé's red and its ink, lies at 10.2. */
const TOLD = 10;

describe("a diff's two colours, in every palette", () => {
  it.each(["diff-addition", "diff-deletion"] as const)(
    "%s is a colour, and of the hue a reader expects",
    (change) => {
      const [from, to] = HUES[change];
      const off = resolvedPalettes.flatMap(({ name, tokens }) => {
        const [, chroma, hue] = lchOf(labOfValue(tokens[change]));
        const turned = hue < from ? hue + 360 : hue;
        return chroma >= 0.06 && turned >= from && turned <= to
          ? []
          : [`${name} ${tokens[change]}`];
      });
      expect(off).toEqual([]);
    },
  );

  it("written as words, stand off the page's own words and off each other", () => {
    const near = resolvedPalettes.flatMap(({ name, tokens, scheme }) => {
      const inks = inksOf(tokens, scheme);
      const added = labOfValue(inks["diff-addition-ink"]);
      const removed = labOfValue(inks["diff-deletion-ink"]);
      const ink = labOfValue(tokens.foreground);
      return (
        [
          ["added and the ink", added, ink],
          ["removed and the ink", removed, ink],
          ["added and removed", added, removed],
        ] as const
      ).flatMap(([what, a, b]) => {
        const distance = apart(a, b, "every colour");
        return distance >= TOLD
          ? []
          : [`${name} ${what} ${distance.toFixed(1)}`];
      });
    });
    expect(near).toEqual([]);
  });
});

describe("Gruvbox's green for an added line", () => {
  // The tick beside a compared picture's name and the arrow between two pictures are drawn in the
  // token itself, not its ink.
  it.each(resolvedPalettes.filter(({ name }) => name.startsWith("gruvbox ")))(
    "clears 3:1 as a mark on every layer, $name",
    ({ tokens, scheme }) => {
      const on = surfacesOf(tokens, scheme);
      const mark = srgb(labOfValue(tokens["diff-addition"]));
      for (const layer of ["paper", "groove", "block", "float"] as const)
        expect(contrast(mark, srgb(on[layer])), layer).toBeGreaterThanOrEqual(
          3,
        );
    },
  );
});
