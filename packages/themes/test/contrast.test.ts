import { describe, expect, it } from "vitest";
import { contrastRows, FLOORS } from "../../../scripts/contrast.ts";
import {
  AMOLED_VARIANT,
  builtinThemes,
  resolvePalette,
  type TextMateTheme,
  variantsOf,
} from "../src/index.ts";
import {
  contrast,
  distance,
  painted,
  type Rgb,
  rgbOf,
  srgb,
} from "../src/rgb.ts";
import { SELECTION_APART, SELECTION_SURFACES } from "../src/selection.ts";
import { surfacesOf } from "../src/surfaces.ts";
import {
  blendOf,
  labOfValue,
  lchOf,
  mixOklab,
  onFill,
  TAG_COLORS,
  TAG_HUES,
  type TagColor,
} from "../src/tag.ts";
import { failures, resolvedPalettes as resolved } from "./palettes.ts";

describe.each(Object.entries(FLOORS))("%s contrast", (kind, floor) => {
  it(`clears ${floor}:1 wherever it is drawn, in every palette`, () => {
    const rows = resolved.flatMap(({ name, tokens, scheme }) =>
      contrastRows(tokens, scheme)
        .filter((row) => row.kind === kind)
        .map((row) => ({
          name: `${name} ${row.drawn}/${row.on}`,
          ratio: row.ratio,
        })),
    );
    expect(rows.length).toBeGreaterThanOrEqual(resolved.length);
    expect(failures(kind, rows, floor)).toEqual([]);
  });
});

// Code is read on a block, and in an editor on the page and in a field, at rest and typed in, which
// `syntaxInk` holds a palette's syntax to. One named from pierre's collection is stepped as it is
// registered, where the collection is at hand (packages/ui-code/test/syntax-contrast.test.ts).
describe("syntax contrast", () => {
  const drawn = resolved.flatMap(({ name, tokens, syntax, scheme }) =>
    typeof syntax === "object" ? [{ name, tokens, syntax, scheme }] : [],
  );
  const coloured = (syntax: TextMateTheme, name: string, ground: Rgb) =>
    syntax.tokenColors.map((rule) => ({
      name: `${name} ${rule.scope[0]}`,
      ratio: contrast(painted(rule.settings.foreground, ground), ground),
    }));

  it("clears 4.5:1 for every colour of a syntax theme drawn for a palette", () => {
    const rows = drawn.flatMap(({ name, tokens, syntax, scheme }) => {
      const on = surfacesOf(tokens, scheme);
      const grounds = ["block", "paper", "field"] as const;
      return [
        ...grounds,
        ...(scheme === "dark" ? ["groove" as const] : []),
      ].flatMap((ground) =>
        coloured(syntax, `${name} ${ground}`, srgb(on[ground])),
      );
    });
    expect(rows.length).toBeGreaterThan(0);
    expect(failures("syntax", rows, 4.5)).toEqual([]);
  });

  // pierre tints an added or deleted line with the diff colour the syntax
  // names, 12% of it on a light side and 20% on a dark one, mixed in Lab,
  // which OKLab comes near enough to here; one that names none gets pierre's
  // own pair, which this package cannot see.
  it("clears 4.5:1 on the tint of a changed line, for a syntax that names its diff colours", () => {
    const rows = drawn.flatMap(({ name, tokens, syntax, scheme }) => {
      const tints = [
        syntax.colors["gitDecoration.addedResourceForeground"],
        syntax.colors["gitDecoration.deletedResourceForeground"],
      ].filter((tint) => tint !== undefined);
      const amount = syntax.type === "light" ? 0.12 : 0.2;
      // On dark a popover is lighter than a card, and no code lies on one.
      const grounds =
        scheme === "light"
          ? (["background", "card", "popover"] as const)
          : (["background", "card"] as const);
      return grounds.flatMap((ground) =>
        tints.flatMap((tint) =>
          coloured(
            syntax,
            `${name} ${ground} under ${tint}`,
            srgb(
              mixOklab(labOfValue(tokens[ground]), labOfValue(tint), amount),
            ),
          ),
        ),
      );
    });
    expect(rows.length).toBeGreaterThan(0);
    expect(failures("syntax-tint", rows, 4.5)).toEqual([]);
  });

  it("draws the library's own palettes in syntax of their own on both sides", () => {
    // Left to pierre-light, their numbers and properties fell to under 3:1
    // on the page, and to pierre-dark their punctuation to 2.2 on a card.
    for (const id of ["default", "warm-ink", "kabushiki", "picotera"]) {
      const theme = builtinThemes.find((t) => t.id === id);
      for (const scheme of ["light", "dark"] as const)
        expect(typeof theme?.[scheme]?.syntax, `${id} ${scheme}`).toBe(
          "object",
        );
    }
  });
});

// A block, a highlight, a fill or a border on the surface it usually sits on.
// The groove is not among them: in AMOLED it is the page's own black.
const STATES = [
  ["card", "background"],
  ["popover", "background"],
  ["accent", "background"],
  ["secondary", "background"],
  ["sidebar-accent", "sidebar"],
  ["border", "popover"],
] as const;

