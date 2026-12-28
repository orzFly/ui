import { describe, expect, it } from "vitest";
import {
  compiledParts,
  keyOf,
  pseudoArguments,
  statesIn,
  subjectOf,
  utilityRules,
} from "./compiled-selectors.ts";

// Chromium restyles, on a toggle of a state, only the elements a rule over that state can reach,
// which it reads from the rule's subject. A Tree row's parts read its states through
// `group-data-…/tree-row:`, which Tailwind wrote `.part:is(:where(.group\/tree-row)[data-…] *)`:
// the subject inside `:is()` was `*`, so the same attribute toggled on any element of the page,
// a Board's root or its cards say, restyled everything under that element (UI-507). A selectable
// item's icon was hidden by `… > :first-child:not([data-slot=tree-label])`, a subject naming
// nothing, which did the same for `data-selected` and `data-selecting`; and a cut or dragged
// row's icons faded by `… svg`, which reached every svg under whatever toggled `data-dragging`
// or `data-cut`, a Board's root say. The look is tree.css and tree.base.css, read as the build
// ships them and their selectors read as text, as both ways of writing one match the same elements.

/**
 * The variants' own scaffolding, keyed on the root and set once a page, not a row's state. So is a
 * `dir`: whatever stands under one that changes is laid out again as it is.
 */
const SCAFFOLDING =
  /^(:root|\[data-pointer\]|(\[dir="?rtl"?\] ?)(\[dir="?ltr"?\])?) ?\*$/;

// Compiled as the file loads: `compiledParts` compiles every look in src/css/, and inside a test
// it runs into the test's timeout.
const COMPILED = compiledParts();
const rules = ["tree.base.css", "tree.css"].flatMap((file) =>
  utilityRules(COMPILED.get(file) ?? "", { layers: true }),
);
const selectors = rules.map((rule) => rule.selector);

describe("Tree restyle on a state's toggle (UI-507)", () => {
  it("compiles the tree's look", () => {
    expect(selectors).toContain(".orz-tree-row[data-cut] .orz-tree-label");
  });

  it("reads each row state from an ancestor, never through a subject of `*`", () => {
    // One that reads no state, `:not(.orz-button *)` round a row's icons, restyles nothing.
    const starred = selectors.filter((selector) =>
      pseudoArguments(selector).some((inside) => {
        const each = inside.trim();
        return (
          !SCAFFOLDING.test(each) &&
          /\s/.test(each) &&
          /(^|\s)\*$/.test(each) &&
          statesIn(each).length > 0
        );
      }),
    );
    expect(starred).toEqual([]);
  });

  it("names its subject by a class or an attribute wherever a selector reads a state the page toggles", () => {
    // A subject that names nothing, or only a type, is left to a rule over what never toggles:
    // the parts' classes, set as they are drawn, and the document's structure.
    const unnamed = selectors
      .filter((selector) => keyOf(subjectOf(selector)) !== "named")
      .filter((selector) => {
        const states = selector
          .replace(/\[class[*^$~|]?=[^\]]*\]/g, "")
          .replace(/\.(?:\\.|[\w-])+/g, ".class")
          .replace(/:(first|last|only|nth)-child(\([^)]*\))?/g, "");
        return /\[|:(hover|focus|focus-visible|focus-within|active|checked|has|placeholder-shown)\b/.test(
          states,
        );
      });
    expect(unnamed).toEqual([]);
  });

  it("still reads the states the rows toggle", () => {
    const text = selectors.join("\n");
    for (const state of [
      "[data-cut]",
      "[data-dragging]",
      "[data-selected]",
      "[data-selecting]",
      "[data-current]",
      "[data-renaming]",
      "[data-drop-target]",
      ":has( > .orz-tree-select[data-placed])",
    ])
      expect(text, state).toContain(state);
    // The icon that gives way to a placed checkbox, and the icons of a row cut or dragged.
    for (const [query, declaration] of [
      ["@container style(--orz-tree-icon:hidden)", /^visibility:\s*hidden$/],
      ["@container style(--orz-tree-faded:1)", /^opacity:\s*(0?\.5|50%)$/],
    ] as const)
      expect(
        rules.some(
          (rule) =>
            rule.at.some((at) => at.replace(/:\s+/g, ":") === query) &&
            rule.declarations.some((each) => declaration.test(each)),
        ),
        query,
      ).toBe(true);
  });
});
