import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { compiledFile } from "./part-css.ts";

// The looks drawn the other way round where they stand in a layout read from the right: whatever
// is before a row's words is at the right there and what follows them at the left, so no rule of
// theirs names a left or a right.

const MIRRORED = ["file-tree", "filter-menu", "tree"];

/** The rules that do mean a side of the window, each by what its selector holds. */
const SIDED = [
  // The side Radix has placed a surface on.
  "[data-side=",
  // Off the window's top, wherever it is across.
  ".orz-tree-drag-image",
];

const SIDE =
  /^(?:left|right|(?:padding|margin|border)-(?:left|right)(?:-\w+)?|border-(?:top|bottom)-(?:left|right)-radius)$/;

const swapped = (side: string) =>
  side.replace(/left|right/, (at) => (at === "left" ? "right" : "left"));

/** The declarations of a side the other side has no like of in the same rule. */
function sided(file: string): string[] {
  const found: string[] = [];
  postcss.parse(compiledFile(file)).walkDecls((decl) => {
    const { parent, prop, value } = decl;
    if (parent?.type !== "rule") return;
    const { selector, nodes } = parent as postcss.Rule;
    if (SIDED.some((held) => selector.includes(held))) return;
    const both = nodes.some(
      (other) =>
        other.type === "decl" &&
        other.prop === swapped(prop) &&
        other.value === value,
    );
    const aligned = prop === "text-align" && /left|right/.test(value);
    if (aligned || (SIDE.test(prop) && !both))
      found.push(`${selector} { ${prop}: ${value} }`);
  });
  return found;
}

describe("a look drawn the other way round from the right", () => {
  it.each(MIRRORED.flatMap((look) => [`${look}.css`, `${look}.base.css`]))(
    "names no left or right in %s",
    (file) => {
      expect(sided(file)).toEqual([]);
    },
  );
});
