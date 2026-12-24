import { describe, expect, it } from "vitest";
import { amoled } from "../src/index.ts";
import { contrast, rgbOf } from "../src/rgb.ts";
import { terminal, tokens } from "./fixtures.ts";

const palette = {
  tokens: tokens(0.95, {
    background: "oklch(0.2 0.02 260)",
    card: "oklch(0.25 0.02 260)",
    popover: "oklch(0.25 0.02 260)",
    secondary: "oklch(0.3 0.03 250)",
    muted: "oklch(0.3 0.03 250)",
    accent: "oklch(0.35 0.09 262)",
    sidebar: "oklch(0.18 0.02 260)",
    "sidebar-accent": "oklch(0.3 0.03 250)",
    border: "oklch(1 0 0 / 10%)",
    input: "oklch(1 0 0 / 15%)",
    "sidebar-border": "oklch(0.32 0.02 255)",
    "diff-addition": "#07c480",
  }),
  terminal: terminal("#ff00ff", { "terminal-background": "#1a1b26" }),
};

describe("amoled", () => {
  const variant = amoled(palette);

  it("takes the background to black, on screen and in the terminal", () => {
    expect(variant.label).toBe("AMOLED");
    expect(variant.tokens?.background).toBe("oklch(0 0 0)");
    expect(variant.terminal).toEqual({ "terminal-background": "#000000" });
  });

  it("takes a sidebar and a groove under the page to black with it", () => {
    expect(variant.tokens?.sidebar).toBe("oklch(0 0 0)");
    const grooved = amoled({
      ...palette,
      tokens: { ...palette.tokens, muted: "oklch(0.19 0.02 260)" },
    }).tokens;
    expect(grooved?.muted).toBe("oklch(0 0 0)");
  });

  it("lifts what stands on the page, its fills, highlights and opaque borders to keep their contrast with the ground they are on", () => {
    const original = palette.tokens;
    const black = rgbOf("oklch(0 0 0)");
    // The sidebar sits below the page, so it went to black with it.
    for (const [name, on] of [
      ["card", "background"],
      ["popover", "background"],
      ["secondary", "background"],
      ["muted", "background"],
      ["accent", "background"],
      ["sidebar-accent", "sidebar"],
      ["sidebar-border", "sidebar"],
      ["selection", "background"],
    ] as const) {
      const lifted = variant.tokens?.[name] ?? "";
      expect(lifted.split(" ").slice(1), name).toEqual(
        original[name].split(" ").slice(1),
      );
      expect(contrast(rgbOf(lifted), black), name).toBeCloseTo(
        contrast(rgbOf(original[name]), rgbOf(original[on])),
        1,
      );
    }
    expect(variant.tokens?.accent).toBe("oklch(0.312 0.09 262)");
  });

  it("keeps a sidebar's highlight at least as clear as it was on the page", () => {
    // A sidebar above the page stays above black, so its own contrast alone
    // would dim its highlight.
    const lighter = amoled({
      ...palette,
      tokens: { ...palette.tokens, sidebar: "oklch(0.24 0.02 260)" },
    }).tokens;
    const lifted = rgbOf(lighter?.["sidebar-accent"] ?? "");
    expect(lighter?.sidebar).toBe("oklch(0.04 0.02 260)");
    expect(contrast(lifted, rgbOf("oklch(0 0 0)"))).toBeCloseTo(
      contrast(
        rgbOf(palette.tokens["sidebar-accent"]),
        rgbOf(palette.tokens.background),
      ),
      1,
    );
    expect(
      contrast(lifted, rgbOf(lighter?.sidebar ?? "")),
    ).toBeGreaterThanOrEqual(
      contrast(
        rgbOf(palette.tokens["sidebar-accent"]),
        rgbOf("oklch(0.24 0.02 260)"),
      ),
    );
  });

  it("leaves text, accents, alpha values and ANSI colours alone", () => {
    expect(Object.keys(variant.tokens ?? {}).sort()).toEqual(
      [
        "accent",
        "background",
        "card",
        "marker",
        "selection",
        "muted",
        "popover",
        "secondary",
        "sidebar",
        "sidebar-accent",
        "sidebar-border",
      ].sort(),
    );
  });

  it("skips the UI side when the background is neither oklch() nor #rrggbb", () => {
    for (const background of ["var(--page)", "#10101080", "#111"]) {
      const skipped = amoled({
        ...palette,
        tokens: { ...palette.tokens, background },
      });
      expect(skipped.tokens, background).toEqual({});
      expect(skipped.terminal).toEqual({ "terminal-background": "#000000" });
    }
  });

  it("derives from #rrggbb values as from oklch()", () => {
    const hex = {
      background: "#1e1e2e",
      card: "#313244",
      sidebar: "#181825",
      secondary: "#45475a",
      accent: "#585b70",
    };
    const derived = amoled({
      ...palette,
      tokens: { ...palette.tokens, ...hex, popover: hex.card },
    }).tokens;
    expect(derived?.background).toBe("oklch(0 0 0)");
    // Below the page, so it reaches black with it.
    expect(derived?.sidebar).toBe("oklch(0 0 0)");
    const black = rgbOf("oklch(0 0 0)");
    for (const name of ["card", "secondary", "accent"] as const) {
      expect(contrast(rgbOf(derived?.[name] ?? ""), black), name).toBeCloseTo(
        contrast(rgbOf(hex[name]), rgbOf(hex.background)),
        1,
      );
    }
  });
});
