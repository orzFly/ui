import {
  AMOLED_VARIANT,
  builtinThemes,
  resolvePalette,
  schemesOf,
  type Tokens,
  variantsOf,
} from "@orz/themes";
import { describe, expect, it } from "vitest";
import { partClass } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";
import {
  contrast,
  type Lab,
  lab,
  lch,
  mix,
  oklab,
  over,
  read,
  scalar,
  token,
} from "./theme-colour.ts";

const INLINE_CODE = read("../src/css/inline-code.css");

/** WCAG AA for normal-size text, which a code span in a sentence is. */
const AA = 4.5;

const STATUSES = ["success", "warning", "destructive"] as const;

// Every palette of a theme, under every variant it offers, and each dark one
// again in AMOLED. One that paints a side exactly as an earlier one does is
// listed once, under the earlier name.
const PALETTES = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) => {
    const seen = new Set<string>();
    return variantsOf(theme)
      .filter(({ id }) => id !== AMOLED_VARIANT)
      .flatMap(({ id }) =>
        (scheme === "dark" ? [false, true] : [false]).map((amoled) => ({
          id: amoled ? `${id} amoled` : id,
          // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
          tokens: resolvePalette(theme, scheme, id, { amoled })!.tokens,
        })),
      )
      .flatMap(({ id, tokens }) => {
        const key = JSON.stringify(tokens);
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ name: `${theme.id} ${scheme} ${id}`, scheme, tokens }];
      });
  }),
);

/** The scalars of a side: light's in :root, dark's where .dark sets its own. */
function scalars(scheme: string) {
  const get = (name: string) => {
    if (scheme === "dark") {
      try {
        return scalar(".dark", name);
      } catch {
        // :root's holds
      }
    }
    return scalar(":root", name);
  };
  return {
    code: get("share-code"),
    codeInk: get("share-code-ink"),
    tint: get("share-tint"),
    wash: get("share-wash"),
    inkLeast: get("tint-ink-least"),
    inkMost: get("tint-ink-most"),
  };
}

/** A ground a code span sits on, the words the library writes there, and the chip's ink there. */
interface Ground {
  name: string;
  under: Lab;
  words: [string, Lab][];
  /** --orz-foreground where it is not the page's: on a frame's lid, the lid's ink. */
  ink?: Lab;
}

/** The grounds theme.css works out of a palette for a code span. */
function grounds(tokens: Tokens, scheme: string): Ground[] {
  const s = scalars(scheme);
  const card = oklab(tokens.card);
  const quiet = oklab(tokens["muted-foreground"]);
  // A tint's ink, of the primary or a status colour: tint-ink, intent-ink.
  const inkOf = (colour: string) => {
    const { l, c, h } = lch(mix(oklab(colour), oklab(tokens.foreground), 0.65));
    return lab(Math.min(s.inkMost, Math.max(s.inkLeast, l)), c, h);
  };
  const surface = (name: keyof Tokens, words: keyof Tokens): Ground => ({
    name,
    under: oklab(tokens[name]),
    words: [
      [words, oklab(tokens[words])],
      ["muted-foreground", quiet],
    ],
  });
  return [
    surface("background", "foreground"),
    surface("card", "card-foreground"),
    surface("popover", "popover-foreground"),
    surface("muted", "foreground"),
    surface("accent", "accent-foreground"),
    surface("sidebar", "sidebar-foreground"),
    surface("sidebar-accent", "sidebar-accent-foreground"),
    {
      name: "tint",
      under: mix(oklab(tokens.primary), card, s.tint),
      words: [["tint-ink", inkOf(tokens.primary)]],
    },
    ...STATUSES.flatMap((status): Ground[] => {
      const ink = inkOf(tokens[status]);
      return [
        {
          name: `${status} lid`,
          under: mix(oklab(tokens[status]), card, s.tint),
          words: [["intent-ink", ink]],
          ink,
        },
        {
          name: `${status} wash`,
          under: mix(oklab(tokens[status]), card, s.wash),
          words: [
            ["foreground", oklab(tokens.foreground)],
            ["muted-foreground", quiet],
          ],
        },
      ];
    }),
  ];
}

