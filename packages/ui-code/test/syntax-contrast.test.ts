// @vitest-environment node
// The themes of pierre's collection the palettes name, as useSyntaxTheme hands them to pierre: read
// with pierre's own resolver, as the collection is no part of @orz/themes, whose test measures the
// syntax drawn for a palette.
import { DEFAULT_SYNTAX, syntaxInk } from "@orz/themes";
import { resolveTheme } from "@pierre/diffs";
import { beforeAll, describe, expect, it } from "vitest";
import { contrast, painted, type Rgb, srgb } from "../../themes/src/rgb.ts";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import { ensureHeldTheme, loadPierre } from "../src/syntax-registry.ts";

interface Rule {
  scope?: string | string[];
  settings?: { foreground?: string; background?: string };
}

const rulesOf = async (name: string): Promise<Rule[]> => {
  const theme = await resolveTheme(name, "shiki-wasm");
  if (!("textmate" in theme)) throw new Error(`${name} is no TextMate theme`);
  return (theme.textmate as { settings: Rule[] }).settings;
};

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

describe("a syntax theme a palette names", () => {
  beforeAll(loadPierre);

  it("clears 4.5:1 wherever code is drawn, in every palette that names one", async () => {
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
