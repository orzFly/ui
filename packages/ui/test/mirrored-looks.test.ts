import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { ROOT } from "./compile-looks.ts";
import { compiledFile, partCascaded } from "./part-css.ts";

// The looks drawn the other way round where they stand in a layout read from the right: whatever
// is before a row's words is at the right there and what follows them at the left, so no rule of
// theirs names a left or a right.

const MIRRORED = [
  "dialog",
  "dropdown-menu",
  "file-tree",
  "filter-menu",
  "hover-card",
  "menu-sheet",
  "popover",
  "radio-group",
  "segmented-control",
  "select",
  "sheet",
  "slider",
  "switch",
  "tabs",
  "toolbar",
  "tooltip",
  "tree",
];

/** The rules that do mean a side of the window, each by what its selector holds. */
const SIDED = [
  // The side Radix has placed a surface on.
  "[data-side=",
  // Off the window's top, wherever it is across.
  ".orz-tree-drag-image",
  // The side of the window the app put a sheet on.
  "--side-",
];

/** What a side is set to that is the same from either: the middle, and a phone's own edges. */
const EITHER = /^50%$|safe-area-inset/;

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
    if (aligned || (SIDE.test(prop) && !both && !EITHER.test(value)))
      found.push(`${selector} { ${prop}: ${value} }`);
  });
  return found;
}

/** Whether a rule under `from-right:` reaches the innermost of `dirs`, each inside the one before. */
function reached(...dirs: string[]): boolean {
  let inner: HTMLElement = document.body;
  for (const dir of dirs) {
    const el = document.createElement("div");
    if (dir) el.dir = dir;
    inner.append(el);
    inner = el;
  }
  const icon = document.createElement("i");
  icon.className = "orz-menu-sheet-back-icon";
  inner.append(icon);
  const turned = partCascaded(icon, "rotate") === "180deg";
  document.body.replaceChildren();
  return turned;
}

describe("from-right:", () => {
  it.each([
    [[], false],
    [["rtl"], true],
    [["rtl", ""], true],
    [["ltr", "rtl"], true],
    [["rtl", "ltr"], false],
    [["rtl", "ltr", ""], false],
  ])("under %j is %s", (dirs, turned) => {
    expect(reached(...(dirs as string[]))).toBe(turned);
  });

  // Vite's build aims before Chrome 120 unless told, and writes `:dir(rtl)` as a list of `:lang()`,
  // which `dir="rtl"` alone never matches: the rule held in development and in no app (UI-710).
  it("is how every look asks, never :dir()", () => {
    const asking = CONTRACTS.flatMap(({ dir }) => {
      const from = join(ROOT, dir, "src/css");
      return readdirSync(from, { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".css"))
        .filter((file) =>
          /:dir\(/.test(
            readFileSync(join(from, file), "utf8").replace(
              /\/\*[\s\S]*?\*\//g,
              "",
            ),
          ),
        );
    });
    expect(asking).toEqual([]);
  });
});

describe("a look drawn the other way round from the right", () => {
  it.each(MIRRORED.flatMap((look) => [`${look}.css`, `${look}.base.css`]))(
    "names no left or right in %s",
    (file) => {
      expect(sided(file)).toEqual([]);
    },
  );
});
