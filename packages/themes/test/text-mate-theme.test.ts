import { describe, expect, it } from "vitest";
import {
  defaultTheme,
  resolvePalette,
  settledSyntax,
  syntaxInk,
  type Tokens,
  textMateTheme,
} from "../src/index.ts";
import { contrast, srgb } from "../src/rgb.ts";
import { changeGroundsOf } from "../src/surfaces.ts";
import { pierreSyntax } from "../src/syntax.ts";
import { labOfValue, lchOf } from "../src/tag.ts";

const roles = {
  keyword: "#000001",
  string: "#000002",
  constant: "#000003",
  function: "#000004",
  type: "#000005",
  property: "#000006",
  parameter: "#000007",
};
const page = {
  foreground: "#111111",
  background: "#eeeeee",
  "muted-foreground": "#666666",
};

describe("textMateTheme", () => {
  const theme = textMateTheme("orz-test-light", "light", roles, page);
  const colourOf = (scope: string) =>
    theme.tokenColors.find((rule) => rule.scope.includes(scope))?.settings;

  it("names the theme and its side, with the page as the editor colours and a changed file's blue", () => {
    expect(theme.name).toBe("orz-test-light");
    expect(theme.type).toBe("light");
    expect(theme.colors).toEqual({
      "editor.foreground": "#111111",
      "editor.background": "#eeeeee",
      "gitDecoration.modifiedResourceForeground": "#0192eb",
    });
  });

  it("gives each role one rule over its scopes", () => {
    expect(
      Object.fromEntries(
        theme.tokenColors.map((rule) => [rule.settings.foreground, rule.scope]),
      ),
    ).toMatchObject({
      "#000001": ["keyword", "storage", "keyword.operator", "entity.name.tag"],
      "#000002": ["string", "string.regexp"],
      "#000003": [
        "constant.numeric",
        "constant.language",
        "variable.other.constant",
      ],
      "#000004": ["entity.name.function", "support.function"],
      "#000005": [
        "entity.name.type",
        "support.type",
        "entity.other.inherited-class",
      ],
      "#000006": [
        "variable.other.property",
        "meta.object-literal.key",
        "support.type.property-name",
        "entity.other.attribute-name",
      ],
      "#000007": ["variable.parameter"],
    });
  });

  it("writes comments in italic and punctuation plain, both muted", () => {
    expect(colourOf("comment")).toEqual({
      foreground: "#666666",
      fontStyle: "italic",
    });
    expect(colourOf("punctuation")).toEqual({ foreground: "#666666" });
  });

  it("survives a JSON round trip", () => {
    expect(JSON.parse(JSON.stringify(theme))).toEqual(theme);
  });
});

describe.each([
  ["light", "darker", "#18a46c", "#d52c36"],
  ["dark", "lighter", "#07c480", "#ff2e3f"],
] as const)("pierreSyntax, %s", (scheme, way, addition, deletion) => {
  const theme = pierreSyntax(`orz-test-${scheme}`, scheme, {
    ...page,
    "diff-addition": addition,
    "diff-deletion": deletion,
  });
  const colourOf = (scope: string) =>
    theme.tokenColors.find((rule) => rule.scope.includes(scope))?.settings
      .foreground;

  // Without them pierre tints a diff's lines from a brighter pair of its own
  // rather than its theme's, which these palettes' diff colours are.
  it("hands pierre the palette's diff colours with its own", () => {
    expect(theme.type).toBe(scheme);
    expect(theme.colors).toEqual({
      "editor.foreground": "#111111",
      "editor.background": "#eeeeee",
      "gitDecoration.addedResourceForeground": addition,
      "gitDecoration.deletedResourceForeground": deletion,
      "gitDecoration.modifiedResourceForeground":
        scheme === "light" ? "#0192eb" : "#69b1ff",
    });
  });

  // Scopes and their colours in @pierre/theme 2.1.0's pierre-light and
  // pierre-dark, among them identifiers, a const's name, operators, attribute
  // names, decorators and regexes, which a handful of role colours would draw
  // in another colour or not at all.
  it.each([
    ["keyword", "#d32a61", "#ff678d"],
    ["variable.other.readwrite", "#d47628", "#ffa359"],
    ["variable.other.constant", "#d5901c", "#ffab16"],
    ["keyword.operator.arithmetic", "#08c0ef", "#08c0ef"],
    ["entity.other.attribute-name", "#18a46c", "#60d199"],
    ["entity.name.function", "#693acf", "#9d6afb"],
    ["meta.decorator", "#1a85d4", "#69b1ff"],
    ["string.regexp", "#17a5af", "#64d1db"],
    ["comment", "#737373", "#737373"],
    ["punctuation", "#636363", "#636363"],
  ])(
    `draws %s no less far from its ground than pierre, ${way}, its hue kept`,
    (scope, light, dark) => {
      const published = scheme === "light" ? light : dark;
      const foreground = colourOf(scope);
      expect(foreground).toBeDefined();
      const [lightness, chroma, hue] = lchOf(labOfValue(foreground ?? ""));
      const [ownLightness, ownChroma, ownHue] = lchOf(labOfValue(published));
      if (scheme === "light")
        expect(lightness).toBeLessThanOrEqual(ownLightness);
      else expect(lightness).toBeGreaterThanOrEqual(ownLightness);
      if (ownChroma < 0.01) expect(chroma).toBeLessThan(0.01);
      else
        expect(Math.abs(((hue - ownHue + 540) % 360) - 180)).toBeLessThan(1.5);
    },
  );

  it("survives a JSON round trip", () => {
    expect(JSON.parse(JSON.stringify(theme))).toEqual(theme);
  });
});

