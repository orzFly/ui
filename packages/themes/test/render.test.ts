import { describe, expect, it } from "vitest";
import {
  builtinThemes,
  defaultTheme,
  INK_NAMES,
  inksOf,
  renderDeclarations,
  renderPageAnsiDeclarations,
  renderTerminalDeclarations,
  resolvePalette,
  schemesOf,
  TERMINAL_TOKEN_NAMES,
  TOKEN_NAMES,
  variantsOf,
} from "../src/index.ts";
import { BOUND_CHROMA } from "../src/inks.ts";
import { contrast, srgb } from "../src/rgb.ts";
import { FIVE_SERIES } from "../src/series.ts";
import { labOfLch, labOfValue } from "../src/tag.ts";
import { terminal, tokens } from "./fixtures.ts";

describe("renderDeclarations", () => {
  it("leads with color-scheme, then every UI token in TOKEN_NAMES order, then the inks", () => {
    const text = renderDeclarations(
      tokens(0.5, { background: "oklch(0.1 0.02 80)" }),
      "dark",
    );
    const names = [...text.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);
    expect(text.startsWith("color-scheme: dark; --orz-diff-addition: ")).toBe(
      true,
    );
    expect(names).toEqual(
      [...TOKEN_NAMES, ...INK_NAMES].map((n) => `--orz-${n}`),
    );
    expect(text).toContain("--orz-background: oklch(0.1 0.02 80);");
    expect(text).not.toMatch(/[{}]|terminal|ansi/);
    expect(text.endsWith(";")).toBe(true);
  });
});

