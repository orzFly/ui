// What dist/contract.json holds: the parts, the class of each and of each value of its
// dimensions and the look that draws it; the looks, the parts each draws, its files and its own
// tokens; every name's short name; and the tokens a skin may read. Worked out
// from src/contract.ts and theme.css, for scripts/build-css.ts to write and for the tests of
// what reads it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import {
  CONTRACT,
  dimensionsOf,
  LOOKS,
  type LookName,
  lookOf,
  modifierName,
  NAMES,
  type PartName,
  partName,
  partsOf,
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
      look: string;
      dimensions: Record<
        string,
        { default?: string; values: Record<string, string> }
      >;
    }
  >;
  looks: Record<
    string,
    {
      parts: string[];
      files: { base: string; look: string };
      /** The look's own tokens and their defaults, declared in its base file. */
      tokens: Record<string, string>;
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

/**
 * The contract as dist/contract.json holds it. `lookTokens` gives each look's own tokens, read
 * from its compiled base file by build-css.ts; a look not in it has none.
 */
export function contractData(
  lookTokens: ReadonlyMap<string, Record<string, string>> = new Map(),
): ContractJson {
  const parts: ContractJson["parts"] = {};
  for (const part of Object.keys(CONTRACT) as PartName[]) {
    parts[part] = {
      class: partName(part),
      look: lookOf(part),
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
    };
  }
  const looks: ContractJson["looks"] = {};
  for (const look of LOOKS as readonly LookName[]) {
    looks[look] = {
      parts: partsOf(look),
      files: { base: `css/${look}.base.css`, look: `css/${look}.css` },
      tokens: { ...lookTokens.get(look) },
    };
  }
  return {
    version: 1,
    package: "@orz/ui",
    parts,
    looks,
    names: Object.fromEntries(NAMES.map((name) => [name, shortName(name)])),
    tokens: themeTokens(),
    reserved: [...RESERVED_PREFIXES],
  };
}
