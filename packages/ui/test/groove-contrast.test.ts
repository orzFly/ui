import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  builtinThemes,
  inksOf,
  LANE_TARGET,
  LANE_TINT,
  resolvePalette,
  schemesOf,
  TAG_COLORS,
  type Tokens,
  variantsOf,
} from "@orz/themes";
import { describe, expect, it } from "vitest";
import { hexOf } from "../../themes/src/rgb.ts";
import { LANE_EDGE } from "../../themes/src/surfaces.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import {
  contrast,
  type Lab,
  lab,
  lch,
  mix,
  oklab,
  scalar,
} from "./theme-colour.ts";

// The words cut into a groove whose floor takes a colour: a frame's lid and an empty state's words
// on a status's, a lane's name and its count on its own. The floor is `groove-tint`'s
// (src/css/shared/groove.css), mixed here as it is written there, in every palette of every theme.

/** WCAG AA for normal-size text. */
const AA = 4.5;
/** WCAG 1.4.11's floor for a graphical object, the ring round a strip a drag would drop in. */
const NON_TEXT = 3;

const STATUSES = ["success", "warning", "destructive"] as const;

const GROOVE = readFileSync(
  join(import.meta.dirname, "../src/css/shared/groove.css"),
  "utf8",
);
/** How far the colour and the floor are taken down on dark before they are mixed. */
const DOWN = /calc\(l \* ([\d.]+)\) c h[\s\S]*l calc\(c \* ([\d.]+)\) h/.exec(
  GROOVE,
);

const PALETTES = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) =>
    variantsOf(theme).flatMap(({ id }) => {
      const palette = resolvePalette(theme, scheme, id);
      return palette
        ? [
            {
              name: `${theme.id} ${scheme} ${id}`,
              scheme,
              tokens: palette.tokens,
            },
          ]
        : [];
    }),
  ),
);

function floorOf(
  tokens: Tokens,
  scheme: "light" | "dark",
  colour: string,
  share: number,
): Lab {
  const [own, muted] = [oklab(colour), oklab(tokens.muted)];
  if (scheme === "light") return mix(own, muted, share);
  const [lightness, chroma] = [Number(DOWN?.[1]), Number(DOWN?.[2])];
  const [from, onto] = [lch(own), lch(muted)];
  return mix(
    lab(from.l * lightness, from.c, from.h),
    lab(onto.l, onto.c * chroma, onto.h),
    share,
  );
}

/** The ink a lid's words take in an intent, `text-intent-ink`. */
function inkOf(tokens: Tokens, scheme: string, colour: string): Lab {
  const selector = scheme === "dark" ? ".dark" : ":root";
  const { l, c, h } = lch(mix(oklab(colour), oklab(tokens.foreground), 0.65));
  const held = Math.min(
    scalar(selector, "tint-ink-most"),
    Math.max(scalar(selector, "tint-ink-least"), l),
  );
  return lab(held, c, h);
}

const failures = (rows: { name: string; ratio: number }[], floor: number) =>
  rows
    .filter(({ ratio }) => ratio < floor)
    .map(({ name, ratio }) => `${name} ${ratio.toFixed(2)}:1`);

describe("a groove's tinted floor", () => {
  it("is mixed by the numbers this test reads", () => {
    expect(DOWN).not.toBeNull();
    expect(GROOVE).toContain(
      `var(--orz-groove-share, ${LANE_TINT.light * 100}%)`,
    );
    expect(GROOVE).toContain(
      `var(--orz-groove-share, ${LANE_TINT.dark * 100}%)`,
    );
  });

  it("holds a lid's words, a command and quiet words on a status's floor to AA", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const floor = floorOf(
          tokens,
          scheme,
          tokens[status],
          LANE_TINT[scheme],
        );
        return [
          ["words", inkOf(tokens, scheme, tokens[status])] as const,
          ["command", oklab(tokens.foreground)] as const,
          ["quiet", oklab(tokens["muted-foreground"])] as const,
        ].map(([what, ink]) => ({
          name: `${name} ${status} ${what}`,
          ratio: contrast(ink, floor),
        }));
      }),
    );
    expect(rows.length).toBeGreaterThan(100);
    expect(failures(rows, AA)).toEqual([]);
  });

  it("holds a column's name and count to AA on its lane, and on a strip under a drag", () => {
    // A strip a drag would drop in draws its count in ink too (board.css).
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      (
        [
          ["lane", LANE_TINT, ["foreground", "muted-foreground"]],
          ["target", LANE_TARGET, ["foreground"]],
        ] as const
      ).flatMap(([which, share, inks]) =>
        inks.map((ink) => ({
          name: `${name} ${which} ${ink}`,
          ratio: Math.min(
            ...TAG_COLORS.map((color) =>
              contrast(
                oklab(tokens[ink]),
                floorOf(tokens, scheme, tokens[`tag-${color}`], share[scheme]),
              ),
            ),
          ),
        })),
      ),
    );
    expect(failures(rows, AA)).toEqual([]);
  });

  // An app hands a lane any colour, so its floor is taken as far as sRGB goes, not only to the
  // colours a theme draws. The lane darkens the edge (board.css); in a strip under a drag it is ink.
  it("edges a box in a lane of any colour at 3:1, and in a strip under a drag", () => {
    const steps = [0, 51, 102, 153, 204, 255];
    const colours = steps.flatMap((r) =>
      steps.flatMap((g) => steps.map((b) => hexOf([r, g, b]))),
    );
    const least = (edge: Lab, floors: Lab[]) =>
      Math.min(...floors.map((floor) => contrast(edge, floor)));
    const rows = resolvedPalettes.flatMap(({ name, scheme, tokens }) => {
      const edge = lch(oklab(inksOf(tokens, scheme)["control-edge"]));
      const floors = (share: number) =>
        colours.map((colour) => floorOf(tokens, scheme, colour, share));
      return [
        {
          name: `${name} lane`,
          ratio: least(
            lab(edge.l * LANE_EDGE[scheme], edge.c, edge.h),
            floors(LANE_TINT[scheme]),
          ),
        },
        {
          name: `${name} strip`,
          ratio: least(oklab(tokens.foreground), floors(LANE_TARGET[scheme])),
        },
      ];
    });
    expect(rows.length).toBeGreaterThan(200);
    expect(failures(rows, NON_TEXT)).toEqual([]);
  });

  it("rings a strip under a drag at 3:1 in its colour", () => {
    const rows = PALETTES.map(({ name, scheme, tokens }) => ({
      name,
      ratio: Math.min(
        ...TAG_COLORS.map((color) => {
          const own = tokens[`tag-${color}`];
          return contrast(
            oklab(own),
            floorOf(tokens, scheme, own, LANE_TARGET[scheme]),
          );
        }),
      ),
    }));
    expect(failures(rows, NON_TEXT)).toEqual([]);
  });
});
