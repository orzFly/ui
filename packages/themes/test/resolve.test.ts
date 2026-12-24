import { describe, expect, it } from "vitest";
import {
  AMOLED_VARIANT,
  isUiTheme,
  type Palette,
  resolvePalette,
  resolveTerminal,
  schemesOf,
  type TerminalTheme,
  type Theme,
  variantsOf,
} from "../src/index.ts";
import { duo, ink, night, term, terminal, tokens } from "./fixtures.ts";

describe("schemesOf", () => {
  it("lists the sides a theme has, light first", () => {
    expect(schemesOf(duo)).toEqual(["light", "dark"]);
    expect(schemesOf(night)).toEqual(["dark"]);
    expect(schemesOf(ink)).toEqual(["dark"]);
  });
});

describe("variantsOf", () => {
  it("unions the palettes' ids after default, the side with the most first, once each", () => {
    expect(variantsOf(duo)).toEqual([
      { id: "default", label: "Default" },
      { id: "dim", label: "Dim" },
      { id: "soft", label: "Soft" },
    ]);
    expect(variantsOf(night)).toEqual([{ id: "default", label: "Default" }]);
    expect(variantsOf(term).map((v) => v.id)).toEqual(["default", "hc"]);
  });

  it("takes the light side first on a tie", () => {
    const even: Theme = {
      ...duo,
      dark: { ...(duo.dark as Palette), variants: { dim: { label: "Dim" } } },
    };
    expect(variantsOf(even).map((v) => v.id)).toEqual([
      "default",
      "soft",
      "dim",
    ]);
  });

  it("names default after the theme's defaultVariantLabel", () => {
    expect(variantsOf({ ...night, defaultVariantLabel: "Mocha" })[0]).toEqual({
      id: "default",
      label: "Mocha",
    });
  });

  it("throws when one id carries two labels", () => {
    const split: Theme = {
      ...duo,
      dark: {
        ...(duo.dark as Palette),
        variants: { soft: { label: "Softer" } },
      },
    };
    expect(() => variantsOf(split)).toThrow(/soft/);
  });
});

describe("isUiTheme", () => {
  it("tells UI themes from terminal-only ones", () => {
    expect(isUiTheme(duo)).toBe(true);
    expect(isUiTheme(night)).toBe(true);
    expect(isUiTheme(term)).toBe(false);
    expect(isUiTheme(ink)).toBe(false);
  });
});

describe("resolvePalette", () => {
  it("returns the palette itself for default", () => {
    const resolved = resolvePalette(duo, "light");
    expect(resolved).toEqual({
      tokens: tokens(0.9),
      terminal: terminal("#eeeeee"),
      syntax: "duo-light",
      variant: "default",
      amoled: false,
    });
  });

  it("spreads a variant over UI and terminal tokens, and its syntax over the palette's", () => {
    const dim = resolvePalette(duo, "dark", "dim");
    expect(dim?.variant).toBe("dim");
    expect(dim?.tokens.foreground).toBe("oklch(0.6 0 0)");
    expect(dim?.tokens.background).toBe("oklch(0.2 0 0)");
    expect(dim?.terminal["ansi-red"]).toBe("#880000");
    expect(dim?.terminal["ansi-blue"]).toBe("#222222");
    expect(dim?.syntax).toBe("duo-dark");

    expect(resolvePalette(duo, "light", "soft")?.syntax).toBe("duo-soft");
  });

  it("resolves a variant the side lacks, or no theme defines, to default", () => {
    const lightDim = resolvePalette(duo, "light", "dim");
    expect(lightDim?.variant).toBe("default");
    expect(lightDim?.tokens).toEqual(tokens(0.9));
    expect(resolvePalette(duo, "dark", "nope")?.variant).toBe("default");
    expect(resolvePalette(duo, "dark", "constructor")?.variant).toBe("default");
  });

  it("is null for a missing side, and omits an absent syntax", () => {
    expect(resolvePalette(night, "light")).toBeNull();
    expect(resolvePalette(night, "dark")).not.toHaveProperty("syntax");
  });

  it("gives a side's skin whatever the variant, AMOLED or not, and omits an absent one", () => {
    const retro = { name: "retro", href: "/retro.css" };
    const skinned: Theme = {
      ...duo,
      dark: { ...(duo.dark as Palette), skin: retro },
    };
    expect(resolvePalette(skinned, "dark")?.skin).toEqual(retro);
    expect(resolvePalette(skinned, "dark", "dim")?.skin).toEqual(retro);
    for (const variant of [undefined, "soft"])
      expect(
        resolvePalette(skinned, "dark", variant, { amoled: true })?.skin,
      ).toEqual(retro);
    expect(resolvePalette(skinned, "light")).not.toHaveProperty("skin");
  });

  it("never hands back the palette's own objects", () => {
    const resolved = resolvePalette(duo, "light");
    expect(resolved?.tokens).not.toBe(duo.light?.tokens);
    expect(resolved?.terminal).not.toBe(duo.light?.terminal);
  });
});

