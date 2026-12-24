import { inksOf, type Tokens } from "@orz/themes";
import { afterEach, describe, expect, it } from "vitest";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { type PartName, partClass } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";
import { contrast, type Lab, mix, oklab, over } from "./theme-colour.ts";

// The words of what is searched, filtered and picked with, in every palette and in the states
// scripts/contrast-probe.ts does not force: a QueryBox's coloured query in its groove and in a row
// that is lit or held, a FilterMenu's row, and the chips a ColorPicker and a ThemeEditor report in. Each
// colour is read from its look, as the shares it mixes by are what the numbers hang on.

/** WCAG AA for normal-size text. */
const AA = 4.5;

const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
});

/** A bare element of `part` in the page, inside `parent` where one is given. */
function bare(
  part: PartName,
  attributes: Record<string, string> = {},
  parent: Element = document.body,
) {
  const el = document.createElement("div");
  el.className = partClass(part);
  for (const [name, value] of Object.entries(attributes))
    el.setAttribute(name, value);
  parent.append(el);
  made.push(el);
  return el;
}

const flat = (value: string | undefined) =>
  (value ?? "").replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")");

/** The share of `colour` in a `color-mix(in oklab, <colour> N%, <ground>)`. */
function share(value: string | undefined, colour: string, ground: string) {
  const text = flat(value);
  const start = `color-mix(in oklab, ${colour} `;
  if (!text.startsWith(start) || !text.endsWith(`%, ${ground})`))
    throw new Error(`no mix of ${colour} into ${ground}: ${value}`);
  return Number.parseFloat(text.slice(start.length)) / 100;
}

const under = (rows: { name: string; ratio: number }[]) =>
  rows
    .filter(({ ratio }) => !(ratio >= AA))
    .map(({ name, ratio }) => `${name} ${ratio.toFixed(2)}:1`);

/** What theme.css lays over a row held down (`--orz-color-pressed`), over `ground`. */
function pressed(tokens: Tokens, scheme: string, ground: Lab): Lab {
  if (scheme === "light") return over(oklab(tokens.foreground), 0.13, ground);
  // The shell taken down to 0.65 of its lightness and its chroma.
  const shade = oklab(tokens.sidebar).map((v) => v * 0.65) as Lab;
  return over(shade, 0.4, ground);
}

/** The grounds a menu's row has: at rest, lit (`--orz-menu-row-lit`), picked and held. */
function rowGrounds(tokens: Tokens, scheme: "light" | "dark") {
  const on = surfacesOf(tokens, scheme);
  return {
    rest: on.float,
    lit: scheme === "dark" ? on.lit : on.hover,
    picked: on.chosen,
    held: pressed(tokens, scheme, on.float),
  };
}

describe("a query's words", () => {
  const value = () =>
    bare("query-highlight-value", { "data-verdict": "valid" });

  it("take the colours this test measures", () => {
    expect(partCascaded(bare("query-highlight-key"), "color")).toBe(
      "var(--orz-primary-ink)",
    );
    expect(
      partCascaded(
        bare("query-highlight-value", { "data-verdict": "invalid" }),
        "color",
      ),
    ).toBe("var(--orz-warning-ink)");
    expect(partCascaded(bare("query-highlight-punct"), "color")).toBe(
      "var(--orz-muted-foreground)",
    );
    expect(partCascaded(value(), "color")).toBe("var(--orz-foreground)");
  });

  it("clear AA in the field's groove and in a row at rest, lit and held", () => {
    const tint = share(
      partCascaded(value(), "background-color"),
      "var(--orz-primary)",
      "transparent",
    );
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const inks = inksOf(tokens, scheme);
      const { rest, lit, held } = rowGrounds(tokens, scheme);
      const ink = oklab(tokens.foreground);
      const raised = oklab(inks["muted-foreground-raised"]);
      const grounds: [string, Lab, Lab][] = [
        [
          "field",
          surfacesOf(tokens, scheme).groove,
          oklab(tokens["muted-foreground"]),
        ],
        ["rest", rest, raised],
        ["lit", lit, raised],
        ["held", held, raised],
      ];
      return grounds.flatMap(([where, ground, quiet]) => {
        const words: [string, Lab, Lab][] = [
          ["value", ink, over(oklab(tokens.primary), tint, ground)],
          ["quiet", quiet, ground],
          // A held row's coloured words are in the plain ink (query-box.test.tsx).
          ...(where === "held"
            ? []
            : ([["key", oklab(inks["primary-ink"]), ground]] as [
                string,
                Lab,
                Lab,
              ][])),
        ];
        return words.map(([what, colour, on]) => ({
          name: `${name} ${where} ${what}`,
          ratio: contrast(colour, on),
        }));
      });
    });
    expect(rows.length).toBeGreaterThan(1000);
    expect(under(rows)).toEqual([]);
  });

  it("clear AA inside a value too, a quote on the value's tint, at rest and lit", () => {
    const quote = bare("query-highlight-punct", {}, value());
    const step = /var\(--orz-foreground\) (\d+)%/.exec(
      flat(partCascaded(quote, "color")),
    )?.[1];
    expect(step).toBeDefined();
    const tint = share(
      partCascaded(value(), "background-color"),
      "var(--orz-primary)",
      "transparent",
    );
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const { rest, lit } = rowGrounds(tokens, scheme);
      const raised = inksOf(tokens, scheme)["muted-foreground-raised"];
      return (
        [
          [
            "field",
            surfacesOf(tokens, scheme).groove,
            tokens["muted-foreground"],
          ],
          ["rest", rest, raised],
          ["lit", lit, raised],
        ] as const
      ).map(([where, ground, quiet]) => ({
        name: `${name} ${where}`,
        ratio: contrast(
          mix(
            oklab(tokens.foreground),
            // Lit on dark, a row hands its quiet words the ink.
            where === "lit" && scheme === "dark"
              ? oklab(tokens.foreground)
              : oklab(quiet),
            Number(step) / 100,
          ),
          over(oklab(tokens.primary), tint, ground),
        ),
      }));
    });
    expect(under(rows)).toEqual([]);
  });

  it("say a value is not one in an ink that clears AA in the field and in a row, lit too", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const ink = oklab(inksOf(tokens, scheme)["warning-ink"]);
      const { rest, lit } = rowGrounds(tokens, scheme);
      // Lit on dark, the row hands the value the plain ink.
      const drawn = scheme === "dark" ? oklab(tokens.foreground) : ink;
      return [
        {
          name: `${name} field`,
          ratio: contrast(ink, surfacesOf(tokens, scheme).groove),
        },
        { name: `${name} rest`, ratio: contrast(ink, rest) },
        { name: `${name} lit`, ratio: contrast(drawn, lit) },
      ];
    });
    expect(under(rows)).toEqual([]);
    const lit = bare("query-box-option", { "aria-selected": "true" });
    for (const quiet of ["--orz-warning-ink", "--orz-muted-foreground"]) {
      expect(partCascaded(lit, quiet)).toBeUndefined();
      expect(partCascaded(lit, quiet, { dark: true })).toBe(
        "var(--orz-foreground)",
      );
    }
  });
});