describe("a syntax theme held to a palette", () => {
  const tokens = resolvePalette(defaultTheme, "dark")?.tokens as Tokens;
  const ink = syntaxInk(tokens, "dark");

  it("steps a colour that falls short on a block, and hands back one that reads", () => {
    const card = tokens.card;
    const on = (colour: string) =>
      contrast(srgb(labOfValue(colour)), srgb(labOfValue(card)));
    expect(on("#5c6370")).toBeLessThan(2.5);
    expect(ink.of("#5c6370")).toMatch(/^#[\da-f]{6}$/);
    expect(on(ink.of("#5c6370"))).toBeGreaterThanOrEqual(4.5);
    // No further than the hardest ground asks, on dark an added line, lighter than the block.
    const added = changeGroundsOf(tokens, "dark")["diff-addition"].line;
    const there = contrast(srgb(labOfValue(ink.of("#5c6370"))), srgb(added));
    expect(there).toBeGreaterThanOrEqual(4.5);
    expect(there).toBeLessThan(4.7);
    expect(ink.of("#fafafa")).toBe("#fafafa");
  });

  it("holds the rest where a diff's colour is in a form it cannot read", () => {
    const unread = syntaxInk(
      { ...tokens, "diff-addition": "rgb(7 196 128)" },
      "dark",
    );
    const drawn = srgb(labOfValue(unread.of("#5c6370")));
    expect(contrast(drawn, srgb(labOfValue(tokens.card)))).toBeGreaterThan(4.5);
  });

  it("leaves alone a colour on a ground of its own, and one that is no plain hex", () => {
    const rules = [
      { scope: "a", settings: { foreground: "#5c6370", fontStyle: "italic" } },
      { scope: ["b"], settings: { foreground: "#567" } },
      {
        scope: "c",
        settings: { foreground: "#24292e", background: "#f97583" },
      },
      { scope: "d", settings: { foreground: "#5c637080" } },
      { settings: {} },
    ];
    const held = settledSyntax({ name: "x", tokenColors: rules }, ink, "y");
    expect(held.name).toBe("y");
    expect(held.tokenColors).toEqual([
      {
        scope: "a",
        settings: { foreground: ink.of("#5c6370"), fontStyle: "italic" },
      },
      { scope: ["b"], settings: { foreground: ink.of("#556677") } },
      ...rules.slice(2),
    ]);
  });

  it("holds the icon of a changed file to 3:1, from the colour pierre would take", () => {
    const icon = (colors?: Record<string, string>) =>
      settledSyntax({ name: "x", type: "dark", colors }, ink).colors?.[
        "gitDecoration.modifiedResourceForeground"
      ];
    const own = { "gitDecoration.modifiedResourceForeground": "#5c6370" };
    const terminal = { "terminal.ansiBlue": "#6a7ec8" };
    const on = (colour = "") =>
      contrast(srgb(labOfValue(colour)), srgb(labOfValue(tokens.card)));
    expect(on("#5c6370")).toBeLessThan(3);
    expect(on(icon(own))).toBeGreaterThanOrEqual(3);
    expect(on(icon(own))).toBeLessThan(3.2);
    expect(icon({ ...terminal, ...own })).toBe(icon(own));
    expect(icon(terminal)).toBe(ink.mark("#6a7ec8"));
    expect(icon()).toBe("#69b1ff");
    // Not a form that can be stepped here.
    expect(
      icon({
        ...own,
        ...{ "gitDecoration.modifiedResourceForeground": "rgb(1 2 3)" },
      }),
    ).toBe("rgb(1 2 3)");
  });
});
