// Holds the skin to the looks it turns off (unstyled.ts), as the build ends: a look turned off
// and not drawn leaves its parts bare, and one drawn while its default is on is drawn twice. It
// reads looks, not parts: a part of a look turned off that the skin leaves out is found by looking.
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import postcss, { type Container, type Document, type Rule } from "postcss";
import selectorParser from "postcss-selector-parser";
import type { Plugin } from "vite";
import {
  dimensionsIn,
  lookIn,
  modifierClassName,
  partClassName,
} from "../../../packages/ui/src/names/shape.ts";
import {
  appContracts,
  type ContractInput,
  mergeContracts,
} from "../../../packages/ui/src/vite/contracts.ts";

export interface SkinSelector {
  /** `keys.css:41`. */
  at: string;
  /** The orz parts in the last compound that names one: what the rule lands on. */
  parts: readonly string[];
}

export function coverageProblems({
  unstyled,
  lookOf,
  loaded,
  skin,
  defaults,
}: {
  unstyled: readonly string[];
  /** The look that draws each part. */
  lookOf: ReadonlyMap<string, string>;
  /** Looks whose base file the build loaded. */
  loaded: ReadonlySet<string>;
  skin: readonly SkinSelector[];
  /** Looks a rule of the output's orz.default lands on. */
  defaults: ReadonlySet<string>;
}): string[] {
  const off = new Set(unstyled);
  const drawn = new Set<string>();
  const problems: string[] = [];
  for (const { at, parts } of skin) {
    const looks = parts.map((part) => lookOf.get(part) ?? part);
    for (const look of looks) drawn.add(look);
    // An element of two parts is the skin's to draw where one of them is.
    if (parts.length > 0 && !looks.some((look) => off.has(look)))
      problems.push(
        `drafting: ${at} draws "${parts[0]}", but the "${looks[0]}" look is on; turn it off, or start from a part whose look is off`,
      );
  }
  for (const look of unstyled) {
    if (!loaded.has(look))
      problems.push(
        `drafting: unstyled.ts lists "${look}", which no page loads`,
      );
    if (!drawn.has(look))
      problems.push(
        `drafting: "${look}" is off and the skin draws none of its parts; draw it, or take it out of unstyled.ts`,
      );
    if (defaults.has(look))
      problems.push(
        `drafting: the output draws "${look}" in orz.default, though its look is off; a stylesheet brings the default looks back`,
      );
  }
  return problems;
}

/** The parts a selector lands on: those in its last compound that names one, `:is()` read through. */
export function landsOn(
  selector: selectorParser.Selector,
  partOf: (className: string) => string | undefined,
): string[] {
  const compounds: selectorParser.Node[][] = [[]];
  selector.each((node) => {
    if (node.type === "combinator") compounds.push([]);
    else compounds.at(-1)?.push(node);
  });
  for (const compound of compounds.reverse()) {
    const parts = compound.flatMap((node) => {
      if (node.type === "class") return partOf(node.value) ?? [];
      // `:not()` and `:has()` say what the element is not, or holds, not what it is.
      return node.type === "pseudo" && /^:(?:is|where)$/.test(node.value)
        ? node.nodes.flatMap((inner) => landsOn(inner, partOf))
        : [];
    });
    if (parts.length > 0) return parts;
  }
  return [];
}

/** The part each class of the contracts is of, by its readable name. */
function partsByClass(contracts: readonly ContractInput[]) {
  const parts = new Map<string, string>();
  for (const { CONTRACT } of contracts)
    for (const part of Object.keys(CONTRACT)) {
      parts.set(partClassName(part), part);
      for (const [dimension, { values }] of dimensionsIn(CONTRACT, part))
        for (const value of values)
          parts.set(modifierClassName(part, dimension, value), part);
    }
  return parts;
}

/** `orz.default`, for a rule in it however its `@layer`s nest. */
function layerOf(rule: Rule): string {
  const names: string[] = [];
  let parent: Container | Document | undefined = rule.parent;
  while (parent) {
    if (parent.type === "atrule" && "name" in parent && parent.name === "layer")
      names.unshift(String((parent as postcss.AtRule).params));
    parent = parent.parent as Container | Document | undefined;
  }
  return names.join(".");
}

/** Holds the skin to the looks it turns off. Runs in `vite build` only. */
export function coverage({
  skin,
  unstyled,
  contracts,
}: {
  /** The directory of the skin's stylesheets. */
  skin: string;
  unstyled: readonly string[];
  contracts: readonly ContractInput[];
}): Plugin {
  return {
    name: "orz-docs:drafting-coverage",
    apply: "build",
    // Vite has written every stylesheet into the bundle by then.
    enforce: "post",
    generateBundle(_options, bundle) {
      const lookOf = new Map(
        contracts.flatMap((contract) =>
          Object.keys(contract.CONTRACT).map((part): [string, string] => [
            part,
            lookIn(contract, part),
          ]),
        ),
      );
      const { shorts } = mergeContracts(appContracts(undefined, contracts));
      const byClass = partsByClass(contracts);
      const partOf = (name: string) => byClass.get(shorts.get(name) ?? name);
      const eachSelector = (
        css: string,
        read: (parts: string[], rule: Rule) => void,
      ) =>
        postcss.parse(css).walkRules((rule) => {
          for (const selector of selectorParser().astSync(rule.selector).nodes)
            read(landsOn(selector, partOf), rule);
        });

      const selectors: SkinSelector[] = [];
      for (const file of readdirSync(skin).sort())
        eachSelector(readFileSync(join(skin, file), "utf8"), (parts, rule) => {
          selectors.push({
            at: `${file}:${rule.source?.start?.line ?? 1}`,
            parts,
          });
        });

      const defaults = new Set<string>();
      for (const output of Object.values(bundle))
        if (output.type === "asset" && output.fileName.endsWith(".css"))
          eachSelector(String(output.source), (parts, rule) => {
            if (layerOf(rule) !== "orz.default") return;
            for (const part of parts) defaults.add(lookOf.get(part) ?? part);
          });

      const loaded = new Set(
        [...this.getModuleIds()].flatMap((id) => {
          const file = basename(id.split("?")[0] ?? "");
          return file.endsWith(".base.css")
            ? file.slice(0, -".base.css".length)
            : [];
        }),
      );

      const problems = coverageProblems({
        unstyled,
        lookOf,
        loaded,
        skin: selectors,
        defaults,
      });
      if (problems.length > 0) this.error(problems.join("\n"));
    },
  };
}
