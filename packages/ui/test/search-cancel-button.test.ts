import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// A browser draws a search field's clear button itself: Chromium a blue ✕,
// WebKit its theme's icon, Firefox none, each the same under every style and
// theme. A field a package draws hides it and draws the library's own.

const PACKAGES = join(import.meta.dirname, "../..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx$/.test(entry.name) ? [path] : [];
  });
}

const files = readdirSync(PACKAGES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap((entry) => {
    try {
      return sources(join(PACKAGES, entry.name, "src"));
    } catch {
      return [];
    }
  });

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

describe("a search field a package draws", () => {
  it("hides the browser's own clear button", () => {
    const found: string[] = [];
    const bare: string[] = [];
    for (const path of files) {
      for (const tag of tags(readFileSync(path, "utf8"))) {
        if (!/\btype="search"/.test(tag)) continue;
        const name = `${relative(PACKAGES, path)}: ${tag.split(/\s/)[0]}`;
        found.push(name);
        if (!tag.includes("[&::-webkit-search-cancel-button]:appearance-none"))
          bare.push(name);
      }
    }
    expect(found.length).toBeGreaterThan(0);
    expect(bare).toEqual([]);
  });
});
