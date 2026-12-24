import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AMOLED_VARIANT,
  builtinThemes,
  type ColorScheme,
  resolvePalette,
  schemesOf,
  TAG_COLORS,
  TERMINAL_TOKEN_NAMES,
  type Theme,
  TOKEN_NAMES,
  variantsOf,
} from "../src/index.ts";
import { rgbOf } from "../src/rgb.ts";

const palettes = builtinThemes.flatMap((theme) =>
  schemesOf(theme).map((scheme) => ({
    theme,
    scheme,
    // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
    palette: theme[scheme]!,
  })),
);

const OKLCH = /^oklch\(\s*[\d.]+%?\s+[\d.]+\s+[\d.]+\s*(\/\s*[\d.]+%?\s*)?\)$/;
const HEX = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/;

describe("builtinThemes", () => {
  it("has unique ids, and a palette on every theme", () => {
    const ids = builtinThemes.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const theme of builtinThemes) {
      expect(schemesOf(theme).length).toBeGreaterThan(0);
    }
  });

  it("brings no skin: the library has the default look alone", () => {
    for (const { theme, scheme, palette } of palettes)
      expect(palette, `${theme.id} ${scheme}`).not.toHaveProperty("skin");
  });

  it("sets every UI token to an oklch() or hex value, and nothing else", () => {
    for (const { theme, scheme, palette } of palettes) {
      const where = `${theme.id} ${scheme}`;
      expect(Object.keys(palette.tokens).sort(), where).toEqual(
        [...TOKEN_NAMES].sort(),
      );
      for (const name of TOKEN_NAMES) {
        const value = palette.tokens[name];
        expect(OKLCH.test(value) || HEX.test(value), `${where} ${name}`).toBe(
          true,
        );
      }
    }
  });

  it("sets every terminal token to lowercase #rrggbb or #rrggbbaa", () => {
    for (const { theme, scheme, palette } of palettes) {
      const where = `${theme.id} ${scheme}`;
      expect(Object.keys(palette.terminal).sort(), where).toEqual(
        [...TERMINAL_TOKEN_NAMES].sort(),
      );
      for (const name of TERMINAL_TOKEN_NAMES) {
        expect(palette.terminal[name], `${where} ${name}`).toMatch(HEX);
      }
    }
  });

  it("puts the terminal on a ground of the page it sits in, in its foreground", () => {
    for (const { theme, scheme, palette } of palettes) {
      for (const [terminal, grounds] of [
        // A dark side's is the darkest ground the theme names, its shell now.
        ["terminal-background", ["sidebar", "background", "card"]],
        ["terminal-foreground", ["foreground"]],
      ] as const) {
        const got = rgbOf(palette.terminal[terminal]);
        // Within three steps a channel, too little to see, of any of them: a
        // log or a recording is read on the page or on a card, and a light
        // page is mixed, a step or two off the one the theme published.
        const off = Math.min(
          ...grounds.map((ui) => {
            const want = rgbOf(palette.tokens[ui]);
            return Math.max(...want.map((v, i) => Math.abs(v - got[i])));
          }),
        );
        expect(off, `${theme.id} ${scheme} ${terminal}`).toBeLessThanOrEqual(3);
      }
    }
  });

  it("gives every dark palette its own AMOLED form", () => {
    for (const { theme, scheme } of palettes) {
      if (scheme !== "dark") continue;
      const resolved = resolvePalette(theme, "dark", AMOLED_VARIANT);
      expect(resolved?.variant, theme.id).toBe(AMOLED_VARIANT);
      expect(resolved?.tokens.background).toBe("oklch(0 0 0)");
      expect(resolved?.terminal["terminal-background"]).toBe("#000000");
    }
  });

  it("shows every variant's dark side in AMOLED, black on screen and in the terminal", () => {
    for (const { theme, scheme } of palettes) {
      if (scheme !== "dark") continue;
      for (const { id } of variantsOf(theme)) {
        if (id === AMOLED_VARIANT) continue;
        const where = `${theme.id} ${id}`;
        const shown = resolvePalette(theme, "dark", id, { amoled: true });
        expect(shown?.amoled, where).toBe(true);
        expect(shown?.tokens.background, where).toBe("oklch(0 0 0)");
        expect(shown?.terminal["terminal-background"], where).toBe("#000000");
      }
    }
  });

  it("shows the default variant in AMOLED as the palette's own AMOLED form", () => {
    for (const { theme, scheme } of palettes) {
      if (scheme !== "dark") continue;
      const shown = resolvePalette(theme, "dark", undefined, { amoled: true });
      const declared = resolvePalette(theme, "dark", AMOLED_VARIANT);
      expect(shown, theme.id).toEqual({
        ...declared,
        variant: "default",
        amoled: true,
      });
    }
  });

  it("survives a JSON round trip, so a theme is plain data", () => {
    for (const theme of builtinThemes) {
      expect(JSON.parse(JSON.stringify(theme))).toEqual(theme);
    }
  });

  it("gives each variant id one label across a theme's palettes", () => {
    for (const theme of builtinThemes) {
      expect(() => variantsOf(theme), theme.id).not.toThrow();
    }
  });

  it("can be imported one theme at a time", async () => {
    const { dracula } = await import("../src/themes/dracula.ts");
    expect(builtinThemes).toContain(dracula);
  });
});

