import { describe, expect, it } from "vitest";
import { grayOf } from "../src/color.ts";
import { catppuccin, resolvePalette, variantsOf } from "../src/index.ts";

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
      t?.foreground,
      t?.primary,
    ];
    expect(pick(tokens("light"), "card")).toEqual([
      "#eff1f5",
      "#4c4f69",
      "#8839ef",
    ]);
    expect(pick(tokens("dark"), "sidebar")).toEqual([
      "#1e1e2e",
      "#cdd6f4",
      "#cba6f7",
    ]);
    expect(pick(tokens("dark", "frappe"), "sidebar")).toEqual([
      "#303446",
      "#c6d0f5",
      "#ca9ee6",
    ]);
    expect(pick(tokens("dark", "macchiato"), "sidebar")).toEqual([
      "#24273a",
      "#cad3f5",
      "#c6a0f6",
    ]);
    expect(resolvePalette(catppuccin, "dark", "macchiato")?.syntax).toBe(
      "catppuccin-macchiato",
    );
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
      for (const name of [
        base,
        "foreground",
        "muted-foreground",
        "input",
      ] as const) {
        expect(gray?.tokens[name], `${variant} ${name}`).toBe(
          grayOf(coloured?.tokens[name] ?? ""),
        );
      }
      // Mixed from greys, the layers have no hue either.
      for (const name of ["background", "accent"] as const)
        expect(gray?.tokens[name], `${variant} ${name}`).toMatch(/ 0 0\)$/);
      for (const name of [
        "primary",
        "destructive",
        "ring",
        "chart-5",
      ] as const) {
        expect(gray?.tokens[name], name).toBe(coloured?.tokens[name]);
      }
      expect(gray?.terminal["ansi-red"]).toBe(coloured?.terminal["ansi-red"]);
      expect(gray?.terminal["ansi-black"]).toBe(
        grayOf(coloured?.terminal["ansi-black"] ?? ""),
      );
    }
  });
});
