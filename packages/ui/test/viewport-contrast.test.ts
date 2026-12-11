import {
  builtinThemes,
  DEFAULT_STYLE,
  resolvePalette,
  schemesOf,
  stylesOf,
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

/** WCAG AA for normal-size text: a banner's sections and its quiet words. */
const AA = 4.5;

// Every palette of a theme the default style draws, under every variant it
// offers, the accents included: the frame round the window is worked out of
// the primary, so each accent draws a frame of its own. raymond's frame is
// its face, and the banner on it a rebar band in the page's own colours.
const PALETTES = builtinThemes
  .filter((theme) => stylesOf(theme).includes(DEFAULT_STYLE))
  .flatMap((theme) =>
    schemesOf(theme).flatMap((scheme) =>
      variantsOf(theme).map(({ id }) => {
        // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
        const { tokens } = resolvePalette(theme, scheme, id)!;
        return { name: `${theme.id} ${scheme} ${id}`, scheme, tokens };
      }),
    ),
  );

// The frame's chroma cap and its words, read off the tokens rather than
// transcribed, so retuning either without measuring again fails here.
const FRAME =
  /^var\(--viewport, oklch\(from var\(--primary\) var\(--viewport-l\) min\(c, ([\d.]+)\) h\)\)$/.exec(
    token("viewport"),
  );
const WORDS = /^var\(--viewport-foreground, (oklch\([\d. ]+\))\)$/.exec(
  token("viewport-foreground"),
);
// How much of the words the quiet words keep, in `on-viewport`.
const QUIET =
  /--muted-foreground: color-mix\(\s*in oklab,\s*var\(--viewport-band-foreground\) ([\d.]+)%,\s*var\(--viewport-band\)\s*\);/.exec(
    THEME,
  );

/** The frame theme.css works out of a palette's primary, on its side. */
function frameOf(primary: string, scheme: string): Lab {
  const l = scalar(scheme === "dark" ? ".dark" : ":root", "viewport-l");
  const { c, h } = lch(oklab(primary));
  return lab(l, Math.min(c, Number(FRAME?.[1])), h);
}

describe("the viewport's frame", () => {
  it("is worked out as this test works it out", () => {
    expect(FRAME, token("viewport")).not.toBeNull();
    expect(WORDS, token("viewport-foreground")).not.toBeNull();
    expect(QUIET).not.toBeNull();
    // Each side sets its own lightness, so a light primary on a dark page
    // still draws a deep frame.
    expect(scalar(":root", "viewport-l")).toBeLessThan(0.5);
    expect(scalar(".dark", "viewport-l")).toBeLessThan(0.5);
  });

  it("holds the words on it, and the quiet ones, to AA in every palette", () => {
    expect(PALETTES.length).toBeGreaterThan(0);
    const words = oklab(WORDS?.[1] ?? "");
    const share = Number(QUIET?.[1]) / 100;
    const below = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const frame = frameOf(tokens.primary, scheme);
      return [
        ["words", words],
        ["quiet", mix(words, frame, share)],
      ].flatMap(([what, ink]) => {
        const ratio = contrast(ink as Lab, frame);
        return ratio < AA ? [`${name} ${what} ${ratio.toFixed(2)}:1`] : [];
      });
    });
    expect(below).toEqual([]);
  });
});
