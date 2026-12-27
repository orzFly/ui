// The colours a diagram's slices, periods and branches are drawn in, in every palette: what
// css/mermaid.css sets pele's eight series to, worked out here as a browser does.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  APART,
  apart,
  BESIDE,
  VISIONS,
} from "../../../scripts/colour-vision.ts";
import { inksOf } from "../../themes/src/index.ts";
import { contrast, type Lab, srgb } from "../../themes/src/rgb.ts";
import { WRITTEN_IN } from "../../themes/src/series.ts";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { labOfValue, mixOklab } from "../../themes/src/tag.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";

const CSS = readFileSync(
  join(import.meta.dirname, "../src/css/mermaid.css"),
  "utf8",
).replace(/\s+/g, " ");

type Palette = (typeof resolvedPalettes)[number];

function series(n: number, { tokens, scheme }: Palette): Lab {
  const inks = inksOf(tokens, scheme);
  const value = new RegExp(`--pele-series-${n}: ([^;]*);`).exec(CSS)?.[1];
  if (value === undefined) throw new Error(`pele's series ${n} is not set`);
  const token = (name = "") =>
    labOfValue({ ...tokens, ...inks }[name as "chart-1"] ?? `no ${name}`);
  const plain = /^var\(--orz-([\w-]+)\)$/.exec(value);
  if (plain) return token(plain[1]);
  const mix =
    /^color-mix\( ?in oklab, var\(--orz-([\w-]+)\) (\d+)%, var\(--orz-([\w-]+)\) ?\)$/.exec(
      value,
    );
  if (!mix) throw new Error(`cannot read ${value}`);
  return mixOklab(token(mix[3]), token(mix[1]), Number(mix[2]) / 100);
}

const EIGHT = [1, 2, 3, 4, 5, 6, 7, 8];
const palettes = resolvedPalettes.map((palette) => ({
  ...palette,
  drawn: EIGHT.map((n) => series(n, palette)),
}));
const of = (drawn: Lab[], n: number) => drawn[n - 1] as Lab;

describe("a diagram's eight series, in every palette", () => {
  it.each(VISIONS)(
    "stand off the one before, and a ring's last off its first, to a reader who sees %s",
    (vision) => {
      const near = palettes.flatMap(({ name, drawn }) =>
        BESIDE.flatMap(([one, other]) => {
          const distance = apart(of(drawn, one), of(drawn, other), vision);
          return distance >= APART[vision]
            ? []
            : [`${name} ${one}/${other} ${distance.toFixed(1)}`];
        }),
      );
      expect(near).toEqual([]);
    },
  );

  it("clear 3:1 on the page and a card, and 4.5:1 with the words on them", () => {
    const below = palettes.flatMap(({ name, tokens, scheme, drawn }) => {
      const on = surfacesOf(tokens, scheme);
      const words = labOfValue(WRITTEN_IN[scheme]);
      return EIGHT.flatMap((n) => {
        const ratio = (other: Lab) => contrast(srgb(of(drawn, n)), srgb(other));
        return ratio(on.block) >= 3 &&
          ratio(on.paper) >= 3 &&
          ratio(words) >= 4.5
          ? []
          : [`${name} ${n}`];
      });
    });
    expect(below).toEqual([]);
  });

  // A gantt's, on a task of its first colour and on one that is critical.
  it("leave the red of a critical task 4.5:1 with the words on it", () => {
    const below = palettes.flatMap(({ name, tokens, scheme }) =>
      contrast(
        srgb(labOfValue(tokens.destructive)),
        srgb(labOfValue(WRITTEN_IN[scheme])),
      ) >= 4.5
        ? []
        : [name],
    );
    expect(below).toEqual([]);
    expect(CSS).toContain("--pele-critical: var(--orz-destructive);");
    expect(CSS).toContain("--pele-accent: var(--orz-chart-1-written);");
  });
});