describe("inksOf", () => {
  const dark = resolvePalette(defaultTheme, "dark")?.tokens ?? tokens(0.5);

  it("steps a status and the raised quiet words until they read, hue and all", () => {
    const inks = inksOf(dark, "dark");
    // The red a dark button is filled with is 3.76:1 on a menu.
    expect(dark.destructive).toBe("oklch(0.7 0.17 22)");
    expect(inks["destructive-ink"]).toMatch(/^oklch\(0\.75 [\d.]+ 22\)$/);
    expect(inks["muted-foreground-raised"]).toBe("oklch(0.775 0.01 286)");
    expect(renderDeclarations(dark, "dark")).toContain(
      `--orz-destructive-ink: ${inks["destructive-ink"]};`,
    );
  });

  it("leaves a colour that reads as it is", () => {
    const light = resolvePalette(defaultTheme, "light")?.tokens ?? tokens(0.5);
    const inks = inksOf(light, "light");
    expect(inks["muted-foreground-raised"]).toBe(light["muted-foreground"]);
    expect(inks["success-ink"]).toBe(light.success);
  });

  it("gives the tokens themselves where one is in a form it cannot read", () => {
    expect(inksOf({ ...dark, popover: "rgb(60 60 63)" }, "dark")).toEqual({
      "muted-foreground-raised": dark["muted-foreground"],
      "primary-ink": dark.primary,
      "primary-ink-raised": dark.primary,
      "destructive-ink": dark.destructive,
      "success-ink": dark.success,
      "warning-ink": dark.warning,
      "diff-addition-ink": dark["diff-addition"],
      "diff-deletion-ink": dark["diff-deletion"],
      "control-edge": dark.input,
      "chart-selection": dark.selection,
      "ink-bound": "0.94",
      "chart-1-written": dark["chart-1"],
      "chart-2-written": dark["chart-2"],
      "chart-3-written": dark["chart-3"],
      "chart-4-written": dark["chart-4"],
      "chart-5-written": dark["chart-5"],
      "chart-tint-ink": dark.foreground,
      "chart-tint-quiet": dark["muted-foreground"],
      "chart-tint-count": dark["muted-foreground"],
    });
  });

  it("steps a diff's two colours, one it cannot read costing the others nothing", () => {
    const inks = inksOf(dark, "dark");
    // The red reads at 3.69:1 on a card, the green well over.
    expect(inks["diff-addition-ink"]).toBe(dark["diff-addition"]);
    expect(inks["diff-deletion-ink"]).toMatch(/^oklch\(0\.7\d* /);
    const unread = { ...dark, "diff-deletion": "rgb(255 46 63)" };
    expect(inksOf(unread, "dark")).toEqual({
      ...inks,
      "diff-addition-ink": dark["diff-addition"],
      "diff-deletion-ink": "rgb(255 46 63)",
    });
  });

  it("steps a box's edge off its field's, one laid thin costing the others nothing", () => {
    const inks = inksOf(dark, "dark");
    // 2.55:1 on a card, 2.04:1 on a menu.
    expect(dark.input).toBe("oklch(0.53 0.004 286)");
    expect(inks["control-edge"]).toBe("oklch(0.63 0.004 286)");
    const thin = "oklch(1 0 0 / 15%)";
    expect(inksOf({ ...dark, input: thin }, "dark")).toEqual({
      ...inks,
      "control-edge": thin,
    });
  });

  it("lays the selection under a chart as thick as leaves its series 3:1, all of it where it may", () => {
    // Its nearest series stands 3:1 off it as it is.
    const inks = inksOf(dark, "dark");
    expect(inks["chart-selection"]).toBe(dark.selection);
    const light = resolvePalette(defaultTheme, "light")?.tokens ?? tokens(0.5);
    const least = (ground: string) =>
      Math.min(
        ...FIVE_SERIES.map((name) =>
          contrast(srgb(labOfValue(light[name])), srgb(labOfValue(ground))),
        ),
      );
    expect(least(light.selection)).toBeLessThan(3);
    const thinner = least(inksOf(light, "light")["chart-selection"]);
    expect(thinner).toBeGreaterThanOrEqual(3);
    expect(thinner).toBeLessThan(3.05);
    // A series none of it leaves 3:1 has the card alone, and one it cannot read the selection.
    const pale = { ...light, "chart-2": light.border };
    expect(inksOf(pale, "light")["chart-selection"]).toBe(light.card);
    const unread = "rgb(47 111 208)";
    expect(
      inksOf({ ...light, "chart-1": unread }, "light")["chart-selection"],
    ).toBe(light.selection);
  });

  it("bounds the lightness of a colour of any hue to where it reads on a card", () => {
    for (const theme of builtinThemes)
      for (const scheme of schemesOf(theme))
        for (const { id } of variantsOf(theme)) {
          const at = resolvePalette(theme, scheme, id)?.tokens;
          if (at === undefined) continue;
          const bound = Number(inksOf(at, scheme)["ink-bound"]);
          const card = srgb(labOfValue(at.card));
          const least = (l: number) =>
            Math.min(
              ...Array.from({ length: 36 }, (_, i) =>
                contrast(
                  srgb(labOfLch([l, BOUND_CHROMA[scheme], i * 10])),
                  card,
                ),
              ),
            );
          const name = `${theme.id} ${scheme} ${id} ${bound}`;
          expect(least(bound), name).toBeGreaterThanOrEqual(4.5);
          // And not much further: a card lit or washed takes a little of the ratio.
          expect(least(bound), name).toBeLessThan(6);
        }
  });
});

describe("renderTerminalDeclarations", () => {
  it("writes the 20 terminal tokens in TERMINAL_TOKEN_NAMES order", () => {
    const text = renderTerminalDeclarations(
      terminal("#123456", { "ansi-bright-white": "#ffffff" }),
    );
    const names = [...text.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);
    expect(names).toEqual(TERMINAL_TOKEN_NAMES.map((n) => `--orz-${n}`));
    expect(text.startsWith("--orz-terminal-background: #123456;")).toBe(true);
    expect(text.endsWith("--orz-ansi-bright-white: #ffffff;")).toBe(true);
  });
});

describe("renderPageAnsiDeclarations", () => {
  it("writes the sixteen alone, under names of their own", () => {
    const text = renderPageAnsiDeclarations(
      terminal("#123456", { "ansi-red": "#cc0000" }),
    );
    const names = [...text.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);
    expect(names).toHaveLength(16);
    expect(names[0]).toBe("--orz-page-ansi-black");
    expect(text).toContain("--orz-page-ansi-red: #cc0000;");
  });
});
