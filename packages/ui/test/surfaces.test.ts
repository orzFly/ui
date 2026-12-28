import {
  AMOLED_VARIANT,
  builtinThemes,
  type ColorScheme,
  resolvePalette,
  schemesOf,
  type Tokens,
} from "@orz/themes";
import { describe, expect, it } from "vitest";
import { srgb } from "../../themes/src/rgb.ts";
import {
  CHANGE_TINT,
  LINK_LAYERS,
  LINK_TONES,
  linkGround,
  surfacesOf,
  tintedGroove,
} from "../../themes/src/surfaces.ts";
import {
  type Lab,
  lab,
  lch,
  mix,
  oklab,
  over,
  read,
  scalar,
  THEME,
} from "./theme-colour.ts";

/** A colour as CSS works it out, its alpha beside it. */
type Colour = { lab: Lab; alpha: number };

/** The text between the brackets that open at `from`. */
function inside(text: string, from: number): string {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return text.slice(from + 1, i);
  }
  throw new Error(`unclosed: ${text}`);
}

const split = (args: string) =>
  args.split(/,(?![^(]*\))/).map((part) => part.trim());

/** What an `@layer orz.tokens` rule of theme.css sets for a side, dark's own over light's. */
function declared(name: string, scheme: ColorScheme): string {
  const all = [
    ...THEME.matchAll(new RegExp(`\\n    --orz-${name}:\\s*([^;]+);`, "g")),
  ].map((m) => m[1].replace(/\s+/g, " ").trim());
  // The light depth block comes first, .dark's after it.
  const value = scheme === "dark" ? all.at(-1) : all[0];
  if (value === undefined) throw new Error(`theme.css sets no --orz-${name}`);
  return value;
}

/** `value`, worked out over a palette as a browser does. */
function drawn(value: string, tokens: Tokens, scheme: ColorScheme): Colour {
  if (value === "transparent") return { lab: [0, 0, 0], alpha: 0 };
  const variable = /^var\(--orz-([\w-]+)\)$/.exec(value)?.[1];
  if (variable !== undefined)
    return variable in tokens
      ? { lab: oklab(tokens[variable as keyof Tokens]), alpha: 1 }
      : drawn(declared(variable, scheme), tokens, scheme);
  const relative =
    /^oklch\( ?from (var\([^)]*\)) (l|calc\(l \* [\d.]+\)) (c|calc\(c \* [\d.]+\)) h ?\)$/.exec(
      value,
    );
  if (relative) {
    const { l, c, h } = lch(drawn(relative[1], tokens, scheme).lab);
    const times = (part: string) => Number(/[\d.]+/.exec(part)?.[0] ?? 1);
    return {
      lab: lab(l * times(relative[2]), c * times(relative[3]), h),
      alpha: 1,
    };
  }
  if (!value.startsWith("color-mix(")) throw new Error(`unread: ${value}`);
  const [space, ...parts] = split(inside(value, value.indexOf("(")));
  expect(space).toBe("in oklab");
  const [a, b] = parts.map((part) => {
    const share = / ([\d.]+)%$/.exec(part);
    return {
      share: share && Number(share[1]) / 100,
      colour: drawn(part.replace(/ [\d.]+%$/, ""), tokens, scheme),
    };
  });
  const t = a.share ?? 1 - (b.share ?? 0.5);
  const alpha = a.colour.alpha * t + b.colour.alpha * (1 - t);
  // Mixed with nothing, a colour stays itself and only thins.
  if (b.colour.alpha === 0) return { lab: a.colour.lab, alpha };
  return { lab: mix(a.colour.lab, b.colour.lab, t), alpha };
}

const SIDES = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) =>
    [undefined, ...(scheme === "dark" ? [AMOLED_VARIANT] : [])].map(
      (variant) => ({
        name: `${theme.id} ${scheme} ${variant ?? ""}`,
        scheme,
        // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
        tokens: resolvePalette(theme, scheme, variant)!.tokens,
      }),
    ),
  ),
);

const off = (x: Lab, y: Lab) => {
  const b = srgb(y);
  return Math.max(...srgb(x).map((v, i) => Math.abs(v - b[i])));
};

// @orz/themes steps its words until they read on these surfaces, which only
// theme.css draws: each share it mixes by is theme.css's own.
describe("the surfaces the themes' words are held to", () => {
  it("are theme.css's", () => {
    for (const { name, scheme, tokens } of SIDES) {
      const on = surfacesOf(tokens, scheme);
      for (const [surface, value] of [
        ["shell", "var(--orz-sidebar)"],
        ["paper", "var(--orz-background)"],
        ["groove", "var(--orz-color-groove)"],
        ["block", "var(--orz-card)"],
        ["raised", "var(--orz-color-raised)"],
        ["float", "var(--orz-popover)"],
        ["field", "var(--orz-color-field)"],
        ["hover", "var(--orz-color-card-hover)"],
        ["chosen", "var(--orz-color-chosen)"],
      ] as const)
        expect(
          off(drawn(value, tokens, scheme).lab, on[surface]),
          `${name} ${surface}`,
        ).toBeLessThanOrEqual(1);
      // Laid thin, which a browser blends in sRGB.
      const highlight = drawn("var(--orz-color-highlight)", tokens, scheme);
      expect(
        off(over(highlight.lab, highlight.alpha, on.float), on.lit),
        `${name} lit`,
      ).toBeLessThanOrEqual(1);
    }
  });

  it("lie under a link as theme.css lays its tones on them", () => {
    const names = { pointed: "color-tone-2", held: "color-tone-3" } as const;
    for (const { name, scheme, tokens } of SIDES) {
      const on = surfacesOf(tokens, scheme);
      for (const tone of ["pointed", "held"] as const) {
        const laid = drawn(`var(--orz-${names[tone]})`, tokens, scheme);
        expect(laid.alpha).toBeCloseTo(LINK_TONES[tone], 5);
        for (const layer of LINK_LAYERS)
          expect(
            off(
              over(laid.lab, laid.alpha, on[layer]),
              linkGround(on, layer, tokens, tone),
            ),
            `${name} ${layer} ${tone}`,
          ).toBeLessThanOrEqual(1);
      }
    }
  });

  it("tint a diff's changed lines and words as theme.css has it", () => {
    for (const [scheme, root] of [
      ["light", ":root"],
      ["dark", ".dark"],
    ] as const)
      expect(CHANGE_TINT[scheme]).toEqual({
        line: scalar(root, "diff-line-l"),
        word: scalar(root, "diff-word-l"),
        share: scalar(root, "share-diff-word"),
      });
  });

  it("count a tinted groove as groove-tint mixes it", () => {
    const [light, dark] = [
      ...read("../src/css/shared/groove.css").matchAll(
        /--orz-groove-tint:\s*([^;]+);/g,
      ),
    ].map((m) =>
      m[1]
        .replace(/\s+/g, " ")
        // The share where the part asks for none of its own.
        .replace(/var\(--orz-groove-share, ([\d.]+%)\)/, "$1"),
    );
    for (const { name, scheme, tokens } of SIDES)
      for (const colour of ["destructive", "tag-yellow"] as const) {
        const value = (scheme === "dark" ? dark : light).replaceAll(
          "--orz-intent",
          `--orz-${colour}`,
        );
        expect(
          off(
            drawn(value, tokens, scheme).lab,
            tintedGroove(oklab(tokens[colour]), oklab(tokens.muted), scheme),
          ),
          `${name} ${colour}`,
        ).toBeLessThanOrEqual(1);
      }
  });
});
