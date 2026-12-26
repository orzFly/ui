import {
  type ColorScheme,
  catppuccin,
  DEFAULT_SYNTAX,
  defaultTheme,
  dracula,
  prohibitorum,
  solarized,
  type Theme,
} from "@orz/themes";
import { describe, expect, it } from "vitest";
import type { ThemePick } from "../src/theme/pref.ts";
import { syntaxInks, syntaxSlots } from "../src/theme/syntax.ts";

const nameOf = (syntax: string | { name: string }) =>
  typeof syntax === "string" ? syntax : syntax.name;

function slots(
  theme: Theme,
  pick: Omit<ThemePick, "theme">,
  colorScheme: ColorScheme,
) {
  const both = syntaxSlots({
    theme,
    pick: { theme: theme.id, ...pick },
    colorScheme,
  });
  return { light: nameOf(both.light), dark: nameOf(both.dark) };
}

const draculaDark = dracula.dark as NonNullable<Theme["dark"]>;

describe("syntaxSlots", () => {
  it("takes the default theme's own syntax on both sides under system", () => {
    expect(slots(defaultTheme, { mode: "system" }, "light")).toEqual({
      light: "orz-default-light",
      dark: "orz-default-dark",
    });
  });

  it("fills each slot from its own palette under system", () => {
    expect(slots(solarized, { mode: "system" }, "light")).toEqual({
      light: "solarized-light",
      dark: "solarized-dark",
    });
  });

  it("fills both slots from the side on screen under a pinned mode", () => {
    expect(slots(solarized, { mode: "dark" }, "dark")).toEqual({
      light: "solarized-dark",
      dark: "solarized-dark",
    });
  });

  it("fills both slots from a one-palette theme", () => {
    expect(slots(dracula, { mode: "system" }, "dark")).toEqual({
      light: "dracula",
      dark: "dracula",
    });
  });

  it("falls back to DEFAULT_SYNTAX per slot for a palette that names none", () => {
    const half: Theme = {
      id: "half",
      label: "Half",
      light: { ...draculaDark, syntax: undefined },
      dark: draculaDark,
    };
    expect(slots(half, { mode: "system" }, "light")).toEqual({
      light: DEFAULT_SYNTAX.light,
      dark: "dracula",
    });
  });

  it("takes a variant's syntax over its palette's", () => {
    const tinted: Theme = {
      id: "tinted",
      label: "Tinted",
      dark: {
        ...draculaDark,
        variants: { soft: { label: "Soft", syntax: "dracula-soft" } },
      },
    };
    expect(slots(tinted, { mode: "dark", variant: "soft" }, "dark")).toEqual({
      light: "dracula-soft",
      dark: "dracula-soft",
    });
  });

  it("takes the syntax of a dark side's own AMOLED form in AMOLED", () => {
    const tinted: Theme = {
      id: "tinted",
      label: "Tinted",
      dark: {
        ...draculaDark,
        variants: { amoled: { label: "AMOLED", syntax: "dracula-soft" } },
      },
    };
    expect(slots(tinted, { mode: "dark", amoled: true }, "dark")).toEqual({
      light: "dracula-soft",
      dark: "dracula-soft",
    });
    expect(slots(tinted, { mode: "dark" }, "dark").dark).toBe("dracula");
  });

  it("follows a variant on a pinned mode over the palette's", () => {
    expect(
      slots(catppuccin, { mode: "dark", variant: "frappe" }, "dark"),
    ).toEqual({ light: "catppuccin-frappe", dark: "catppuccin-frappe" });
  });

  it("hands a palette's own theme over as the object it is", () => {
    const both = syntaxSlots({
      theme: prohibitorum,
      pick: { theme: prohibitorum.id, mode: "system" },
      colorScheme: "light",
    });
    expect(both.light).toBe(prohibitorum.light?.syntax);
    expect(both.dark).toBe(prohibitorum.dark?.syntax);
  });

  it("puts the side on screen's syntax under its scheme, whatever the mode", () => {
    for (const theme of [defaultTheme, solarized, dracula, catppuccin]) {
      for (const mode of ["system", "light", "dark"] as const) {
        for (const scheme of ["light", "dark"] as const) {
          if (theme[scheme] === undefined) continue;
          const both = syntaxSlots({
            theme,
            pick: { theme: theme.id, mode },
            colorScheme: scheme,
          });
          expect(both[scheme], `${theme.id} ${mode} ${scheme}`).toBe(
            theme[scheme]?.syntax ?? DEFAULT_SYNTAX[scheme],
          );
        }
      }
    }
  });
});

describe("syntaxInks", () => {
  const inks = (pick: Omit<ThemePick, "theme">, colorScheme: ColorScheme) =>
    syntaxInks({
      theme: solarized,
      pick: { theme: solarized.id, ...pick },
      colorScheme,
    });

  it("steps each slot for the side its syntax is of, and is one object per side", () => {
    const { light, dark } = inks({ mode: "system" }, "light");
    expect(light.grounds).not.toBe(dark.grounds);
    // Solarized's comments, each on its own side.
    expect(light.of("#93a1a1")).not.toBe("#93a1a1");
    expect(dark.of("#586e75")).not.toBe("#586e75");
    const pinned = inks({ mode: "dark" }, "dark");
    expect(pinned.light).toBe(dark);
    expect(pinned.dark).toBe(dark);
  });

  it("steps for the darker blocks of AMOLED in AMOLED", () => {
    const plain = inks({ mode: "dark" }, "dark").dark;
    const black = inks({ mode: "dark", amoled: true }, "dark").dark;
    expect(black.grounds).not.toBe(plain.grounds);
  });
});