describe("the port from @orz/ui's styles.css", () => {
  // Scraped once from styles.css before its [data-theme] blocks were deleted.
  const legacy: Record<string, Record<string, string>> = JSON.parse(
    readFileSync(
      join(import.meta.dirname, "fixtures/legacy-tokens.json"),
      "utf8",
    ),
  );
  const PORTED: Record<string, [string, ColorScheme]> = {
    light: ["default", "light"],
    dark: ["default", "dark"],
    "pico-light": ["picotera", "light"],
    "tera-dark": ["picotera", "dark"],
    "solarized-light": ["solarized", "light"],
    "solarized-dark": ["solarized", "dark"],
    "vs-light": ["vs", "light"],
    "vs-dark": ["vs", "dark"],
    "github-light": ["github", "light"],
    "github-dark": ["github", "dark"],
    "catppuccin-latte": ["catppuccin", "light"],
    "catppuccin-mocha": ["catppuccin", "dark"],
    "gruvbox-light": ["gruvbox", "light"],
    "gruvbox-dark": ["gruvbox", "dark"],
    dracula: ["dracula", "dark"],
    nord: ["nord", "dark"],
    "tokyo-night": ["tokyo-night", "dark"],
    "one-dark": ["one-dark", "dark"],
    monokai: ["monokai", "dark"],
  };

  it("covers every old slug", () => {
    expect(Object.keys(PORTED).sort()).toEqual(Object.keys(legacy).sort());
  });

  // Darkened or lightened after the port to clear AA as text or 3:1 as a
  // focus ring; contrast.test.ts holds them instead. The fixture stays as
  // scraped.
  const RETUNED: Record<string, string[]> = {
    "pico-light": ["destructive"],
    "solarized-light": [
      "muted-foreground",
      "destructive",
      "ring",
      "sidebar-ring",
    ],
    "solarized-dark": ["muted-foreground", "destructive"],
    "gruvbox-light": ["muted-foreground"],
    "gruvbox-dark": ["destructive"],
    dracula: ["destructive"],
    nord: ["destructive"],
    "one-dark": ["muted-foreground"],
    monokai: ["destructive"],
  };
  // Added after the port, so the scraped fixture has no value for them.
  const ADDED = [
    "success",
    "warning",
    "marker",
    "selection",
    "selection-foreground",
    ...TAG_COLORS.map((color) => `tag-${color}`),
  ];
  // Raised in every palette to clear 3:1 as a field's edge;
  // field-contrast.test.ts holds it instead.
  const RAISED = ["input"];
  // Worked out by layered() now, which layers.test.ts holds.
  const LAYERS: Record<ColorScheme, string[]> = {
    light: ["background", "sidebar"],
    dark: [
      "background",
      "muted",
      "card",
      "popover",
      "border",
      "sidebar-border",
    ],
  };
  const FILLS = [
    "accent",
    "secondary",
    "sidebar-accent",
    "accent-foreground",
    "secondary-foreground",
    "sidebar-foreground",
    "sidebar-accent-foreground",
  ];
  const without = (
    tokens: Record<string, string>,
    scheme: ColorScheme,
    names: string[] = [],
  ) =>
    Object.fromEntries(
      Object.entries(tokens).filter(
        ([name]) =>
          !names.includes(name) &&
          !ADDED.includes(name) &&
          !RAISED.includes(name) &&
          !LAYERS[scheme].includes(name) &&
          !FILLS.includes(name),
      ),
    );

  // Rebuilt after the port, Catppuccin from catppuccin/palette and Default as
  // a neutral palette; no ported value is meant to survive.
  const REBUILT = [
    "catppuccin-latte",
    "catppuccin-mocha",
    "light",
    "dark",
    "solarized-light",
    "solarized-dark",
  ];

  it.each(Object.entries(PORTED).filter(([slug]) => !REBUILT.includes(slug)))(
    "changed no UI value %s names",
    (slug, [id, scheme]) => {
      const theme = builtinThemes.find((t) => t.id === id) as Theme;
      const tokens = resolvePalette(theme, scheme)?.tokens ?? {};
      // The page a dark side was scraped with is its shell now.
      const scraped =
        scheme === "dark"
          ? { ...legacy[slug], sidebar: legacy[slug].background }
          : legacy[slug];
      expect(without(tokens, scheme, RETUNED[slug])).toEqual(
        without(scraped, scheme, RETUNED[slug]),
      );
    },
  );
});
