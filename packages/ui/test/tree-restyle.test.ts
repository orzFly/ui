import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type CompiledRule,
  classesIn,
  compiledCss,
  keyOf,
  pseudoArguments,
  subjectOf,
  utilityRules,
} from "./compiled-selectors.ts";

// Chromium restyles, on a toggle of a state, only the elements a rule over that state can reach,
// which it reads from the rule's subject. A Tree row's parts read its states through
// `group-data-…/tree-row:`, which Tailwind writes `.part:is(:where(.group\/tree-row)[data-…] *)`:
// the subject inside `:is()` is `*`, so the same attribute toggled on any element of the page,
// a Board's root or its cards say, restyled everything under that element (UI-507). A selectable
// item's icon was hidden by `… > :first-child:not([data-slot=tree-label])`, a subject naming
// nothing, which did the same for `data-selected` and `data-selecting`; and a cut or dragged
// row's icons faded by `… svg`, which reached every svg under whatever toggled `data-dragging`
// or `data-cut`, a Board's root say. The classes are compiled
// as an app compiles them and their selectors read as text, as happy-dom's matches() reads no
// descendant combinator inside `:is()`.

const SOURCE = readFileSync(
  join(import.meta.dirname, "..", "src/components/tree.tsx"),
  "utf8",
);

/** The variants' own scaffolding, keyed on the root and set once a page, not a row's state. */
const SCAFFOLDING = /^(:root|\[data-pointer\]) \*$/;

let rules: CompiledRule[];
beforeAll(async () => {
  rules = utilityRules(await compiledCss(classesIn(SOURCE)));
});

describe("Tree restyle on a state's toggle (UI-507)", () => {
  it("reads each row state from an ancestor, never through a subject of `*`", () => {
    const starred = rules
      .map((rule) => rule.selector)
      .filter((selector) =>
        pseudoArguments(selector).some((inside) => {
          const each = inside.trim();
          return (
            !SCAFFOLDING.test(each) && /\s/.test(each) && /(^|\s)\*$/.test(each)
          );
        }),
      );
    expect(starred).toEqual([]);
  });

  it("names its subject by a class or an attribute wherever a selector reads a state the page toggles", () => {
    // A subject that names nothing, or only a type, is left to a rule over what never toggles:
    // the parts' slots and the document's structure.
    const unnamed = rules
      .map((rule) => rule.selector)
      .filter((selector) => keyOf(subjectOf(selector)) !== "named")
      .filter((selector) => {
        const states = selector
          .replace(/\.(?:\\.|[\w-])+/g, ".class")
          .replace(/\[data-slot=[^\]]*\]/g, "")
          .replace(/:(first|last|only|nth)-child(\([^)]*\))?/g, "");
        return /\[|:(hover|focus|focus-visible|focus-within|active|checked|has|placeholder-shown)\b/.test(
          states,
        );
      });
    expect(unnamed).toEqual([]);
  });

  it("still reads the states the rows toggle", () => {
    const selectors = rules.map((rule) => rule.selector).join("\n");
    for (const state of [
      "[data-cut]",
      "[data-dragging]",
      "[data-selected]",
      "[data-selecting]",
      "[data-current]",
      "[data-renaming]",
      "[data-drop-target]",
      ":has( > [data-placed])",
    ])
      expect(selectors, state).toContain(state);
    // The icon that gives way to a placed checkbox, and the icons of a row cut or dragged.
    for (const [query, declaration] of [
      ["@container style(--tree-icon:hidden)", "visibility: hidden"],
      ["@container style(--tree-faded:1)", "opacity: 50%"],
    ])
      expect(
        rules.some(
          (rule) =>
            rule.at.includes(query ?? "") &&
            rule.declarations.includes(declaration ?? ""),
        ),
        query,
      ).toBe(true);
  });
});
