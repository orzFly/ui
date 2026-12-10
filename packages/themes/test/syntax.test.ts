import { describe, expect, it } from "vitest";
import {
  builtinThemes,
  DEFAULT_SYNTAX,
  resolvePalette,
  schemesOf,
  variantsOf,
} from "../src/index.ts";

// Copied verbatim from @pierre/theming's shiki collection rather than
// imported: a name absent from it throws UnregisteredThemeError at render
// time, and importing the real list would let an upstream rename silently
// take our mapping with it.
const SHIKI_THEMES = new Set([
  "ayu-light",
  "catppuccin-latte",
  "everforest-light",
  "github-light",
  "github-light-default",
  "github-light-high-contrast",
  "gruvbox-light-hard",
  "gruvbox-light-medium",
  "gruvbox-light-soft",
  "horizon-bright",
  "kanagawa-lotus",
  "light-plus",
  "material-theme-lighter",
  "min-light",
  "night-owl-light",
  "one-light",
  "rose-pine-dawn",
  "slack-ochin",
  "snazzy-light",
  "solarized-light",
  "vitesse-light",
  "andromeeda",
  "aurora-x",
  "ayu-dark",
  "ayu-mirage",
  "catppuccin-frappe",
  "catppuccin-macchiato",
  "catppuccin-mocha",
  "dark-plus",
  "dracula",
  "dracula-soft",
  "everforest-dark",
  "github-dark",
  "github-dark-default",
  "github-dark-dimmed",
  "github-dark-high-contrast",
  "gruvbox-dark-hard",
  "gruvbox-dark-medium",
  "gruvbox-dark-soft",
  "horizon",
  "houston",
  "kanagawa-dragon",
  "kanagawa-wave",
  "laserwave",
  "material-theme",
  "material-theme-darker",
  "material-theme-ocean",
  "material-theme-palenight",
  "min-dark",
  "monokai",
  "night-owl",
  "nord",
  "one-dark-pro",
  "plastic",
  "poimandres",
  "red",
  "rose-pine",
  "rose-pine-moon",
  "slack-dark",
  "solarized-dark",
  "synthwave-84",
  "tokyo-night",
  "vesper",
  "vitesse-black",
  "vitesse-dark",
]);

const sides = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) =>
    variantsOf(theme).map(({ id }) => ({
      name: `${theme.id} ${scheme} ${id}`,
      scheme,
      variant: id,
      syntax: resolvePalette(theme, scheme, id)?.syntax,
    })),
  ),
);

describe("syntax themes", () => {
  it("defaults a side that names none to pierre's own pair", () => {
    expect(DEFAULT_SYNTAX).toEqual({
      light: "pierre-light",
      dark: "pierre-dark",
    });
  });

  it("only names themes shiki actually bundles", () => {
    const unknown = sides.filter(
      (s) => typeof s.syntax === "string" && !SHIKI_THEMES.has(s.syntax),
    );
    expect(unknown.map((s) => `${s.name}: ${s.syntax}`)).toEqual([]);
  });

  it("registers a palette's own theme under a name no bundled theme has", () => {
    // Registering over a bundled name would repaint every palette mapped to it.
    for (const { name, syntax } of sides) {
      if (typeof syntax !== "object") continue;
      expect(syntax.name, name).toMatch(/^orz-/);
      expect(SHIKI_THEMES.has(syntax.name), name).toBe(false);
    }
  });

  it("keeps a mapped syntax theme on the same side as the palette", () => {
    // A dark palette paired with a light syntax theme would read as a
    // bright code block on a dark page, which is the T-144 bug inverted.
    for (const { name, scheme, syntax } of sides) {
      if (syntax === undefined) continue;
      if (typeof syntax === "object") {
        expect(syntax.type, name).toBe(scheme);
        continue;
      }
      expect(
        syntax.includes("light") || syntax === "catppuccin-latte",
        name,
      ).toBe(scheme === "light");
    }
  });

  it("never maps two palettes to the same syntax theme", () => {
    // Not a correctness requirement of pierre's for a bundled name, but a
    // duplicate is a copy-paste slip in a table this repetitive; two objects
    // under one name would have the second registration ignored.
    for (const scheme of ["light", "dark"] as const) {
      const mapped = builtinThemes
        .map((theme) => theme[scheme]?.syntax)
        .filter((s) => s !== undefined)
        .map((s) => (typeof s === "string" ? s : s.name));
      expect(new Set(mapped).size, scheme).toBe(mapped.length);
    }
    const own = builtinThemes.flatMap((theme) =>
      [theme.light?.syntax, theme.dark?.syntax].flatMap((s) =>
        typeof s === "object" ? [s.name] : [],
      ),
    );
    expect(new Set(own).size).toBe(own.length);
  });
});
