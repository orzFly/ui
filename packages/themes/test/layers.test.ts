import { describe, expect, it } from "vitest";
import {
  AMOLED_VARIANT,
  builtinThemes,
  resolvePalette,
  type TokenName,
} from "../src/index.ts";
import { layered } from "../src/layers.ts";
import { type Rgb, rgbOf } from "../src/rgb.ts";
import { labOfValue } from "../src/tag.ts";
import { resolvedPalettes } from "./palettes.ts";

const own = (scheme: "light" | "dark") => {
  const theme = builtinThemes.find((t) => t.id === "default");
  // biome-ignore lint/style/noNonNullAssertion: Tessera has both sides
  return resolvePalette(theme!, scheme)!.tokens;
};

const off = (value: string, want: Rgb) =>
  Math.max(...rgbOf(value).map((v, i) => Math.abs(v - want[i])));

describe("layered", () => {
  // The five layers as the approved drawing mixes them over Tessera Graphite's
  // colours, painted by a browser.
  const DRAWN: Record<"light" | "dark", Partial<Record<TokenName, Rgb>>> = {
    light: {
      sidebar: [236, 236, 232],
      background: [249, 249, 248],
      muted: [239, 239, 236],
      card: [255, 255, 255],
      popover: [255, 255, 255],
    },
    dark: {
      sidebar: [15, 15, 17],
      background: [33, 33, 35],
      muted: [21, 21, 23],
      card: [46, 46, 48],
      popover: [60, 60, 63],
    },
  };

  it.each(["light", "dark"] as const)(
    "lays Tessera Graphite's %s side out as drawn",
    (scheme) => {
      const tokens = own(scheme);
      for (const [name, want] of Object.entries(DRAWN[scheme]))
        expect(off(tokens[name as TokenName], want), name).toBeLessThanOrEqual(
          1,
        );
    },
  );

  it("keeps a light side's groove and block, and the ground a dark side names as its shell", () => {
    const light = layered(
      {
        foreground: "#161615",
        card: "#ffffff",
        muted: "#efefec",
        border: "#dcdcd6",
      },
      "light",
    );
    expect(light.card).toBe("#ffffff");
    expect(light.muted).toBe("#efefec");
    const dark = layered(
      {
        background: "oklch(0.26 0.035 210)",
        foreground: "oklch(0.83 0.02 205)",
        primary: "oklch(0.735 0.14 235)",
        border: "oklch(0.42 0.035 210)",
        input: "oklch(0.57 0.035 210)",
      },
      "dark",
    );
    expect(dark.sidebar).toBe("oklch(0.26 0.035 210)");
    // Solarized's page and card are one colour as published.
    expect(dark.background).toBe("oklch(0.317 0.033 209.702)");
    expect(dark.card).toBe("oklch(0.357 0.032 209.477)");
    expect(dark.border).toBe("oklch(0.45 0.035 210)");
  });

  it("parts the layers of every built-in side, each lighter than the one under it", () => {
    // Catppuccin's borders are its fills, which leaves its light shell no
    // darker than its groove; every other step parts.
    const ORDER = {
      light: ["muted", "background", "card"],
      dark: ["sidebar", "muted", "background", "card", "popover"],
    } as const;
    for (const { name, scheme, tokens } of resolvedPalettes) {
      // In AMOLED the shell, the groove and the page are one black.
      if (name.endsWith(" amoled")) continue;
      const lightness = ORDER[scheme].map(
        (layer) => labOfValue(tokens[layer])[0],
      );
      for (const [i, l] of lightness.slice(1).entries())
        expect(l, `${name} ${ORDER[scheme][i + 1]}`).toBeGreaterThan(
          lightness[i],
        );
      expect(labOfValue(tokens.sidebar)[0], name).toBeLessThan(
        labOfValue(tokens.background)[0],
      );
    }
  });

  it("draws every highlight as a share of the ink, its words the ink", () => {
    for (const { name, tokens } of resolvedPalettes) {
      expect(tokens.secondary, name).toBe(tokens.accent);
      for (const words of [
        "accent-foreground",
        "secondary-foreground",
        "sidebar-foreground",
        "sidebar-accent-foreground",
      ] as const)
        expect(tokens[words], `${name} ${words}`).toBe(tokens.foreground);
    }
  });

  it("has every variant take its own colours' layers", () => {
    const theme = builtinThemes.find((t) => t.id === "default");
    const dark = theme?.dark?.variants ?? {};
    const plain = own("dark");
    for (const [id, { tokens }] of Object.entries(dark)) {
      if (id === AMOLED_VARIANT) continue;
      expect(tokens?.marker, id).toBe(
        layered({ ...plain, background: plain.sidebar, ...tokens }, "dark")
          .marker,
      );
    }
  });
});
