// What a package's dist/contract.json holds: the parts, the class of each and of each value of
// its dimensions, the look that draws it or draws nothing on it, and what its base draws on its
// pseudo-elements; the looks, the parts each draws, its files, its own tokens and what it hands down
// to what its parts hold; every name's short name; and the tokens a skin may read, which are @orz/ui's.
// Worked out from its src/contract.ts, theme.css and the compiled looks, for build-css.ts to write
// and for the tests of what reads it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { shortName } from "../src/names/hash.ts";
import {
  dimensionsIn,
  lookIn,
  modifierClassName,
  namesIn,
  partClassName,
  partsIn,
} from "../src/names/shape.ts";
import type { ContractInput } from "../src/vite/contracts.ts";
import type { HandedDown, HandsDown } from "../src/vite/grounds.ts";
import type { PartPseudos } from "../src/vite/pseudos.ts";

const THEME = fileURLToPath(new URL("../theme.css", import.meta.url));

export interface ContractJson {
  version: 1;
  package: string;
  parts: Record<
    string,
    {
      class: string;
      look: string;
      dimensions: Record<
        string,
        { default?: string; values: Record<string, string> }
      >;
      /** The `::before` and `::after` its base file draws, a hit area above all, which a skin leaves to it. */
      pseudos?: PartPseudos;
      /** Its look draws nothing on it: words for a screen reader, a box round other parts, a mark on another part's element. */
      undrawn?: true;
    }
  >;
  looks: Record<
    string,
    {
      parts: string[];
      files: { base: string; look: string };
      /** The look's own tokens and their defaults, declared in its base file. */
      tokens: Record<string, string>;
      /** The tokens it sets again for what its parts hold, a surface's fill as their ground above all: a skin sets them once the look is off. */
      handsDown?: HandsDown[];
    }
  >;
  names: Record<string, string>;
  tokens: string[];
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

/** What build-css.ts reads of a package's stylesheets for its contract.json: a look or a part not in one of these has none. */
export interface SheetFacts {
  /** Each look's own tokens, from its base file. */
  tokens?: ReadonlyMap<string, Record<string, string>>;
  /** What the base files draw on each part's pseudo-elements. */
  pseudos?: ReadonlyMap<string, PartPseudos>;
  /** The parts a rule of the looks lands on: every other is marked `undrawn`, and none is without this. */
  drawn?: ReadonlySet<string>;
  /** What the looks hand down. */
  handedDown?: readonly HandedDown[];
}

/** A contract as dist/contract.json holds it. */
export function contractData(
  contract: ContractInput,
  { tokens, pseudos, drawn, handedDown = [] }: SheetFacts = {},
): ContractJson {
  const { CONTRACT, LOOKS } = contract;
  // theme.css is @orz/ui's, and so are the tokens every look reads.
  const own = contract.package === "@orz/ui";
  const parts: ContractJson["parts"] = {};
  for (const part of Object.keys(CONTRACT)) {
    const base = pseudos?.get(part);
    parts[part] = {
      class: partClassName(part),
      look: lookIn(contract, part),
      dimensions: Object.fromEntries(
        dimensionsIn(CONTRACT, part).map(
          ([dimension, { values, default: fallback }]) => [
            dimension,
            {
              ...(fallback === undefined ? {} : { default: fallback }),
              values: Object.fromEntries(
                values.map((value) => [
                  value,
                  modifierClassName(part, dimension, value),
                ]),
              ),
            },
          ],
        ),
      ),
      ...(base === undefined ? {} : { pseudos: base }),
      ...(drawn === undefined || drawn.has(part) ? {} : { undrawn: true }),
    };
  }
  const looks: ContractJson["looks"] = {};
  for (const look of LOOKS) {
    const handsDown = handedDown.flatMap(({ look: of, ...row }) =>
      of === look ? row : [],
    );
    looks[look] = {
      parts: partsIn(contract, look),
      files: { base: `css/${look}.base.css`, look: `css/${look}.css` },
      tokens: { ...tokens?.get(look) },
      ...(handsDown.length === 0 ? {} : { handsDown }),
    };
  }
  return {
    version: 1,
    package: contract.package,
    parts,
    looks,
    names: Object.fromEntries(
      namesIn(CONTRACT).map((name) => [name, shortName(name)]),
    ),
    tokens: own ? themeTokens() : [],
  };
}
