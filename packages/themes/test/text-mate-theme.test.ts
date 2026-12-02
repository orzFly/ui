import { describe, expect, it } from "vitest";
import { textMateTheme } from "../src/index.ts";
import { pierreLightSyntax } from "../src/syntax.ts";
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

  it("names the theme and its side, with the page as the editor colours", () => {
    expect(theme.name).toBe("orz-test-light");
    expect(theme.type).toBe("light");
    expect(theme.colors).toEqual({
      "editor.foreground": "#111111",
      "editor.background": "#eeeeee",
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

describe("pierreLightSyntax", () => {
  const theme = pierreLightSyntax("orz-test-light", {
    ...page,
    "diff-addition": "#18a46c",
    "diff-deletion": "#d52c36",
  });
  const colourOf = (scope: string) =>
    theme.tokenColors.find((rule) => rule.scope.includes(scope))?.settings
      .foreground;

  // Without them pierre tints a diff's lines from a brighter pair of its own
  // rather than pierre-light's, which these palettes' diff colours are.
  it("hands pierre the palette's diff colours with its own", () => {
    expect(theme.type).toBe("light");
    expect(theme.colors).toEqual({
      "editor.foreground": "#111111",
      "editor.background": "#eeeeee",
      "gitDecoration.addedResourceForeground": "#18a46c",
      "gitDecoration.deletedResourceForeground": "#d52c36",
    });
  });

  // Scopes and their colours in @pierre/theme 2.1.0's pierre-light, among
  // them identifiers, a const's name, operators, attribute names, decorators
  // and regexes, which a handful of role colours would draw in another colour
  // or not at all.
  it.each([
    ["keyword", "#d32a61"],
    ["variable.other.readwrite", "#d47628"],
    ["variable.other.constant", "#d5901c"],
    ["keyword.operator.arithmetic", "#08c0ef"],
    ["entity.other.attribute-name", "#18a46c"],
    ["meta.decorator", "#1a85d4"],
    ["string.regexp", "#17a5af"],
    ["comment", "#737373"],
  ])("draws %s in pierre-light's %s, its hue kept", (scope, published) => {
    const foreground = colourOf(scope);
    expect(foreground).toBeDefined();
    const [lightness, chroma, hue] = lchOf(labOfValue(foreground ?? ""));
    const [ownLightness, ownChroma, ownHue] = lchOf(labOfValue(published));
    expect(lightness).toBeLessThanOrEqual(ownLightness);
    if (ownChroma < 0.01) expect(chroma).toBeLessThan(0.01);
    else expect(Math.abs(((hue - ownHue + 540) % 360) - 180)).toBeLessThan(1.5);
  });

  it("survives a JSON round trip", () => {
    expect(JSON.parse(JSON.stringify(theme))).toEqual(theme);
  });
});
