import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  builtinThemes,
  resolvePalette,
  schemesOf,
  variantsOf,
} from "@orz/themes";
import { describe, expect, it } from "vitest";
import {
  contrast,
  type Lab,
  lab,
  lch,
  mix,
  oklab,
  scalar,
  THEME,
  token,
} from "./theme-colour.ts";

/** WCAG AA for normal-size text: a masthead's sections and its quiet words. */
const AA = 4.5;
/** WCAG's floor for a focus indicator against what it sits on. */
const UI = 3;

// Every palette of a theme, under every variant it offers, the accents
// included: a masthead is worked out of the primary, so each accent draws a
// bar of its own.
const PALETTES = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) =>
    variantsOf(theme).map(({ id }) => {
      // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
      const { tokens } = resolvePalette(theme, scheme, id)!;
      return { name: `${theme.id} ${scheme} ${id}`, scheme, tokens };
    }),
  ),
);

// theme.css with its comments out and its wrapping undone, so a rule reads
// as one line whatever the formatter makes of it.
const FLAT = THEME.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ")
  .replace(/\( /g, "(")
  .replace(/ \)/g, ")");
const ON = /@utility on-masthead \{([^}]*)\}/.exec(FLAT)?.[1] ?? "";
const BAND = String.raw`var\(--orz-masthead-band\)`;
const INK = String.raw`var\(--orz-masthead-band-foreground\)`;
const NUMBER = String.raw`([\d.]+)`;
const read = (where: string, pattern: string) => {
  const m = new RegExp(pattern).exec(where);
  return m ? m.slice(1).map(Number) : null;
};

// The bar's chroma cap and its words, and every share and step what stands
// on it takes, read off the tokens rather than transcribed, so retuning one
// without measuring again fails here.
const BAR =
  /^var\(--orz-masthead, oklch\(from var\(--orz-primary\) var\(--orz-masthead-l\) min\(c, ([\d.]+)\) h\)\)$/.exec(
    token("masthead"),
  );
const WORDS = /^var\(--orz-masthead-foreground, (oklch\([\d. ]+\))\)$/.exec(
  token("masthead-foreground"),
);
const QUIET = read(
  ON,
  `--orz-muted-foreground: color-mix\\(in oklab, ${INK} ${NUMBER}%, ${BAND}\\);`,
);
const MUTED = read(
  ON,
  `--orz-muted: oklch\\(from ${BAND} calc\\(l \\+ ${NUMBER}\\) c h\\);`,
);
const RING = read(
  ON,
  `--orz-ring: color-mix\\(in oklab, ${INK} ${NUMBER}%, ${BAND}\\);`,
);
const FIELD = read(
  ON,
  `--orz-color-field: oklch\\(from ${BAND} calc\\(l - ${NUMBER}\\) c h\\);`,
);
const STATUS = ["warning", "destructive", "success"].map(
  (name) =>
    [
      name,
      read(
        ON,
        `--orz-${name}: color-mix\\(in oklab, var\\(--orz-masthead-page-${name}\\) ${NUMBER}%, ${INK}\\);`,
      ),
    ] as const,
);
// A fallback avatar's fill and words, in avatar.css's rule for one on the bar.
const AVATAR_CSS = readFileSync(
  join(import.meta.dirname, "../src/css/avatar.css"),
  "utf8",
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ")
  .replace(/\( /g, "(")
  .replace(/ \)/g, ")");
const AVATAR = read(
  AVATAR_CSS,
  String.raw`\.orz-masthead :is\(\.orz-avatar-fallback, \.orz-avatar-group-count\) \{ --orz-muted: oklch\(from var\(--orz-masthead-band, var\(--orz-background\)\) calc\(l \+ ${NUMBER}\) calc\(c \* ${NUMBER}\) h\); --orz-muted-foreground: var\(--orz-masthead-band-foreground, var\(--orz-foreground\)\); \}`,
);

/** The bar theme.css works out of a palette's primary, on its side. */
function barOf(primary: string, scheme: string): Lab {
  const l = scalar(scheme === "dark" ? ".dark" : ":root", "masthead-l");
  const { c, h } = lch(oklab(primary));
  return lab(l, Math.min(c, Number(BAR?.[1])), h);
}

/** `oklch(from <colour> calc(l + step) calc(c * chroma) h)`. */
function shade(colour: Lab, step: number, chroma = 1): Lab {
  const { l, c, h } = lch(colour);
  return lab(l + step, c * chroma, h);
}

type Pair = [what: string, ink: Lab, ground: Lab];

/** Each pair below `floor` in any palette, named with the palette and its ratio. */
function below(
  floor: number,
  pairs: (palette: (typeof PALETTES)[number], bar: Lab) => Pair[],
): string[] {
  expect(PALETTES.length).toBeGreaterThan(0);
  return PALETTES.flatMap((palette) => {
    const bar = barOf(palette.tokens.primary, palette.scheme);
    return pairs(palette, bar).flatMap(([what, ink, ground]) => {
      const ratio = contrast(ink, ground);
      return ratio < floor
        ? [`${palette.name} ${what} ${ratio.toFixed(2)}:1`]
        : [];
    });
  });
}

const words = oklab(WORDS?.[1] ?? "");
const share = (found: number[] | null) => Number(found?.[0]) / 100;

describe("a masthead", () => {
  it("is worked out as this test works it out", () => {
    expect(BAR, token("masthead")).not.toBeNull();
    expect(WORDS, token("masthead-foreground")).not.toBeNull();
    expect(ON).not.toBe("");
    for (const found of [QUIET, MUTED, RING, FIELD, AVATAR]) {
      expect(found).not.toBeNull();
    }
    for (const [name, found] of STATUS) expect(found, name).not.toBeNull();
    // Each side sets its own lightness, so a light primary on a dark page
    // still draws a deep bar.
    expect(scalar(":root", "masthead-l")).toBeLessThan(0.5);
    expect(scalar(".dark", "masthead-l")).toBeLessThan(0.5);
  });

  it("holds the words on it, and the quiet ones, to AA in every palette", () => {
    expect(
      below(AA, (_, bar) => [
        ["words", words, bar],
        ["quiet", mix(words, bar, share(QUIET)), bar],
      ]),
    ).toEqual([]);
  });

  it("holds the quiet words to AA on its muted fill (UI-517)", () => {
    expect(
      below(AA, (_, bar) => [
        [
          "quiet on muted",
          mix(words, bar, share(QUIET)),
          shade(bar, Number(MUTED?.[0])),
        ],
      ]),
    ).toEqual([]);
  });

  it("holds a fallback avatar's words to AA on its fill (UI-517)", () => {
    const [step = Number.NaN, chroma = Number.NaN] = AVATAR ?? [];
    expect(
      below(AA, (_, bar) => [["avatar", words, shade(bar, step, chroma)]]),
    ).toEqual([]);
  });

  it("holds the status colours to AA on it (UI-512)", () => {
    expect(
      below(AA, ({ tokens }, bar) =>
        STATUS.map(([name, found]): Pair => {
          const page = tokens[name as keyof typeof tokens] as string;
          return [name, mix(oklab(page), words, share(found)), bar];
        }),
      ),
    ).toEqual([]);
  });

  it("holds its focus ring to 3:1 on the bar and on a field's well", () => {
    expect(
      below(UI, (_, bar) => {
        const ring = mix(words, bar, share(RING));
        return [
          ["ring on bar", ring, bar],
          ["ring on field", ring, shade(bar, -Number(FIELD?.[0]))],
        ];
      }),
    ).toEqual([]);
  });
});
