import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { Input } from "../src/components/input.tsx";
import { partDeclaration, readLooks } from "./part-css.ts";

readLooks(["@orz/ui-ansi"]);

// A browser draws a search field's clear button itself: Chromium a blue ✕ on a
// light colour-scheme and a white one on a dark, WebKit its theme's icon,
// Firefox none at all — none of them reached by a theme. So the
// library hides it and draws its own, and says so in one place: `Input`'s
// base (css/input.base.css), which stays when an app turns the look off, for
// every field in every package and app that goes through it.
//
// It hides it with `display: none`, the one recipe every engine honours.
// Measured on 2026-12-06 for UI-483, the three candidates side by side on one
// page, the field filled and focused:
//
//   Chromium 156                appearance: none ✓   -webkit-appearance ✓   display: none ✓
//   WebKitGTK 605.1.15 / 60.5   appearance: none ✗   -webkit-appearance ✗   display: none ✓
//   Firefox 153                 draws none at all, so all three are moot
//
// In WebKit `appearance: none` drops the control's identity without stopping
// the paint; `display: none` keeps the pseudo-element out of layout, so there
// is nothing left to paint. Before UI-483 three fields carried `appearance:
// none` and stood with WebKit's icon beside the library's button — which
// nothing here could catch, since no test in this repository runs an engine.
// So the measuring has its limits written down too: iOS Safari has no Apple
// device here to measure on, and WebKitGTK draws form controls from its own
// GTK theme, so it does not stand in for one. Changing this rule means
// measuring each engine again and rewriting this note.
//
// What the tests below can hold is the asking, not the hiding: that the one
// place asks, that nothing going round it forgets to, and that the recipe
// WebKit ignores stays out. A part whose look is its own CSS asks there
// (`display: none` on the pseudo-element), read from the cascade (part-css.ts).

const RECIPE = "[&::-webkit-search-cancel-button]:hidden";
const CANCEL = "::-webkit-search-cancel-button";

/** The recipe UI-483 measured WebKit ignoring; never a substitute for `RECIPE`. */
const DISCREDITED = "[&::-webkit-search-cancel-button]:appearance-none";

const ROOT = join(import.meta.dirname, "../../..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx$/.test(entry.name) ? [path] : [];
  });
}

/** Every package's parts, and their own CSS. */
const PARTS = new Set(CONTRACTS.flatMap((each) => Object.keys(each.CONTRACT)));
const looks = CONTRACTS.flatMap(({ dir }) => {
  const css = join(ROOT, dir, "src/css");
  return readdirSync(css)
    .filter((name) => name.endsWith(".css"))
    .map((name) => join(css, name));
});

/** Every source in the workspace: an app's as much as a package's. */
const files = ["packages", "apps"].flatMap((group) =>
  readdirSync(join(ROOT, group), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      try {
        return sources(join(ROOT, group, entry.name, "src"));
      } catch {
        return [];
      }
    }),
);

/** The parts a tag gives its element, `partClass("p")` or `cls("orz-p")`. */
function partsIn(tag: string): string[] {
  const named = [
    ...tag.matchAll(/\bpartClass\(\s*"([\w-]+)"/g),
    ...tag.matchAll(/\bcls\(\s*"orz-([\w-]+)"\)/g),
  ].map((m) => m[1] ?? "");
  return named.filter((name) => PARTS.has(name));
}

/** Whether a part's CSS hides the browser's clear button on a search field of it, in its base. */
function hiddenBy(part: string): boolean {
  const el = document.createElement("input");
  el.type = "search";
  el.className = `orz-${part}`;
  document.body.append(el);
  try {
    const won = partDeclaration(el, "display", { pseudo: CANCEL });
    return won?.value === "none" && won.layer === "orz.base";
  } finally {
    el.remove();
  }
}

/** Each JSX opening tag in a source, as written. */
function tags(source: string): string[] {
  const out: string[] = [];
  for (const match of source.matchAll(/<[A-Za-z][\w.]*\b/g)) {
    let depth = 0;
    let end = match.index ?? 0;
    for (; end < source.length; end++) {
      const char = source[end];
      if (char === "{") depth++;
      else if (char === "}") depth--;
      else if (char === ">" && depth === 0 && source[end - 1] !== "=") break;
    }
    out.push(source.slice(match.index, end));
  }
  return out;
}

describe("the browser's own clear button", () => {
  it("is hidden by `Input`, and by nothing else it draws", () => {
    render(
      <>
        <Input type="search" aria-label="Search" />
        <Input type="text" aria-label="Name" />
      </>,
    );
    const hiding = (el: Element) =>
      partDeclaration(el, "display", { pseudo: CANCEL });
    const search = hiding(screen.getByRole("searchbox"));
    expect(search?.value).toBe("none");
    // In the base, which an app's own skin keeps along with the clear button
    // SearchInput and ToolbarSearch draw in its place.
    expect(search?.layer).toBe("orz.base");
    expect(hiding(screen.getByRole("textbox"))).toBeUndefined();
  });

  it("is hidden by a bare `input` too, which goes round `Input`", () => {
    const found: string[] = [];
    const bare: string[] = [];
    const byPart: string[] = [];
    for (const path of files) {
      for (const tag of tags(readFileSync(path, "utf8"))) {
        // `Input` and the fields built on it hide it themselves; a lowercase
        // `input` is the browser's own element and carries it on the tag, as
        // a class or as a part whose CSS hides it.
        if (tag.slice(1).match(/^[\w.]+/)?.[0] !== "input") continue;
        if (!/\btype="search"/.test(tag)) continue;
        const name = relative(ROOT, path);
        found.push(name);
        if (tag.includes(RECIPE)) continue;
        if (partsIn(tag).some(hiddenBy)) byPart.push(name);
        else bare.push(name);
      }
    }
    expect(found.length).toBeGreaterThan(0);
    expect(byPart).toContain("packages/ui/src/components/search-input.tsx");
    expect(byPart).toContain("packages/ui-ansi/src/view/toolbar.tsx");
    expect(bare).toEqual([]);
  });

  it("is hidden with `display: none`, which WebKit honours and `appearance` does not", () => {
    const back = files
      .filter((path) => readFileSync(path, "utf8").includes(DISCREDITED))
      .map((path) => relative(ROOT, path));
    expect(back).toEqual([]);
    // In a part's own CSS, a rule on the pseudo-element that sets `appearance`.
    const sheets = looks
      .filter((path) =>
        new RegExp(`${CANCEL}[^{]*\\{[^}]*appearance`).test(
          readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""),
        ),
      )
      .map((path) => relative(ROOT, path));
    expect(looks.length).toBeGreaterThan(0);
    expect(sheets).toEqual([]);
  });
});
