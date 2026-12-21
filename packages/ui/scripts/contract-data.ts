// What dist/contract.json holds: the parts, the class of each and of each value of its
// dimensions, its files, every name's short name, and the tokens a skin may read. Worked out
// from src/contract.ts and theme.css, for scripts/build-css.ts to write and for the tests of
// what reads it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import {
  CONTRACT,
  DRAWN_BY,
  dimensionsOf,
  modifierName,
  NAMES,
  type PartName,
  partName,
  RESERVED_PREFIXES,
} from "../src/contract.ts";
import { shortName } from "../src/names/hash.ts";

const THEME = fileURLToPath(new URL("../theme.css", import.meta.url));

export interface ContractJson {
  version: 1;
  package: "@orz/ui";
  parts: Record<
    string,
    {
      class: string;
      dimensions: Record<
        string,
        { default?: string; values: Record<string, string> }
      >;
      files: { base?: string; look?: string };
    }
  >;
  names: Record<string, string>;
  tokens: string[];
  reserved: string[];
}

/**
 * The variables every page that loads theme.css has: those of its `@theme static` blocks, which
 * Tailwind writes out whatever the app uses, and the palette's, declared on `:root` and `.dark`.
 * An `@theme inline` variable never reaches the page, and a plain `@theme` one only when the app
 * uses it.
 */
export function themeTokens(css = readFileSync(THEME, "utf8")): string[] {
  const tokens = new Set<string>();
  const root = postcss.parse(css);
  root.walkAtRules("theme", (rule) => {
    if (!rule.params.split(/\s+/).includes("static")) return;
    rule.walkDecls(/^--/, (decl) => {
      tokens.add(decl.prop);
    });
  });
  root.walkRules((rule) => {
    if (
      !rule.selectors.some((s) => s.trim() === ":root" || s.trim() === ".dark")
    ) {
      return;
    }
    for (const node of rule.nodes) {
      if (node.type === "decl" && node.prop.startsWith("--"))
        tokens.add(node.prop);
    }
  });
  return [...tokens].sort();
}

export function contractData(): ContractJson {
  const parts: ContractJson["parts"] = {};
  for (const part of Object.keys(CONTRACT) as PartName[]) {
    const own = DRAWN_BY[part] === undefined;
    parts[part] = {
      class: partName(part),
      dimensions: Object.fromEntries(
        dimensionsOf(part).map(([dimension, { values, default: fallback }]) => [
          dimension,
          {
            ...(fallback === undefined ? {} : { default: fallback }),
            values: Object.fromEntries(
              values.map((value) => [
                value,
                modifierName(part, dimension, value),
              ]),
            ),
          },
        ]),
      ),
      files: own
        ? { base: `css/${part}.base.css`, look: `css/${part}.css` }
        : {},
    };
  }
  return {
    version: 1,
    package: "@orz/ui",
    parts,
    names: Object.fromEntries(NAMES.map((name) => [name, shortName(name)])),
    tokens: themeTokens(),
    reserved: [...RESERVED_PREFIXES],
  };
}