describe("resolvePalette in AMOLED", () => {
  // A dark side that declares its own, tuned AMOLED form.
  const tuned: Theme = {
    ...duo,
    dark: {
      ...(duo.dark as Palette),
      variants: {
        ...duo.dark?.variants,
        [AMOLED_VARIANT]: {
          label: "AMOLED",
          tokens: { background: "oklch(0 0 0)", card: "oklch(0.07 0 0)" },
          terminal: { "terminal-background": "#000000" },
        },
      },
    },
  };

  it("ignores amoled on the light side", () => {
    expect(resolvePalette(duo, "light", undefined, { amoled: true })).toEqual(
      resolvePalette(duo, "light"),
    );
    expect(resolvePalette(duo, "light", "soft", { amoled: true })?.amoled).toBe(
      false,
    );
  });

  it("takes the side's own AMOLED form for its default variant", () => {
    const shown = resolvePalette(tuned, "dark", undefined, { amoled: true });
    const declared = resolvePalette(tuned, "dark", AMOLED_VARIANT);
    expect(shown).toEqual({ ...declared, variant: "default", amoled: true });
    expect(shown?.tokens.card).toBe("oklch(0.07 0 0)");
  });

  it("derives AMOLED over any other variant, keeping what the variant set", () => {
    const soft = resolvePalette(tuned, "dark", "soft", { amoled: true });
    expect(soft?.variant).toBe("soft");
    expect(soft?.amoled).toBe(true);
    expect(soft?.tokens.background).toBe("oklch(0 0 0)");
    expect(soft?.terminal["terminal-background"]).toBe("#000000");
    const dim = resolvePalette(duo, "dark", "dim", { amoled: true });
    expect(dim?.tokens.foreground).toBe("oklch(0.6 0 0)");
    expect(dim?.terminal["ansi-red"]).toBe("#880000");
    expect(dim?.syntax).toBe("duo-dark");
  });

  it("derives AMOLED for a side that declares none", () => {
    const shown = resolvePalette(night, "dark", undefined, { amoled: true });
    expect(shown?.variant).toBe("default");
    expect(shown?.amoled).toBe(true);
    expect(shown?.tokens.background).toBe("oklch(0 0 0)");
    expect(shown?.terminal["terminal-background"]).toBe("#000000");
  });

  it("still resolves the declared form as a variant", () => {
    const variant = resolvePalette(tuned, "dark", AMOLED_VARIANT);
    expect(variant?.variant).toBe(AMOLED_VARIANT);
    expect(variant?.amoled).toBe(false);
  });
});

describe("resolveTerminal", () => {
  it("resolves terminal-only and UI themes alike", () => {
    expect(resolveTerminal(term, "dark", "hc")).toEqual({
      terminal: terminal("#0a0a0a", { "ansi-red": "#ff0000" }),
      variant: "hc",
      amoled: false,
    });
    expect(resolveTerminal(term, "light", "hc")?.variant).toBe("default");
    expect(resolveTerminal(duo, "dark", "dim")?.terminal["ansi-red"]).toBe(
      "#880000",
    );
    expect(resolveTerminal(ink, "light")).toBeNull();
  });

  it("in AMOLED takes the terminal background to black, and only that", () => {
    expect(resolveTerminal(term, "dark", "hc", { amoled: true })).toEqual({
      terminal: terminal("#0a0a0a", {
        "ansi-red": "#ff0000",
        "terminal-background": "#000000",
      }),
      variant: "hc",
      amoled: true,
    });
    expect(resolveTerminal(term, "light", "hc", { amoled: true })?.amoled).toBe(
      false,
    );
  });

  it("in AMOLED takes a side's own AMOLED terminal for its default variant", () => {
    const tuned: TerminalTheme = {
      ...ink,
      dark: {
        terminal: terminal("#050505"),
        variants: {
          [AMOLED_VARIANT]: {
            label: "AMOLED",
            terminal: {
              "terminal-background": "#000000",
              "ansi-black": "#101010",
            },
          },
        },
      },
    };
    const shown = resolveTerminal(tuned, "dark", undefined, { amoled: true });
    expect(shown?.terminal["ansi-black"]).toBe("#101010");
    expect(shown?.terminal["terminal-background"]).toBe("#000000");
  });
});
