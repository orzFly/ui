// @vitest-environment node
// The number a comparison's label marks as changed, on the mark's own fill over every face the label
// is a key with: on a card, and in the viewer, a float, whose keys stand a step lighter on dark.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { surfacesOf } from "../../../themes/src/surfaces.ts";
import { resolvedPalettes } from "../../../themes/test/palettes.ts";
import {
  contrast,
  lab,
  lch,
  mix,
  oklab,
  over,
} from "../../../ui/test/theme-colour.ts";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8").replace(/\s+/g, " ");

it("reads at 4.5:1 in every palette, at rest and under the pointer", () => {
  const css = read("../../src/css/media-compare.css");
  const light = Number(
    /var\(--orz-compare-mark\) (\d+)%, transparent/.exec(css)?.[1],
  );
  const [, down, dark] = (
    /oklch\(from var\(--orz-compare-mark\) calc\(l \* ([\d.]+)\) c h\) (\d+)%, transparent/.exec(
      css,
    ) ?? []
  ).map(Number);
  const float = read("../../../ui/src/css/shared/float-ground.css");
  const steps = [
    /raised: color-mix\([^%]*?(\d+)%/,
    /raised-hover: color-mix\([^%]*?(\d+)%/,
  ].map((share) => Number(share.exec(float)?.[1]) / 100);
  expect([light, down, dark, ...steps].some(Number.isNaN)).toBe(false);
  const short = resolvedPalettes.flatMap(({ name, tokens, scheme }) => {
    const words = oklab(tokens.foreground);
    const popover = oklab(tokens.popover);
    const faces = [
      surfacesOf(tokens, scheme).raised,
      popover,
      ...(scheme === "dark" ? steps.map((s) => mix(words, popover, s)) : []),
    ];
    return (["diff-deletion", "diff-addition"] as const).flatMap((side) => {
      const { l, c, h } = lch(oklab(tokens[side]));
      const [mark, share] =
        scheme === "dark"
          ? [lab(l * (down ?? 1), c, h), dark ?? 0]
          : [oklab(tokens[side]), light];
      return faces
        .map((face) => contrast(words, over(mark, share / 100, face)))
        .filter((ratio) => ratio < 4.5)
        .map((ratio) => `${name} ${side} ${ratio.toFixed(2)}`);
    });
  });
  expect(short).toEqual([]);
});
