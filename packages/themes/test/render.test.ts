import { describe, expect, it } from "vitest";
import {
  builtinThemes,
  defaultTheme,
  GROUND_NAMES,
  groundOf,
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
import { labOfLch, labOfValue } from "../src/tag.ts";
import { terminal, tokens } from "./fixtures.ts";

describe("renderDeclarations", () => {
  it("leads with color-scheme, then every UI token in TOKEN_NAMES order, then the ground and the inks", () => {
    const text = renderDeclarations(
      tokens(0.5, { background: "oklch(0.1 0.02 80)" }),
      "dark",
    );
    const names = [...text.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);
    expect(text.startsWith("color-scheme: dark; --orz-diff-addition: ")).toBe(
      true,
    );
    expect(names).toEqual(
      [...TOKEN_NAMES, ...GROUND_NAMES, ...INK_NAMES].map((n) => `--orz-${n}`),
    );
    expect(text).toContain("--orz-background: oklch(0.1 0.02 80);");
    expect(text).toContain("--orz-ground-c: 0.02; --orz-ground-h: 80;");
    expect(text).not.toMatch(/[{}]|terminal|ansi/);
    expect(text.endsWith(";")).toBe(true);
  });
});

describe("groundOf", () => {
  it("reads an oklch() page as written", () => {
    expect(groundOf({ background: "oklch(0.965 0.036 92)" })).toEqual({
      "ground-c": "0.036",
      "ground-h": "92",
    });
    expect(groundOf({ background: "oklch(96.5% 0.036 92deg / 90%)" })).toEqual({
      "ground-c": "0.036",
      "ground-h": "92",
    });
  });

  it("works a hex page out in OKLCh", () => {
    // Warm Ink's cream page.
    expect(groundOf({ background: "#f3efe8" })).toEqual({
      "ground-c": "0.0103",
      "ground-h": "81.8",
    });
    expect(groundOf({ background: "#FFF8FB" })).toEqual(
      groundOf({ background: "#fff8fb" }),
    );
  });

  it("leaves a key the card's own hue on a page with none, or one it cannot read", () => {
    const unset = { "ground-c": "initial", "ground-h": "initial" };
    expect(groundOf({ background: "oklch(0 0 0)" })).toEqual(unset);
    expect(groundOf({ background: "#f1f1f1" })).toEqual(unset);
    expect(groundOf({ background: "rgb(240 240 230)" })).toEqual(unset);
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
      "destructive-ink": dark.destructive,
      "success-ink": dark.success,
      "warning-ink": dark.warning,
      "ink-bound": "0.94",
    });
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
