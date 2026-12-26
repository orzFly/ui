// @vitest-environment node
// The themes of pierre's collection the palettes name, as useSyntaxTheme hands them to pierre: read
// with pierre's own resolver, as the collection is no part of @orz/themes, whose test measures the
// syntax drawn for a palette.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_SYNTAX, syntaxInk } from "@orz/themes";
import { getHighlighterThemeStyles, resolveTheme } from "@pierre/diffs";
import { beforeAll, describe, expect, it } from "vitest";
import { contrast, painted, type Rgb, srgb } from "../../themes/src/rgb.ts";
import {
  CHANGES,
  changeGroundsOf,
  LINE_SHARE,
  surfacesOf,
} from "../../themes/src/surfaces.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import { ensureHeldTheme, loadPierre } from "../src/syntax-registry.ts";

interface Rule {
  scope?: string | string[];
  settings?: { foreground?: string; background?: string };
}

const textMateOf = async (name: string) => {
  const theme = await resolveTheme(name, "shiki-wasm");
  if (!("textmate" in theme)) throw new Error(`${name} is no TextMate theme`);
  return theme.textmate as unknown as { settings: Rule[] };
};
const rulesOf = async (name: string) => (await textMateOf(name)).settings;

const named = resolvedPalettes.flatMap(({ name, tokens, scheme, syntax }) => {
  const theme = syntax ?? DEFAULT_SYNTAX[scheme];
  return typeof theme === "string" ? [{ name, tokens, scheme, theme }] : [];
});

/** Every colour the rules of `theme` draw words in, on each ground of a palette. */
const measured = (rules: Rule[], name: string, grounds: [string, Rgb][]) =>
  rules.flatMap(({ scope, settings }) => {
    const { foreground, background } = settings ?? {};
    if (!/^#[\da-f]{6}$/i.test(foreground ?? "") || background !== undefined)
      return [];
    return grounds.map(([on, ground]) => ({
      name: `${name} ${on} ${foreground} ${scope}`,
      ratio: contrast(painted(foreground as string, ground), ground),
    }));
  });

// changeGroundsOf works out what pierre draws from outside its shadow root: by the shares its own
// sheet mixes a tint with, over the properties code-block.css hands it.
describe("pierre's sheet", () => {
  const sheet = readFileSync(
    join(import.meta.dirname, "../node_modules/@pierre/diffs/dist/style.js"),
    "utf8",
  );

  it("mixes a changed line and its number by the shares the themes count on", () => {
    const shares = [...sheet.matchAll(/--mix-light:(\d+)%;--mix-dark:(\d+)%/g)]
      .slice(-2)
      .map(([, light, dark]) => [100 - Number(light), 100 - Number(dark)]);
    expect(shares).toEqual(
      (["number", "line"] as const).map((part) => [
        Math.round(LINE_SHARE.light[part] * 100),
        Math.round(LINE_SHARE.dark[part] * 100),
      ]),
    );
  });

  it("marks a changed word, and reads each property the look sets", () => {
    for (const name of [
      "[data-diff-span]",
      "[data-no-newline]",
      "[data-prev-name]",
      "[data-change-icon=file]",
      "--diffs-fg-number-override",
      ...["addition", "deletion"].flatMap((change) => [
        `[data-line-type=change-${change}]`,
        `--diffs-${change}-color-override`,
        `--diffs-bg-${change}-override`,
        `--diffs-bg-${change}-number-override`,
        `--diffs-bg-${change}-emphasis-override`,
      ]),
    ])
      expect(sheet, name).toContain(name);
  });
});

/** The colour pierre is handed for the icon of a changed file, as it writes it on its container. */
const modifiedIn = (theme: unknown) =>
  /--diffs-modified-color:([^;]+);/.exec(
    getHighlighterThemeStyles({
      theme: "shown",
      highlighter: { name: "shiki", getTheme: () => theme } as never,
    }),
  )?.[1];

describe("the icon of a changed file in pierre's own header", () => {
  beforeAll(loadPierre);

  it("clears 3:1 on a block and on the page, in every palette", async () => {
    const below: string[] = [];
    let published = 0;
    for (const { name, tokens, scheme, syntax } of resolvedPalettes) {
      const on = surfacesOf(tokens, scheme);
      const least = (icon: string | undefined) =>
        icon === undefined
          ? 0
          : Math.min(
              ...(["block", "paper"] as const).map((each) => {
                const ground = srgb(on[each]);
                return contrast(painted(icon, ground), ground);
              }),
            );
      let theme: unknown = syntax;
      if (typeof syntax !== "object") {
        const from = syntax ?? DEFAULT_SYNTAX[scheme];
        const held = ensureHeldTheme(from, syntaxInk(tokens, scheme));
        theme = await textMateOf(held);
        if (least(modifiedIn(await textMateOf(from))) < 3) published++;
      }
      const icon = modifiedIn(theme);
      if (least(icon) < 3)
        below.push(`${name} ${icon} ${least(icon).toFixed(2)}`);
    }
    expect(below).toEqual([]);
    // What holds them: as published some of the collection's fall short.
    expect(published).toBeGreaterThan(3);
  });
});

describe("a syntax theme a palette names", () => {
  beforeAll(loadPierre);

  it("clears 4.5:1 wherever code is drawn, a diff's changed words included, in every palette that names one", async () => {
    expect(named.length).toBeGreaterThan(20);
    let published = 0;
    const below: string[] = [];
    for (const { name, tokens, scheme, theme } of named) {
      const on = surfacesOf(tokens, scheme);
      const grounds = (
        scheme === "dark"
          ? (["block", "paper", "field", "groove"] as const)
          : (["block", "paper", "field"] as const)
      ).map((each): [string, Rgb] => [each, srgb(on[each])]);
      for (const under of ["block", "paper"] as const) {
        const changed = changeGroundsOf(tokens, scheme, on[under]);
        for (const change of CHANGES)
          for (const part of ["line", "word"] as const)
            grounds.push([
              `${part} of ${change} on ${under}`,
              srgb(changed[change][part]),
            ]);
      }
      const held = ensureHeldTheme(theme, syntaxInk(tokens, scheme));
      const rows = measured(await rulesOf(held), name, grounds);
      expect(rows.length, name).toBeGreaterThan(10);
      below.push(
        ...rows
          .filter(({ ratio }) => ratio < 4.5)
          .map((row) => `${row.name} ${row.ratio.toFixed(2)}`),
      );
      published += measured(await rulesOf(theme), name, grounds).filter(
        ({ ratio }) => ratio < 4.5,
      ).length;
    }
    expect(below).toEqual([]);
    // What holds them: as published hundreds fall short.
    expect(published).toBeGreaterThan(100);
  });
});
