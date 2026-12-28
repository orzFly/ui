import { inksOf } from "@orz/themes";
import { render, screen } from "@testing-library/react";
import { FileTextIcon } from "lucide-react";
import { expect, it } from "vitest";
import { WCAG_MARK } from "../../../scripts/contrast.ts";
import { contrast, srgb } from "../../themes/src/rgb.ts";
import { laidOn, surfacesOf } from "../../themes/src/surfaces.ts";
import { labOfValue } from "../../themes/src/tag.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import { LinkChip } from "../src/components/link-chip.tsx";
import { partCascaded } from "./part-css.ts";

// With no line under its words, a plain chip's icon is the one shape that says it is a link, for a
// reader who cannot tell its colour from the text's. How faint it is drawn is read from the look.
it("draws a plain chip's icon at 3:1 in every palette, on whatever a text stands on", () => {
  render(
    <LinkChip href="#" icon={FileTextIcon}>
      notes
    </LinkChip>,
  );
  const icon = screen.getByRole("link").querySelector("svg") as Element;
  const opacity = partCascaded(icon, "opacity") ?? "1";
  const share = Number.parseFloat(opacity) / (opacity.endsWith("%") ? 100 : 1);
  const short = resolvedPalettes.flatMap(({ name, tokens, scheme }) => {
    const surfaces = surfacesOf(tokens, scheme);
    const ink = labOfValue(inksOf(tokens, scheme)["primary-ink"]);
    return (["paper", "block", "groove", "shell", "float"] as const)
      .map((on) => ({
        where: `${name} on ${on}`,
        ratio: contrast(
          srgb(laidOn(surfaces[on], ink, share)),
          srgb(surfaces[on]),
        ),
      }))
      .filter(({ ratio }) => ratio < WCAG_MARK)
      .map(({ where, ratio }) => `${where} ${ratio.toFixed(2)}`);
  });
  expect(short).toEqual([]);
});