/**
 * Rows a code span may take lower than its ground already holds them, each
 * holding the lowest ratio it may fall to, rounded down, so a change that
 * makes one worse still fails. Catppuccin is used as published
 * (@orz/themes' src/themes/catppuccin.ts), and so are Prohibitorum's quiet
 * ink and highlighted rows (src/prohibitorum.ts): their quiet ink is under
 * 4.5:1 on a fill, a highlighted row or a status wash already, and the chip
 * takes it a little lower. On its light side Catppuccin's "default" is Latte
 * and "mocha-gray" is Latte Gray.
 */
const EXEMPT: Record<string, number> = {
  "catppuccin light default warning wash muted-foreground": 4.2,
  "catppuccin light default destructive wash muted-foreground": 4.09,
  "catppuccin light mocha-gray warning wash muted-foreground": 4.15,
  "catppuccin light mocha-gray destructive wash muted-foreground": 4.05,
  "catppuccin dark frappe muted muted-foreground": 4.21,
  "catppuccin dark frappe accent muted-foreground": 4.21,
  "catppuccin dark frappe sidebar-accent muted-foreground": 4.21,
  "catppuccin dark frappe-gray muted muted-foreground": 4.18,
  "catppuccin dark frappe-gray accent muted-foreground": 4.18,
  "catppuccin dark frappe-gray sidebar-accent muted-foreground": 4.18,
  "prohibitorum light matcha sidebar-accent muted-foreground": 4.07,
  "prohibitorum light lavender sidebar-accent muted-foreground": 4.03,
  "prohibitorum dark matcha accent muted-foreground": 3.9,
  "prohibitorum dark matcha sidebar-accent muted-foreground": 3.9,
};

/** The rows under their floor, and every exemption that no longer names a row under its floor. */
function failures(
  rows: { name: string; ratio: number; floor: number }[],
): string[] {
  const below = rows
    .filter((r) => r.ratio < (EXEMPT[r.name] ?? r.floor))
    .map(
      (r) => `${r.name} ${r.ratio.toFixed(2)}:1 (bare ${r.floor.toFixed(2)})`,
    );
  const stale = Object.keys(EXEMPT)
    .filter((name) => !rows.some((r) => r.name === name && r.ratio < r.floor))
    .map((name) => `stale exemption: ${name}`);
  return [...below, ...stale];
}

describe("code span", () => {
  it("draws what this test measures", () => {
    expect(token("code")).toBe(
      "color-mix(in oklab, var(--orz-foreground) var(--orz-share-code), transparent)",
    );
    expect(token("code-ink")).toBe(
      "color-mix(in oklab, currentColor, var(--orz-foreground) var(--orz-share-code-ink))",
    );
    for (const cls of ["bg-code", "text-code-ink"]) {
      expect(INLINE_CODE).toContain(cls);
    }
    // On a frame's lid in an intent the item's words hand their colour down
    // as --orz-foreground: the chip there is the lid's ink, and its words are
    // kept. A lid in no intent hands nothing down.
    for (const intent of ["warning", undefined] as const) {
      const lid = document.body.appendChild(document.createElement("div"));
      lid.className = partClass("frame-bar", { intent });
      const words = lid.appendChild(document.createElement("span"));
      words.className = partClass("toolbar-item-text");
      expect(partCascaded(words, "--orz-foreground"), intent).toBe(
        intent &&
          drawn(
            "toolbar-item-text",
            "[--orz-foreground:currentColor]",
            "--orz-foreground",
          ),
      );
      lid.remove();
    }
  });

  it("keeps the words it sits among at 4.5:1 on its chip, or at what they have on the ground", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const s = scalars(scheme);
      const foreground = oklab(tokens.foreground);
      return grounds(tokens, scheme).flatMap((ground) => {
        const chip = over(ground.ink ?? foreground, s.code, ground.under);
        return ground.words.map(([what, words]) => {
          const ink = ground.ink
            ? words
            : mix(words, foreground, 1 - s.codeInk);
          return {
            name: `${name} ${ground.name} ${what}`,
            ratio: contrast(ink, chip),
            floor: Math.min(AA, contrast(words, ground.under)),
          };
        });
      });
    });
    expect(rows.length).toBeGreaterThan(0);
    expect(failures(rows)).toEqual([]);
  });
});
