import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "../src/components/input.tsx";

// A browser draws a search field's clear button itself: Chromium a blue ✕ on a
// light colour-scheme and a white one on a dark, WebKit its theme's icon,
// Firefox none at all — none of them reached by a style or a theme. So the
// library hides it and draws its own, and says so in one place: `Input`, for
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
// GTK theme, so it does not stand in for one. Changing this class means
// measuring each engine again and rewriting this note.
//
// What the tests below can hold is the asking, not the hiding: that the one
// place asks, that nothing going round it forgets to, and that the recipe
// WebKit ignores stays out.

const RECIPE = "[&::-webkit-search-cancel-button]:hidden";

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
    expect(screen.getByRole("searchbox").className).toContain(RECIPE);
    expect(screen.getByRole("textbox").className).not.toContain(RECIPE);
  });

  it("is hidden by a bare `input` too, which goes round `Input`", () => {
    const found: string[] = [];
    const bare: string[] = [];
    for (const path of files) {
      for (const tag of tags(readFileSync(path, "utf8"))) {
        // `Input` and the fields built on it hide it themselves; a lowercase
        // `input` is the browser's own element and carries it on the tag.
        if (tag.slice(1).match(/^[\w.]+/)?.[0] !== "input") continue;
        if (!/\btype="search"/.test(tag)) continue;
        const name = relative(ROOT, path);
        found.push(name);
        if (!tag.includes(RECIPE)) bare.push(name);
      }
    }
    expect(found.length).toBeGreaterThan(0);
    expect(bare).toEqual([]);
  });

  it("is hidden with `display: none`, which WebKit honours and `appearance` does not", () => {
    const back = files
      .filter((path) => readFileSync(path, "utf8").includes(DISCREDITED))
      .map((path) => relative(ROOT, path));
    expect(back).toEqual([]);
  });
});
