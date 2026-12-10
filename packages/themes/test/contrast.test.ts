import { describe, expect, it } from "vitest";
import { CONTRAST_CHECKS, contrastRows } from "../src/contrast.ts";
import {
  AMOLED_VARIANT,
  builtinThemes,
  DEFAULT_STYLE,
  resolvePalette,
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
import {
  blendOf,
  LANE_TARGET,
  LANE_TINT,
  labOfValue,
  lchOf,
  mixOklab,
  onFill,
  TAG_COLORS,
  TAG_HUES,
  type TagColor,
} from "../src/tag.ts";
import { failures, resolvedPalettes as resolved } from "./palettes.ts";

// A check id names one floor; each style may add its own pairs under it.
const floors = new Map(CONTRAST_CHECKS.map(({ id, floor }) => [id, floor]));

describe.each([...floors])("%s contrast", (id, floor) => {
  it(`clears ${floor}:1 for every pair of the check`, () => {
    expect(
      new Set(
        CONTRAST_CHECKS.filter((check) => check.id === id).map((c) => c.floor),
      ).size,
    ).toBe(1);
    const rows = resolved.flatMap(({ name, tokens, styles, scheme }) =>
      contrastRows(tokens, styles, scheme)
        .filter((row) => row.check === id)
        .map((row) => ({
          name: `${name} ${row.foreground}/${row.surface}`,
          ratio: row.ratio,
        })),
    );
    expect(failures(id, rows, floor)).toEqual([]);
  });
});

// Code is drawn on the page, a card or a popover, each of which sets
// --background for what it holds; under raymond, on the window. A syntax
// named from pierre's collection is used as published and not measured.
describe("syntax contrast", () => {
  it("clears 4.5:1 for every colour of a syntax theme drawn for a palette", () => {
    const rows = resolved.flatMap(
      ({ name, tokens, styleTokens, styles, syntax }) => {
        if (typeof syntax !== "object") return [];
        const grounds: [string, string][] = [];
        if (styles.includes(DEFAULT_STYLE)) {
          grounds.push(
            ["background", tokens.background],
            ["card", tokens.card],
            ["popover", tokens.popover],
          );
        }
        if (styles.includes("raymond") && styleTokens?.window) {
          grounds.push(["window", styleTokens.window]);
        }
        return syntax.tokenColors.flatMap((rule) =>
          grounds.map(([ground, value]) => {
            const under = rgbOf(value);
            return {
              name: `${name} ${rule.scope[0]}/${ground}`,
              ratio: contrast(painted(rule.settings.foreground, under), under),
            };
          }),
        );
      },
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(failures("syntax", rows, 4.5)).toEqual([]);
  });

  // pierre tints an added or deleted line with the diff colour the syntax
  // names, 12% of it on a light side and 20% on a dark one, mixed in Lab,
  // which OKLab comes near enough to here; one that names none gets pierre's
  // own pair, which this package cannot see.
  it("clears 4.5:1 on the tint of a changed line, for a syntax that names its diff colours", () => {
    const rows = resolved.flatMap(({ name, tokens, syntax }) => {
      if (typeof syntax !== "object") return [];
      const tints = [
        syntax.colors["gitDecoration.addedResourceForeground"],
        syntax.colors["gitDecoration.deletedResourceForeground"],
      ].filter((tint) => tint !== undefined);
      const amount = syntax.type === "light" ? 0.12 : 0.2;
      return (["background", "card", "popover"] as const).flatMap((ground) =>
        tints.flatMap((tint) => {
          const under = srgb(
            mixOklab(labOfValue(tokens[ground]), labOfValue(tint), amount),
          );
          return syntax.tokenColors.map((rule) => ({
            name: `${name} ${rule.scope[0]}/${ground} under ${tint}`,
            ratio: contrast(painted(rule.settings.foreground, under), under),
          }));
        }),
      );
    });
    expect(rows.length).toBeGreaterThan(0);
    expect(failures("syntax-tint", rows, 4.5)).toEqual([]);
  });

  it("draws the default style's own light palettes in syntax of their own", () => {
    // Left to pierre-light, their numbers and properties fell to under 3:1
    // on the page.
    for (const id of ["default", "warm-ink", "kabushiki", "picotera"]) {
      const theme = builtinThemes.find((t) => t.id === id);
      expect(typeof theme?.light?.syntax, id).toBe("object");
    }
  });
});

// A highlight, fill or border on the surface it usually sits on; the first
// is a menu row under the pointer.
const STATES = [
  ["accent", "popover"],
  ["accent", "background"],
  ["muted", "background"],
  ["secondary", "background"],
  ["sidebar-accent", "sidebar"],
  ["border", "popover"],
] as const;

describe("AMOLED state contrast", () => {
  it("shows every highlight, fill and opaque border at least as clearly as the dark palette", () => {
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
        .filter((r) => r.after < r.before - 0.01)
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

// The state cue carries a selected row's contrast, but a sidebar's fill is
// how its current place is found at a glance, and a page's accent laid on a
// sidebar's tint all but vanished there. No WCAG floor covers a fill, so this
// one is the library's own.
const SIDEBAR_FILL = 1.2;

describe("sidebar state fill", () => {
  it(`stands ${SIDEBAR_FILL}:1 off the sidebar wherever the default style draws it`, () => {
    const rows = resolved
      .filter(({ styles }) => styles.includes(DEFAULT_STYLE))
      .map(({ name, tokens }) => ({
        name: `${name} sidebar-accent/sidebar`,
        ratio: contrast(rgbOf(tokens["sidebar-accent"]), rgbOf(tokens.sidebar)),
      }));
    expect(failures("sidebar-fill", rows, SIDEBAR_FILL)).toEqual([]);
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
    const rows = resolved
      .filter(({ styles }) => styles.includes(DEFAULT_STYLE))
      .flatMap(({ name, tokens, scheme }) =>
        CHROMATIC.flatMap((from, i) => {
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
                  ratio: onFill(ink, labOfValue(tokens.background), scheme),
                };
              }),
          );
        }),
      );
    expect(rows.length).toBeGreaterThan(10000);
    expect(failures("tag-blend", rows, 4.5)).toEqual([]);
  });
});

// A board column of a tag colour mixes it into its lane, the page's ground under the default
// style and the window under raymond, at LANE_TINT, and a folded one under a drag at
// LANE_TARGET. The column's name and its count stay on it, and under the default style the
// ring of the colour round a strip under a drag is what marks it. Each row is a palette's
// least across the nine colours.
describe("lane contrast", () => {
  const SHARES = [
    ["tint", LANE_TINT],
    ["target", LANE_TARGET],
  ] as const;
  const lanes = (
    measure: (
      ink: string,
      fill: Rgb,
      tokens: Record<string, string>,
    ) => {
      [what: string]: number;
    },
    styled = (styles: readonly string[]): ("background" | "window")[] =>
      styles.includes(DEFAULT_STYLE) ? ["background"] : [],
  ) =>
    resolved.flatMap(({ name, tokens, styleTokens, styles, scheme }) => {
      const grounds: [string, string][] = styled(styles).map((ground) => [
        ground,
        ground === "window" ? (styleTokens?.window ?? "") : tokens.background,
      ]);
      return grounds.flatMap(([ground, value]) =>
        SHARES.flatMap(([which, shares]) => {
          const least = new Map<string, number>();
          for (const color of TAG_COLORS) {
            const ink = tokens[`tag-${color}`];
            const fill = srgb(
              mixOklab(labOfValue(value), labOfValue(ink), shares[scheme]),
            );
            for (const [what, ratio] of Object.entries(
              measure(ink, fill, tokens),
            ))
              least.set(what, Math.min(least.get(what) ?? ratio, ratio));
          }
          return [...least].map(([what, ratio]) => ({
            name: `${name} ${what}/${ground} ${which}`,
            ratio,
          }));
        }),
      );
    });
  const onLane = (_: string, fill: Rgb, tokens: Record<string, string>) => ({
    foreground: contrast(painted(tokens.foreground, fill), fill),
    "muted-foreground": contrast(
      painted(tokens["muted-foreground"], fill),
      fill,
    ),
  });

  it("keeps a column's name and count at 4.5:1 on its tinted lane, and a strip's under a drag", () => {
    const rows = lanes(onLane, (styles) => [
      ...(styles.includes(DEFAULT_STYLE) ? (["background"] as const) : []),
      ...(styles.includes("raymond") ? (["window"] as const) : []),
    ]);
    expect(rows.length).toBeGreaterThan(100);
    expect(failures("lane", rows, 4.5)).toEqual([]);
  });

  it("rings a strip under a drag at 3:1 in its colour, under the default style", () => {
    const rows = lanes((ink, fill) => ({
      ring: contrast(srgb(labOfValue(ink)), fill),
    }));
    expect(rows.length).toBeGreaterThan(50);
    expect(failures("lane-ring", rows, 3)).toEqual([]);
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
    const close = resolved.flatMap(({ name, tokens }) =>
      CHROMATIC.flatMap((x, i) =>
        CHROMATIC.slice(i + 1).flatMap((y) => {
          const [a, b] = [tag(tokens, x), tag(tokens, y)];
          const gap = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          return gap < 0.04 ? [`${name} ${x}/${y} ${gap.toFixed(3)}`] : [];
        }),
      ),
    );
    expect(close).toEqual([]);
  });
});