it("a menu's words and quiet ones clear AA on a row in any state, in every palette", () => {
  const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
    const quiet = oklab(inksOf(tokens, scheme)["muted-foreground-raised"]);
    const ink = oklab(tokens["popover-foreground"]);
    return Object.entries(rowGrounds(tokens, scheme)).flatMap(
      ([state, ground]) => [
        { name: `${name} ${state} words`, ratio: contrast(ink, ground) },
        { name: `${name} ${state} quiet`, ratio: contrast(quiet, ground) },
      ],
    );
  });
  expect(under(rows)).toEqual([]);
});

describe("the chips", () => {
  /** A chip's fill: its colour mixed into the card on light and into the groove's floor on dark. */
  const shares = (chip: Element, fill: string, colour: string) => ({
    light: share(
      partCascaded(chip, fill),
      `var(--orz-${colour})`,
      "var(--orz-card)",
    ),
    dark: share(
      partCascaded(chip, fill, { dark: true }),
      `var(--orz-${colour})`,
      "var(--orz-color-groove)",
    ),
  });
  const ratios = (
    held: { light: number; dark: number },
    colours: [keyof Tokens, string][],
  ) =>
    PALETTES.flatMap(({ name, scheme, tokens }) => {
      const inks: Record<string, string> = {
        ...tokens,
        ...inksOf(tokens, scheme),
      };
      const { block, groove } = surfacesOf(tokens, scheme);
      return colours.map(([colour, ink]) => ({
        name: `${name} ${colour}`,
        ratio: contrast(
          oklab(inks[ink]),
          mix(
            oklab(tokens[colour]),
            scheme === "dark" ? groove : block,
            held[scheme],
          ),
        ),
      }));
    });
  const STATUSES: [keyof Tokens, string][] = [
    ["success", "success-ink"],
    ["warning", "warning-ink"],
    ["destructive", "destructive-ink"],
  ];

  it("of a ColorPicker clear AA in every palette", () => {
    const chip = bare("color-picker-chip", { "data-gamut": "srgb" });
    const held = shares(
      chip,
      "--orz-color-picker-chip-fill",
      "color-picker-chip",
    );
    expect(under(ratios(held, STATUSES))).toEqual([]);
  });

  it("of an import clear AA in every palette, a renamed theme's in the blue tag's ink", () => {
    const row = bare("theme-editor-import-row", { "data-status": "renamed" });
    const chip = bare("theme-editor-import-status", {}, row);
    const held = shares(
      chip,
      "--orz-theme-editor-status-fill",
      "theme-editor-status",
    );
    expect(
      under(ratios(held, [...STATUSES, ["tag-blue", "tag-blue"]])),
    ).toEqual([]);
  });

  it("of a terminal theme, and a group's count under the pointer, clear AA on the ink laid thin", () => {
    // `bg-tone-2` and `--orz-color-pressed` on a card, under the raised quiet ink.
    expect(partCascaded(bare("theme-editor-import-kind"), "color")).toBe(
      "var(--orz-muted-foreground-raised)",
    );
    expect(
      partCascaded(
        bare("theme-editor-group-toggle"),
        "--orz-muted-foreground",
        { hover: true },
      ),
    ).toBe("var(--orz-muted-foreground-raised)");
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const quiet = oklab(inksOf(tokens, scheme)["muted-foreground-raised"]);
      const card = oklab(tokens.card);
      return [
        {
          name: `${name} laid thin`,
          ratio: contrast(quiet, over(oklab(tokens.foreground), 0.08, card)),
        },
        {
          name: `${name} held`,
          ratio: contrast(quiet, pressed(tokens, scheme, card)),
        },
      ];
    });
    expect(under(rows)).toEqual([]);
  });
});
