import { readFileSync } from "node:fs";
import { join } from "node:path";
import { raymondStyle } from "@orz/themes";
import { describe, expect, it } from "vitest";

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
const CSS = readFileSync(
  join(import.meta.dirname, "../styles/raymond.css"),
  "utf8",
);

interface Rule {
  /** The enclosing @layer, or "" outside any. */
  layer: string;
  selector: string;
  declarations: Record<string, string>;
  /** What the braces hold, whitespace collapsed: a nested rule's text included. */
  body: string;
}

/** `css` without the block that opens at `start`, braces matched. */
function withoutBlock(css: string, start: number): string {
  let end = css.indexOf("{", start) + 1;
  for (let open = 1; open > 0; end++) {
    if (css[end] === "{") open++;
    if (css[end] === "}") open--;
  }
  return css.slice(0, start) + css.slice(end);
}

/** The variant's definition, whitespace collapsed. */
const VARIANT = (() => {
  const text = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  const start = text.indexOf("@custom-variant raymond");
  const rest = withoutBlock(text, start);
  return text
    .slice(start, text.length - (rest.length - start))
    .replace(/\s+/g, " ");
})();

/** The top-level style rules of a stylesheet, in their @layer, comments dropped. */
function rulesOf(css: string): Rule[] {
  let text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const variant = text.indexOf("@custom-variant");
  if (variant >= 0) text = withoutBlock(text, variant);
  const rules: Rule[] = [];
  const layers: (string | null)[] = [];
  let head = "";
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "{") {
      const prelude = head.trim();
      head = "";
      const layer = /^@layer\s+([\w-]+)$/.exec(prelude);
      if (layer) {
        layers.push(layer[1]);
        continue;
      }
      // A style rule's body: its declarations, up to the matching brace.
      let end = i + 1;
      let open = 1;
      while (open > 0) {
        if (text[end] === "{") open++;
        if (text[end] === "}") open--;
        end++;
      }
      const body = text.slice(i + 1, end - 1);
      const declarations: Record<string, string> = {};
      for (const part of body.split(/;(?![^(]*\))/)) {
        const colon = part.indexOf(":");
        if (colon < 0) continue;
        declarations[part.slice(0, colon).trim()] = part
          .slice(colon + 1)
          .replace(/\s+/g, " ")
          .trim();
      }
      rules.push({
        layer: (layers.filter(Boolean).at(-1) as string) ?? "",
        selector: prelude.replace(/\s+/g, " "),
        declarations,
        body: body.replace(/\s+/g, " ").trim(),
      });
      depth = 0;
      i = end - 1;
    } else if (c === "}") {
      layers.pop();
    } else {
      head += c;
    }
  }
  expect(depth).toBe(0);
  return rules;
}

const rules = rulesOf(CSS);
const tokenBlock = rules.find((r) => r.selector === '[data-style="raymond"]');

describe("raymond.css", () => {
  it("holds its tokens and draws no part, all in the base layer", () => {
    expect(tokenBlock).toBeDefined();
    for (const rule of rules) {
      expect(rule.layer, rule.selector).toBe("base");
      if (rule === tokenBlock) continue;
      // A part's look is its component's own raymond: classes. What is left
      // belongs to no component: the page's own text, a root of its own's
      // included, the scroll bars, and the window's room above a viewport
      // frame's foot. Selected text is the palette's selection pair.
      if (rule.selector.includes(":root")) {
        expect(
          rule.selector.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")"),
        ).toBe(
          '[data-style="raymond"]:where(:root:has([data-slot="pane"][data-purpose="viewport"]))',
        );
        expect(Object.keys(rule.declarations)).toEqual([
          "scroll-padding-bottom",
        ]);
        continue;
      }
      if (rule.selector.startsWith("@scope")) {
        // Never under the variant's style query: Chromium draws a bar of its
        // own, at no width, wherever a ::-webkit-scrollbar selector matches,
        // the query unmet or not. Scoped instead to the nearest raymond root,
        // up to the next root wearing another style.
        expect(
          rule.selector.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")"),
        ).toBe(
          '@scope ([data-style="raymond"]) to ([data-style]:not([data-style="raymond"]))',
        );
        // The default style's thin, tinted bars back to auto first: Chromium
        // draws no ::-webkit-scrollbar on an element that sets either.
        expect(rule.body).toMatch(
          /^:scope, \* \{ scrollbar-width: auto; scrollbar-color: auto; &::-webkit-scrollbar \{/,
        );
        for (const [, nested] of rule.body.matchAll(
          /(?:\{|\}) (?:[\w-]+: [^;{}]+; )*([^{};]+) \{/g,
        )) {
          expect(nested).toMatch(/^&::-webkit-scrollbar/);
        }
        continue;
      }
      expect(rule.selector).toBe(
        '[data-style="raymond"] body, [data-style="raymond"][data-orz-theme-root]',
      );
    }
    expect(CSS).not.toContain("!important");
  });

  it("defines the raymond variant that theme.css declares to draw nothing", () => {
    // Asked of the nearest root's --orz-style, which the token block sets.
    expect(VARIANT).toBe(
      "@custom-variant raymond { @container style(--orz-style: raymond) { &:is(:root *) { @slot; } } }",
    );
    expect(tokenBlock?.declarations["--orz-style"]).toBe("raymond");
    const theme = readFileSync(
      join(import.meta.dirname, "../theme.css"),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    const placeholder =
      /@custom-variant raymond\s*\{([^}]*\{[^}]*\})?\s*\}/.exec(theme);
    expect(placeholder).not.toBeNull();
    expect(placeholder?.[0]).not.toContain("@slot");
  });

  it("puts a well's centre at its box's, its bevel as deep on every side", () => {
    expect(tokenBlock?.declarations["--sunken-centre"]).toBe("0px");
  });

  it("falls back for every colour its palettes supply", () => {
    for (const token of raymondStyle.tokens ?? []) {
      expect(tokenBlock?.declarations, token).toHaveProperty(`--${token}`);
    }
  });
});

describe("raymond touch sizing", () => {
  // A coarse pointer draws every part as the style draws it and adds only
  // the touch spacing, P, which is the finger's: raymond never sets it, and
  // its controls and rows stay under it, so what a hit area reaches past a
  // control (`--spacing-hit-*`) is never negative.
  it("leaves the touch spacing to theme.css", () => {
    expect(tokenBlock?.declarations).not.toHaveProperty("--spacing-touch");
    expect(CSS).not.toMatch(/--spacing-(?:touch|field-touch|hit)[\w-]*\s*:/);
  });

  it("keeps every control and row token under the touch spacing", () => {
    const px = (value: string) => Number.parseFloat(value) * 16;
    const sizes = Object.entries(tokenBlock?.declarations ?? {}).filter(
      ([name]) => /^--spacing-(control|row)/.test(name),
    );
    expect(sizes.length).toBe(7);
    for (const [name, value] of sizes) {
      expect(value, name).toMatch(/^[\d.]+rem$/);
      expect(px(value), name).toBeLessThan(36);
    }
  });
});

describe("raymond focus", () => {
  it("draws a visible focus rectangle", () => {
    const tokens = tokenBlock?.declarations ?? {};
    expect(tokens["--focus-style"]).toBe("dotted");
    expect(Number.parseFloat(tokens["--focus-width"])).toBeGreaterThanOrEqual(
      1,
    );
  });
});
