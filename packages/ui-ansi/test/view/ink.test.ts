// What a log is drawn in, on the page's block, in every palette: css/ansi-view.base.css's tokens,
// worked out here as a browser works them out. A terminal theme the reader picked keeps its own
// colours as they come, and is not measured.

import { describe, expect, it } from "vitest";
import {
  builtinThemes,
  resolvePalette,
  schemesOf,
  variantsOf,
} from "../../../themes/src/index.ts";
import { BOUND_CHROMA, inksOf } from "../../../themes/src/inks.ts";
import {
  contrast,
  type Lab,
  labOf,
  linearSrgb,
  srgb,
} from "../../../themes/src/rgb.ts";
import { surfacesOf } from "../../../themes/src/surfaces.ts";
import {
  labOfLch,
  labOfValue,
  lchOf,
  mixOklab,
} from "../../../themes/src/tag.ts";
import type { ColorScheme } from "../../../themes/src/types.ts";
import { compiledFile } from "../../../ui/test/part-css.ts";

const AA = 4.5;

const BASE = compiledFile("ansi-view.base.css");
const LOOK = compiledFile("ansi-view.css");
/** A token's value in the rule for `selector`, whose last declaration of it holds. */
function token(selector: string, name: string): string {
  const rules = [...BASE.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, at]) =>
    at?.split(",").some((one) => one.trim() === selector),
  );
  for (const [, , body = ""] of rules) {
    const found = new RegExp(`--orz-log-${name}:\\s*([^;]+);?`).exec(body);
    if (found?.[1]) return found[1].trim();
  }
  throw new Error(`${selector} sets no --orz-log-${name}`);
}
const chroma = (scheme: ColorScheme) =>
  Number(token(scheme === "dark" ? ".dark" : ":root", "chroma-most"));
/** The share of the ink a level's word takes on dark. */
const share = Number(
  /(\d+)%/.exec(token(".dark", "error").replace(/\s+/g, " "))?.[1],
);
const WASH = 0.07;
/** The ink laid under the numbers, `--orz-log-margin`. */
const GUTTER = 0.045;

const palettes = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) =>
    variantsOf(theme).flatMap(({ id }) => {
      const palette = resolvePalette(theme, scheme, id);
      return palette
        ? [{ name: `${theme.id} ${scheme} ${id}`, scheme, ...palette }]
        : [];
    }),
  ),
);

type Palette = (typeof palettes)[number];

const ratio = (ink: Lab, ground: Lab) => contrast(srgb(ink), srgb(ground));

/** What `--orz-log-run` makes of a colour a run brings, on a palette. */
function holdOf({ tokens, scheme }: Palette): (colour: Lab) => Lab {
  const bound = Number(inksOf(tokens, scheme)["ink-bound"]);
  const most = chroma(scheme);
  const side = scheme === "dark" ? Math.max : Math.min;
  return (colour) => {
    const [l, c, h] = lchOf(colour);
    return labOfLch([side(bound, l), Math.min(c, most), h]);
  };
}

const failures = (rows: [string, number][]) =>
  rows
    .filter(([, value]) => value < AA)
    .map(([name, value]) => `${name} ${value.toFixed(2)}`);

describe("a log's inks", () => {
  it("are held by the palette's bound, the chroma it is worked out for", () => {
    expect(token(":root", "ink-most")).toBe("var(--orz-ink-bound)");
    expect(token(".dark", "ink-least")).toBe("var(--orz-ink-bound)");
    for (const scheme of ["light", "dark"] as const)
      expect(chroma(scheme)).toBe(BOUND_CHROMA[scheme]);
  });

  /** The block, and a line's wash of each level that has one. */
  const grounds = ({ tokens, scheme }: Palette) => {
    const { block } = surfacesOf(tokens, scheme);
    const ink = labOfValue(tokens.foreground);
    const own = (name: "tag-red" | "tag-orange") => {
      const tag = labOfValue(tokens[name]);
      return scheme === "dark" ? mixOklab(tag, ink, share / 100) : tag;
    };
    const levels = { error: own("tag-red"), warn: own("tag-orange") };
    const fatal = labOfValue(inksOf(tokens, scheme)["destructive-ink"]);
    const washed = [fatal, levels.error, levels.warn].map((level) =>
      mixOklab(block, level, WASH),
    );
    return { block, washed, levels, ink };
  };

  it("read at 4.5:1 for any colour a run brings, on a plain line and a washed one", () => {
    const rows = palettes.flatMap((palette) => {
      const { block, washed } = grounds(palette);
      const colours = [
        ...Object.entries(palette.terminal)
          .filter(([name]) => name.startsWith("ansi-"))
          .map(([name, value]): [string, Lab] => [name, labOfValue(value)]),
        // Whatever 24-bit colour a program picks.
        ...Array.from({ length: 24 }, (_, i): [string, Lab] => [
          `hue ${i * 15}`,
          labOfLch([i % 2 ? 0.3 : 0.7, 0.2, i * 15]),
        ]),
      ];
      const hold = holdOf(palette);
      return colours.flatMap(([name, colour]) => {
        const held = hold(colour);
        return [block, ...washed].map((ground): [string, number] => [
          `${palette.name} ${name}`,
          ratio(held, ground),
        ]);
      });
    });
    expect(rows.length).toBeGreaterThan(10_000);
    expect(failures(rows)).toEqual([]);
  });

  it("read at 4.5:1 for a black or a white on a ground of the run's own", () => {
    // `--orz-log-run-plain`: white under a CIE lightness, black from it up.
    const [, below] =
      /clamp\(0, \(([\d.]+) - l\) \* 1000, 100\) 0 0/.exec(LOOK) ?? [];
    const plainOn = (ground: Lab): Lab => {
      const [r, g, b] = linearSrgb(labOf(srgb(ground)));
      // CIE Lab's own white is D50's.
      const y = 0.2225045 * r + 0.7168786 * g + 0.0606169 * b;
      const l = 116 * Math.cbrt(y) - 16;
      return [l < Number(below) ? 1 : 0, 0, 0];
    };
    const rows = palettes.flatMap(({ name, terminal }) =>
      Object.entries(terminal)
        .filter(([slot]) => slot.startsWith("ansi-"))
        .map(([slot, value]): [string, number] => {
          const ground = labOfValue(value);
          return [`${name} ${slot}`, ratio(plainOn(ground), ground)];
        }),
    );
    expect(rows.length).toBeGreaterThan(1000);
    expect(failures(rows)).toEqual([]);
  });

  it("read at 4.5:1 for a level's word, a quiet line and the numbers", () => {
    const rows = palettes.flatMap((palette) => {
      const { tokens, scheme, name } = palette;
      const { block, washed, levels, ink } = grounds(palette);
      const quiet = labOfValue(
        inksOf(tokens, scheme)["muted-foreground-raised"],
      );
      const [, error = block, warn = block] = washed;
      const on: [string, Lab, Lab][] = [
        ["error", levels.error, error],
        ["warn", levels.warn, warn],
        ["info", labOfValue(tokens["tag-teal"]), block],
        ["debug", labOfValue(tokens["tag-blue"]), block],
        ["a quiet line", quiet, block],
        ...[block, ...washed].map((ground): [string, Lab, Lab] => [
          "a number",
          quiet,
          mixOklab(ground, ink, GUTTER),
        ]),
      ];
      return on.map(([what, colour, ground]): [string, number] => [
        `${name} ${what}`,
        ratio(colour, ground),
      ]);
    });
    expect(failures(rows)).toEqual([]);
  });
});
