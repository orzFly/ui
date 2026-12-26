import { describe, expect, it } from "vitest";
import { grayOf } from "../src/color.ts";
import { catppuccin, resolvePalette, variantsOf } from "../src/index.ts";
import { labOfValue, lchOf } from "../src/tag.ts";

const tokens = (scheme: "light" | "dark", variant?: string) =>
  resolvePalette(catppuccin, scheme, variant)?.tokens;

describe("catppuccin", () => {
  it("offers the three dark flavours, each again in grey, then AMOLED", () => {
    expect(variantsOf(catppuccin)).toEqual([
      { id: "default", label: "Mocha" },
      { id: "frappe", label: "Frappé" },
      { id: "macchiato", label: "Macchiato" },
      { id: "mocha-gray", label: "Mocha (Gray)" },
      { id: "frappe-gray", label: "Frappé (Gray)" },
      { id: "macchiato-gray", label: "Macchiato (Gray)" },
      { id: "amoled", label: "AMOLED" },
    ]);
  });

  it("paints the published colours", () => {
    // Base, Text and Mauve, from palette.json: Base is a light side's cards and
    // a dark side's shell.
    const pick = (t: ReturnType<typeof tokens>, base: "card" | "sidebar") => [
      t?.[base],
      t?.primary,
    ];
    expect(pick(tokens("light"), "card")).toEqual(["#eff1f5", "#8839ef"]);
    expect(pick(tokens("dark"), "sidebar")).toEqual(["#1e1e2e", "#cba6f7"]);
    expect(pick(tokens("dark", "frappe"), "sidebar")).toEqual([
      "#303446",
      "#ca9ee6",
    ]);
    expect(pick(tokens("dark", "macchiato"), "sidebar")).toEqual([
      "#24273a",
      "#c6a0f6",
    ]);
    expect(resolvePalette(catppuccin, "dark", "macchiato")?.syntax).toBe(
      "catppuccin-macchiato",
    );
  });

  it("steps the text of a flavour it falls short in, in its own hue", () => {
    expect(tokens("dark")?.foreground).toBe("#cdd6f4");
    for (const [scheme, variant, text] of [
      ["light", "default", "#4c4f69"],
      ["dark", "frappe", "#c6d0f5"],
      ["dark", "macchiato", "#cad3f5"],
    ] as const) {
      const [l, , hue] = lchOf(
        labOfValue(tokens(scheme, variant)?.foreground ?? ""),
      );
      const [from, , published] = lchOf(labOfValue(text));
      expect(scheme === "light" ? from - l : l - from, variant).toBeGreaterThan(
        0,
      );
      expect(Math.abs(hue - published), variant).toBeLessThan(0.01);
    }
  });

  it("keeps Latte on the light side, grey under every Gray variant", () => {
    for (const variant of ["frappe", "macchiato", "amoled"]) {
      expect(tokens("light", variant), variant).toEqual(tokens("light"));
    }
    for (const variant of ["mocha-gray", "frappe-gray", "macchiato-gray"]) {
      expect(tokens("light", variant), variant).toEqual(
        tokens("light", "mocha-gray"),
      );
    }
  });

  it("greys the background and text colours only", () => {
    for (const [scheme, variant, plain, base] of [
      ["light", "mocha-gray", "default", "card"],
      ["dark", "mocha-gray", "default", "sidebar"],
      ["dark", "frappe-gray", "frappe", "sidebar"],
    ] as const) {
      const gray = resolvePalette(catppuccin, scheme, variant);
      const coloured = resolvePalette(catppuccin, scheme, plain);
      for (const name of [base, "input"] as const) {
        expect(gray?.tokens[name], `${variant} ${name}`).toBe(
          grayOf(coloured?.tokens[name] ?? ""),
        );
      }
      // Each is stepped on its own layers, grey or coloured.
      for (const name of ["foreground", "muted-foreground"] as const) {
        const [l, chroma] = lchOf(labOfValue(gray?.tokens[name] ?? ""));
        const [want] = lchOf(labOfValue(coloured?.tokens[name] ?? ""));
        expect(chroma, `${variant} ${name}`).toBeLessThan(0.001);
        expect(Math.abs(l - want), `${variant} ${name}`).toBeLessThan(0.011);
      }
      // Mixed from greys, the layers have no hue either.
      for (const name of ["background", "accent"] as const)
        expect(gray?.tokens[name], `${variant} ${name}`).toMatch(/ 0 0\)$/);
      for (const name of ["primary", "destructive", "ring"] as const) {
        expect(gray?.tokens[name], name).toBe(coloured?.tokens[name]);
      }
      // A series keeps its colour, stepped on the same layers.
      const series = ["chart-1", "chart-5"] as const;
      for (const name of series) {
        const [l, chroma, hue] = lchOf(labOfValue(gray?.tokens[name] ?? ""));
        const want = lchOf(labOfValue(coloured?.tokens[name] ?? ""));
        expect(Math.abs(l - want[0]), `${variant} ${name}`).toBeLessThan(0.011);
        expect(chroma, `${variant} ${name}`).toBeCloseTo(want[1], 2);
        expect(hue, `${variant} ${name}`).toBeCloseTo(want[2], 0);
      }
      expect(gray?.terminal["ansi-red"]).toBe(coloured?.terminal["ansi-red"]);
      expect(gray?.terminal["ansi-black"]).toBe(
        grayOf(coloured?.terminal["ansi-black"] ?? ""),
      );
    }
  });
});
