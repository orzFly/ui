// @vitest-environment node
import { builtinThemes, type TextMateTheme } from "@orz/themes";
import { registerCustomTheme } from "@pierre/diffs";
import { beforeAll, describe, expect, it } from "vitest";
import { pierreJson, themeColours } from "../scripts/gen-json-colours.ts";
import { JSON_SCOPES } from "../src/lib/json-colour-table.ts";
import {
  JSON_ROLES,
  type JsonColours,
  type JsonRole,
  KEY_DEPTHS,
} from "../src/lib/json-roles.ts";
import { tokenColour } from "../src/lib/text-mate.ts";

// Every theme a built-in palette draws for itself: on a side, on one of its
// variants, and on its AMOLED form, which is the variant of that id.
const drawn = new Map<string, TextMateTheme>();
for (const theme of builtinThemes) {
  for (const side of [theme.light, theme.dark]) {
    for (const holder of [side, ...Object.values(side?.variants ?? {})]) {
      const syntax = holder?.syntax;
      if (typeof syntax === "object") drawn.set(syntax.name, syntax);
    }
  }
}

const key = (theme: { colors: Record<string, string> }) =>
  theme.colors["editor.foreground"];

/** A small theme pinning one rule of the matcher, its fallback colour #000000. */
function pin(
  name: string,
  tokenColors: { scope: string | string[]; foreground: string }[],
): TextMateTheme {
  return {
    name: `orz-test-${name}`,
    type: "light",
    colors: { "editor.foreground": "#000000", "editor.background": "#ffffff" },
    tokenColors: tokenColors.map(({ scope, foreground }) => ({
      // A string with commas is how TextMate writes several selectors too.
      scope: scope as string[],
      settings: { foreground },
    })),
  };
}

const PINNED = {
  // A selector with an ancestor outweighs one without, and a scope's own
  // rule its prefix's.
  descendant: pin("descendant", [
    { scope: "support.type.property-name", foreground: "#111111" },
    {
      scope: "meta.structure.dictionary.json support.type.property-name",
      foreground: "#222222",
    },
    { scope: "string", foreground: "#333333" },
    { scope: "string.quoted", foreground: "#444444" },
  ]),
  // `>` takes the direct parent only: a comma sits right in an object's
  // value, a colon too, never right in the object.
  child: pin("child", [
    {
      scope:
        "meta.structure.dictionary.value.json > punctuation.separator.dictionary.pair",
      foreground: "#555555",
    },
    {
      scope:
        "meta.structure.dictionary.json > punctuation.separator.dictionary.key-value",
      foreground: "#565656",
    },
  ]),
  // The later of two equal rules wins; a comma-separated string is several
  // selectors; a token no rule covers keeps editor.foreground.
  order: pin("order", [
    { scope: ["constant.numeric"], foreground: "#666666" },
    { scope: ["constant.numeric"], foreground: "#777777" },
    {
      scope: "punctuation.separator.dictionary.key-value, constant.language",
      foreground: "#888888",
    },
  ]),
  // An exclusion is not followed: that selector matches nothing.
  exclusion: pin("exclusion", [
    { scope: "string -string.quoted", foreground: "#999999" },
  ]),
};

let highlighter: Awaited<ReturnType<typeof pierreJson>>;

beforeAll(async () => {
  for (const theme of [...drawn.values(), ...Object.values(PINNED)]) {
    registerCustomTheme(theme.name, () => Promise.resolve(theme));
  }
  highlighter = await pierreJson([
    ...drawn.keys(),
    ...Object.values(PINNED).map((theme) => theme.name),
  ]);
}, 60_000);

type Role = Exclude<JsonRole, "key">;
const ROLES = JSON_ROLES.filter((role): role is Role => role !== "key");

/** What the matcher reads off `theme` for each kind, keys at every depth. */
function matched(theme: TextMateTheme) {
  return {
    keys: JSON_SCOPES.key.map((scopes) => tokenColour(theme, scopes)),
    ...(Object.fromEntries(
      ROLES.map((role) => [role, tokenColour(theme, JSON_SCOPES[role])]),
    ) as Record<Role, string>),
  };
}

/** What pierre draws, in the same shape. */
function drawnBy(name: string) {
  const { key: keys, ...roles }: JsonColours = themeColours(highlighter, name);
  return {
    keys:
      typeof keys === "string"
        ? Array.from({ length: KEY_DEPTHS }, () => keys)
        : [...keys],
    ...roles,
  };
}

describe("tokenColour", () => {
  it("finds a theme for every palette that draws its own", () => {
    expect(drawn.size).toBeGreaterThan(0);
  });

  it.each([...drawn.keys()])("colours JSON under %s as pierre does", (name) => {
    const theme = drawn.get(name) as TextMateTheme;
    expect(matched(theme)).toEqual(drawnBy(name));
  });

  it("matches the selector rules as pierre does", () => {
    for (const theme of Object.values(PINNED)) {
      expect(matched(theme), theme.name).toEqual(drawnBy(theme.name));
    }
  });

  it("takes an ancestor and a longer scope over the bare one", () => {
    const colours = matched(PINNED.descendant);
    expect(colours.keys[0]).toBe("#222222");
    expect(colours.string).toBe("#444444");
  });

  it("takes > for the direct parent only", () => {
    const colours = matched(PINNED.child);
    expect(colours.comma).toBe("#555555");
    expect(colours.colon).toBe(key(PINNED.child));
  });

  it("lets the later rule win and splits a selector list", () => {
    const colours = matched(PINNED.order);
    expect(colours.number).toBe("#777777");
    expect(colours.colon).toBe("#888888");
    expect(colours.bool).toBe("#888888");
    expect(colours.comma).toBe(key(PINNED.order));
  });

  it("follows no exclusion", () => {
    expect(matched(PINNED.exclusion).string).toBe(key(PINNED.exclusion));
  });
});
