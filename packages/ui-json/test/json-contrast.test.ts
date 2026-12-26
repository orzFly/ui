// The inks of a document's values on what a row lies on, in every palette: a tag's colour with the
// share of the page's ink json-view.css gives it, worked out here as a browser does.

import { describe, expect, it } from "vitest";
import {
  builtinThemes,
  resolvePalette,
  schemesOf,
  variantsOf,
} from "../../themes/src/index.ts";
import { inksOf } from "../../themes/src/inks.ts";
import { contrast, srgb } from "../../themes/src/rgb.ts";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { labOfValue, mixOklab } from "../../themes/src/tag.ts";
import { compiledFile } from "../../ui/test/part-css.ts";

const AA = 4.5;

const LOOK = compiledFile("json-view.css");
/** The shares the look gives, in the order it writes them: at rest, on dark, on a dark selection. */
const REST = Number(/var\(--orz-json-share, (\d+)%\)/.exec(LOOK)?.[1]);
const [DARK, PICKED] = [...LOOK.matchAll(/--orz-json-share: (\d+)%/g)].map(
  ([, share]) => Number(share),
);

const palettes = builtinThemes.flatMap((theme) =>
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

describe("a value's ink", () => {
  it("holds 4.5:1 on a row at rest, lit and selected, and in a menu's float", () => {
    expect([REST, DARK, PICKED].every((share) => share > 0)).toBe(true);
    const rows = palettes.flatMap(({ name, scheme, tokens }) => {
      const on = surfacesOf(tokens, scheme);
      const ink = labOfValue(tokens.foreground);
      const share = scheme === "dark" ? DARK : REST;
      return (["teal", "blue", "purple"] as const).flatMap((tag) =>
        (["block", "hover", "chosen", "float"] as const).map((ground) => {
          const own = labOfValue(tokens[`tag-${tag}`]);
          const given =
            ground === "chosen" && scheme === "dark" ? PICKED : share;
          return {
            name: `${name} ${tag} ${ground}`,
            ratio: contrast(
              srgb(mixOklab(own, ink, (given ?? 0) / 100)),
              srgb(on[ground]),
            ),
          };
        }),
      );
    });
    expect(rows.length).toBeGreaterThan(500);
    expect(
      rows
        .filter(({ ratio }) => ratio < AA)
        .map(({ name, ratio }) => `${name} ${ratio.toFixed(2)}`),
    ).toEqual([]);
  });

  it("holds a warning's words to 4.5:1 on the strip's tint", () => {
    const share = Number(
      /var\(--orz-warning\) (\d+)%,\s*var\(--orz-background\)/.exec(LOOK)?.[1],
    );
    expect(share).toBeGreaterThan(0);
    for (const { name, scheme, tokens } of palettes) {
      const strip = mixOklab(
        surfacesOf(tokens, scheme).block,
        labOfValue(tokens.warning),
        share / 100,
      );
      const ink = labOfValue(inksOf(tokens, scheme)["warning-ink"]);
      expect(contrast(srgb(ink), srgb(strip)), name).toBeGreaterThanOrEqual(AA);
    }
  });
});
