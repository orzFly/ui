import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type ColorScheme,
  defaultTheme,
  groundOf,
  inksOf,
  type Palette,
  TERMINAL_TOKEN_NAMES,
  TOKEN_NAMES,
} from "@orz/themes";
import { describe, expect, it } from "vitest";

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
const STYLES = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

function tokensOf(selector: string): Record<string, string> {
  const head = `\n${selector} {`;
  const start = STYLES.indexOf(head);
  if (start < 0) return {};
  const body = STYLES.slice(start + head.length, STYLES.indexOf("\n}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--orz-([\w-]+):\s*([^;]+);/g))
    out[m[1]] = m[2].trim();
  return out;
}

function expected(
  palette: Palette | undefined,
  scheme: ColorScheme,
): Record<string, string | undefined> {
  return {
    ...Object.fromEntries(TOKEN_NAMES.map((n) => [n, palette?.tokens[n]])),
    ...(palette && groundOf(palette.tokens)),
    ...(palette && inksOf(palette.tokens, scheme)),
    ...Object.fromEntries(
      TERMINAL_TOKEN_NAMES.map((n) => [n, palette?.terminal[n]]),
    ),
  };
}

describe("theme.css baseline", () => {
  // The baseline is what a primitive paints with outside any store, so it
  // must be the default theme exactly, or the first paint and the store's
  // disagree.
  it("is the default theme's light palette in :root, its ground, inks and terminal tokens included", () => {
    const { radius, ...root } = tokensOf(":root");
    expect(radius).toBeDefined();
    expect(root).toEqual(expected(defaultTheme.light, "light"));
  });

  it("is the default theme's dark palette in .dark", () => {
    expect(tokensOf(".dark")).toEqual(expected(defaultTheme.dark, "dark"));
  });

  it("has no per-theme blocks left; themes paint from data", () => {
    // `[data-theme]` alone marks a root a store paints the UI on, whatever its theme.
    expect(STYLES).not.toContain("[data-theme=");
  });

  it("maps every terminal token to a Tailwind colour", () => {
    for (const name of TERMINAL_TOKEN_NAMES) {
      expect(STYLES).toContain(`--color-${name}: var(--orz-${name});`);
    }
  });
});

describe("theme.css sunken centre", () => {
  // What is drawn on a well lines up with its lit middle, which the well's
  // shadow under its top edge puts below the box's.
  it("sets the well's centre a pixel below the box's, and a utility that places by it", () => {
    // The light depth block, from its first token to its end.
    const depth = STYLES.slice(STYLES.indexOf("--orz-shadow-tint:"));
    expect(depth.slice(0, depth.indexOf("\n  }"))).toMatch(
      /--orz-sunken-centre:\s*1px;/,
    );
    const utility = /@utility top-sunken-centre \{([^}]*)\}/.exec(STYLES);
    expect(utility?.[1]).toMatch(
      /top:\s*calc\(50% \+ var\(--orz-sunken-centre\)\);/,
    );
  });
});

describe("theme.css focus ring", () => {
  // --color-ring resolves where the theme sets it, so a row that sets --orz-ring
  // to its own colour would never reach the ring of what is focused in it.
  it("reads --orz-ring itself, so a row's own ring colour reaches it", () => {
    for (const name of ["focus-ring", "focus-ring-inset"]) {
      const body = new RegExp(`@utility ${name} \\{([^}]*)\\}`).exec(
        STYLES,
      )?.[1];
      expect(body, name).toMatch(/outline-color:\s*var\(--orz-ring\);/);
    }
  });
});
