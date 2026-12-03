import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// What theme.css gives a root of its own (`createThemeStore({ root })`) so that the page's look
// stops at its edge. Read as text; apps/docs/test/raymond-opt-in.test.ts compiles it.

// Not `new URL(…, import.meta.url)`: see raymond.test.ts.
const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");
const ROOT = "[data-orz-theme-root]:where([data-style])";

/** The declarations of the first block that opens with `head` at or after `from`, by name. */
function block(head: string, from = 0, text = THEME): Map<string, string> {
  const start = text.indexOf(`${head} {`, from);
  expect(start, head).toBeGreaterThanOrEqual(0);
  const body = text.slice(start + head.length + 2, text.indexOf("}", start));
  return new Map(
    body
      .split(/;(?![^(]*\))/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const colon = part.indexOf(":");
        return [part.slice(0, colon).trim(), part.slice(colon + 1).trim()];
      }),
  );
}

describe("theme.css, a root of its own", () => {
  it("asks dark: of the nearest root's --orz-scheme", () => {
    expect(THEME).toContain(
      "@custom-variant dark { @container style(--orz-scheme: dark) { &:is(:root *) { @slot; } } }",
    );
    const start = block(`@layer theme { :root, ${ROOT}`);
    expect(Object.fromEntries(start)).toEqual({
      "--orz-scheme": "light",
      "--orz-style": "default",
    });
    const dark = THEME.indexOf(".dark { --orz-scheme: dark; }");
    expect(dark).toBeGreaterThan(THEME.indexOf(`:root, ${ROOT} {`));
  });

  it("takes every @theme variable afresh, from the block's own value", () => {
    // Every @theme block's, in order: a style token is the page style's on <html>, and one made
    // from others is worked out there from the page's tokens.
    const tokens = [...THEME.matchAll(/@theme[^{]*\{/g)].flatMap((head) => [
      ...block(head[0].slice(0, -2), head.index).keys(),
    ]);
    expect(tokens.length).toBeGreaterThan(150);
    expect(tokens).toContain("--spacing-control");
    expect(tokens).toContain("--color-key");
    expect(tokens).toContain("--radius-md");
    const own = block(`@layer theme { ${ROOT}`);
    expect([...own.keys()]).toEqual([
      ...tokens,
      // Tailwind's preflight sets <html> and <code> in these, made from --font-ui and --font-mono.
      "--default-font-family",
      "--default-mono-font-family",
      "--link",
    ]);
    for (const name of tokens) {
      // A long one wraps inside its parentheses.
      const value = own.get(name)?.replace(/\( | \)/g, (m) => m.trim());
      expect(value, name).toBe(`--theme(${name} inline)`);
    }
    // Unset again: a style may set it, and the default leaves it unset.
    expect(own.get("--link")).toBe("initial");
  });

  it("works out the depth tokens again on the root, before .dark does", () => {
    const depth = THEME.indexOf(`:root, ${ROOT} { --shadow-tint:`);
    expect(depth).toBeGreaterThan(0);
    expect(THEME.indexOf(".dark { --shadow-raised:", depth)).toBeGreaterThan(
      depth,
    );
  });

  it("draws the root as <body> is, from its own tokens, under a class", () => {
    expect(THEME).toContain(
      `@layer base { ${ROOT} { background-color: var(--background); color: var(--foreground); font-family: var(--font-ui);`,
    );
  });
});

describe("theme.css, the faces", () => {
  const RAYMOND = readFileSync(
    join(import.meta.dirname, "../styles/raymond.css"),
    "utf8",
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

  it("starts every stack from the style's own face", () => {
    const tokens = block("@theme static");
    expect(tokens.get("--font-ui-face")).toMatch(
      /^"Atkinson Hyperlegible Next UI", "Noto Sans Variable"/,
    );
    expect(tokens.get("--font-ui")).toMatch(/^var\(--font-ui-face\), /);
    expect(tokens.get("--font-mono")).toMatch(/^"OpenMono", /);
  });

  it.each([
    ":lang(zh-Hans), :lang(zh-CN), :lang(zh-SG)",
    ":lang(zh-Hant), :lang(zh-TW), :lang(zh-HK)",
    ":lang(ja)",
    ":lang(ko)",
  ])(
    "keeps the style's face first in %s, then the CJK faces, Linux's among them",
    (head) => {
      const stack = block(head).get("--font-ui") ?? "";
      expect(stack).toMatch(/^var\(--font-ui-face\), /);
      expect(stack).toContain('"Noto Sans CJK ');
    },
  );

  it("is given raymond's own face, and the stack again worked out from it", () => {
    const tokens = block('[data-style="raymond"]', 0, RAYMOND);
    expect(tokens.get("--font-ui-face")).toMatch(/^Tahoma, /);
    expect(tokens.get("--font-ui")).toBe(
      block("@theme static").get("--font-ui"),
    );
  });
});