describe("AMOLED state contrast", () => {
  it("shows every block, highlight, fill and opaque border at least as clearly as the dark palette", () => {
    const rows = builtinThemes.flatMap((theme) =>
      variantsOf(theme)
        .filter(({ id }) => id !== AMOLED_VARIANT)
        .flatMap(({ id }) => {
          const dark = resolvePalette(theme, "dark", id)?.tokens;
          const black = resolvePalette(theme, "dark", id, {
            amoled: true,
          })?.tokens;
          if (!dark || !black) return [];
          return STATES.flatMap(([state, surface]) => {
            // An alpha value composites over the surface, which rgbOf cannot do.
            if (dark[state].includes("/")) return [];
            return [
              {
                name: `${theme.id} ${id} ${state}/${surface}`,
                before: contrast(rgbOf(dark[state]), rgbOf(dark[surface])),
                after: contrast(rgbOf(black[state]), rgbOf(black[surface])),
              },
            ];
          });
        }),
    );
    expect(rows.length).toBeGreaterThan(60);
    expect(
      rows
        // One step of a channel this near black moves a ratio by as much.
        .filter((r) => r.after < r.before - 0.03)
        .map((r) => `${r.name} ${r.before.toFixed(2)} → ${r.after.toFixed(2)}`),
    ).toEqual([]);
  });
});

describe("selection fill", () => {
  it(`stands ${SELECTION_APART} off every surface selected text sits on`, () => {
    const rows = resolved.flatMap(({ name, tokens }) => {
      const ground = rgbOf(tokens.background);
      const fill = painted(tokens.selection, ground);
      return SELECTION_SURFACES.map((surface) => ({
        name: `${name} selection/${surface}`,
        ratio: distance(fill, painted(tokens[surface], ground)),
      }));
    });
    expect(failures("selection-apart", rows, SELECTION_APART)).toEqual([]);
  });
});

type Chromatic = Exclude<TagColor, "gray">;
const CHROMATIC = TAG_COLORS.filter((c): c is Chromatic => c !== "gray");
const tag = (tokens: Record<string, string>, color: TagColor) =>
  labOfValue(tokens[`tag-${color}`]);

describe("tag colour blends", () => {
  // A colour value between two hue-adjacent named colours, leaning toward
  // gray, is drawn as a color-mix() of them; each such mix keeps 4.5:1 on its
  // own fill.
  it("hold 4.5:1 on their own fill between every two hue-adjacent colours", () => {
    const rows = resolved.flatMap(({ name, tokens, scheme }) => {
      const on = surfacesOf(tokens, scheme);
      const ground = scheme === "dark" ? on.groove : on.block;
      return CHROMATIC.flatMap((from, i) => {
        const to = CHROMATIC[(i + 1) % CHROMATIC.length];
        return Array.from({ length: 11 }, (_, step) => step * 10).flatMap(
          (toShare) =>
            [0, 25, 50, 75, 100].map((grayShare) => {
              const ink = blendOf(
                tag(tokens, from),
                tag(tokens, to),
                tag(tokens, "gray"),
                toShare / 100,
                grayShare / 100,
              );
              return {
                name: `${name} ${from}→${to} ${toShare}% gray ${grayShare}%`,
                ratio: onFill(ink, ground, scheme),
              };
            }),
        );
      });
    });
    expect(rows.length).toBeGreaterThan(10000);
    expect(failures("tag-blend", rows, 4.5)).toEqual([]);
  });
});

describe("tag colour hues", () => {
  const apart = (x: number, y: number) => {
    const turn = Math.abs(x - y) % 360;
    return Math.min(turn, 360 - turn);
  };

  it("keep each colour nearer its own base hue than any other's", () => {
    const wrong = resolved.flatMap(({ name, tokens }) =>
      CHROMATIC.flatMap((color) => {
        const hue = lchOf(tag(tokens, color))[2];
        const nearest = CHROMATIC.reduce((best, other) =>
          apart(hue, TAG_HUES[other]) < apart(hue, TAG_HUES[best])
            ? other
            : best,
        );
        return nearest === color
          ? []
          : [`${name} ${color} ${hue.toFixed(1)}° is nearer ${nearest}`];
      }),
    );
    expect(wrong).toEqual([]);
  });

  it("keep gray all but neutral", () => {
    const rows = resolved.map(({ name, tokens }) => ({
      name: `${name} gray`,
      chroma: lchOf(tag(tokens, "gray"))[1],
    }));
    expect(
      rows.filter((r) => r.chroma > 0.03).map((r) => `${r.name} ${r.chroma}`),
    ).toEqual([]);
  });

  it("keep every two colours 0.04 apart in OKLab", () => {
    const rows = resolved.flatMap(({ name, tokens }) =>
      CHROMATIC.flatMap((x, i) =>
        CHROMATIC.slice(i + 1).map((y) => {
          const [a, b] = [tag(tokens, x), tag(tokens, y)];
          return {
            name: `${name} ${x}/${y}`,
            ratio: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
          };
        }),
      ),
    );
    expect(failures("tags-apart", rows, 0.04)).toEqual([]);
  });
});
