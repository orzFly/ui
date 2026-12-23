import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// What theme.css gives a root of its own (`createThemeStore({ root })`) so that the page's look
// stops at its edge. Read as text.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class, which node:fs
// refuses as a file URL.
const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");
const ROOT = "[data-orz-theme-root]:where([data-theme])";

/** The declarations of the first block that opens with `head` at or after `from`, by name. */
function block(head: string, from = 0): Map<string, string> {
  const start = THEME.indexOf(`${head} {`, from);
  expect(start, head).toBeGreaterThanOrEqual(0);
  const body = THEME.slice(start + head.length + 2, THEME.indexOf("}", start));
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
    expect(Object.fromEntries(start)).toEqual({ "--orz-scheme": "light" });
    const dark = THEME.indexOf(".dark { --orz-scheme: dark; }");
    expect(dark).toBeGreaterThan(THEME.indexOf(`:root, ${ROOT} {`));
  });

  it("takes every @theme variable afresh, from the block's own value", () => {
    // Every @theme block's, in order: a token made from others is worked out on <html> from the
    // page's tokens.
    const tokens = [...THEME.matchAll(/@theme[^{]*\{/g)].flatMap((head) => [
      ...block(head[0].slice(0, -2), head.index).keys(),
    ]);
    expect(tokens.length).toBeGreaterThan(150);
    expect(tokens).toContain("--orz-spacing-control");
    expect(tokens).toContain("--color-key");
    expect(tokens).toContain("--radius-md");
    const own = block(`@layer theme { ${ROOT}`);
    expect([...own.keys()]).toEqual([
      ...tokens,
      // Tailwind's preflight sets <html> and <code> in these, made from --orz-font-ui and --orz-font-mono.
      "--default-font-family",
      "--default-mono-font-family",
    ]);
    for (const name of tokens) {
      // A long one wraps inside its parentheses.
      const value = own.get(name)?.replace(/\( | \)/g, (m) => m.trim());
      expect(value, name).toBe(`--theme(${name} inline)`);
    }
  });

  it("works out the depth tokens again on the root, before .dark does", () => {
    const depth = THEME.indexOf(`:root, ${ROOT} { --orz-shadow-tint:`);
    expect(depth).toBeGreaterThan(0);
    expect(
      THEME.indexOf(".dark { --orz-shadow-raised:", depth),
    ).toBeGreaterThan(depth);
  });

  it("draws the root as <body> is, from its own tokens, under a class", () => {
    expect(THEME).toContain(
      `@layer base { ${ROOT} { color-scheme: light; background-color: var(--orz-background); color: var(--orz-foreground); font-family: var(--orz-font-ui);`,
    );
  });
});

describe("theme.css, the faces", () => {
  it("starts every stack from the UI face", () => {
    const tokens = block("@theme static");
    expect(tokens.get("--orz-font-ui-face")).toMatch(
      /^"Atkinson Hyperlegible Next UI", "Atkinson Hyperlegible Next UI Fallback", "Noto Sans Variable"$/,
    );
    expect(tokens.get("--orz-font-ui")).toMatch(/^var\(--orz-font-ui-face\), /);
    expect(tokens.get("--orz-font-mono")).toMatch(
      /^"OpenMono", "OpenMono Fallback", /,
    );
  });

  it.each([
    ":lang(zh-Hans), :lang(zh-CN), :lang(zh-SG)",
    ":lang(zh-Hant), :lang(zh-TW), :lang(zh-HK)",
    ":lang(ja)",
    ":lang(ko)",
  ])(
    "keeps the UI face first in %s, then the CJK faces, Linux's among them",
    (head) => {
      const stack = block(head).get("--orz-font-ui") ?? "";
      expect(stack).toMatch(/^var\(--orz-font-ui-face\), /);
      expect(stack).toContain('"Noto Sans CJK ');
    },
  );
});
