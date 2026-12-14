import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Scroll bars belong to no component: styles.css draws the default style's
// for every element, and raymond.css draws its own over them in its scope.
// Read as text; apps/docs/test/raymond-opt-in.test.ts compiles the sheets.

// Not `new URL(…, import.meta.url)`: see raymond.test.ts.
const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")");
const STYLES = read("../styles.css");
const RAYMOND = read("../styles/raymond.css");
const THEME = read("../theme.css");

/** The declarations of the first rule whose selector is `head`, after `from`. */
function rule(text: string, head: string, from = 0) {
  const start = text.indexOf(`${head} {`, from);
  expect(start, head).toBeGreaterThanOrEqual(0);
  const body = text.slice(start + head.length + 2, text.indexOf("}", start));
  return {
    at: start,
    body: body.trim(),
    get: (name: string) =>
      new RegExp(`(?:^|; )${name}: ([^;]+);`).exec(body.trim())?.[1],
  };
}

const VIEWPORT_ROOT =
  ':where(:root:has([data-slot="pane"][data-purpose="viewport"]))';
const MD = "@media (width >= 48rem) {";

/** A length as the stylesheets write it, in pixels at a 16px rem. */
function px(value: string, tokens: Record<string, string>): number {
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  if (ref) return px(tokens[ref[1]] ?? "", tokens);
  const calc = /^calc\((.+) ([*/]) ([\d.]+)\)$/.exec(value);
  if (calc) {
    const of = px(calc[1], tokens);
    return calc[2] === "/" ? of / Number(calc[3]) : of * Number(calc[3]);
  }
  const length = /^([\d.]+)(rem|px)$/.exec(value);
  if (length) return Number(length[1]) * (length[2] === "rem" ? 16 : 1);
  throw new Error(`no length in "${value}"`);
}

describe("scroll bars", () => {
  it("are thin and drawn from the quiet words, on no track, for every element", () => {
    const base = rule(STYLES, ":where(*)");
    expect(base.get("scrollbar-width")).toBe("thin");
    expect(base.get("scrollbar-color")).toBe(
      "color-mix(in oklab, var(--muted-foreground) 55%, transparent) transparent",
    );
    // In the base layer, under no variant and no style query: weightless,
    // so a style's scope wins.
    const layer = STYLES.lastIndexOf("@layer base {", base.at);
    expect(STYLES.slice(layer, base.at)).not.toMatch(/@container|@variant/);
  });

  it("draw the window's own in the frame's colours under a viewport, after the rule for every element", () => {
    const base = rule(STYLES, ":where(*)");
    const root = rule(STYLES, VIEWPORT_ROOT);
    expect(root.at).toBeGreaterThan(base.at);
    expect(root.get("background-color")).toBe("var(--color-viewport)");
    expect(root.get("scrollbar-color")).toBe(
      "color-mix(in oklab, var(--color-viewport-foreground) 45%, var(--color-viewport)) var(--color-viewport)",
    );
    expect(root.get("scrollbar-gutter")).toBe("stable");
    // Nothing frames a page in full screen, so it keeps no gutter there.
    expect(
      rule(STYLES, `${VIEWPORT_ROOT}:fullscreen`).get("scrollbar-gutter"),
    ).toBe("auto");
  });

  it("keep a find-in-page clear of the frame's foot, in --viewport-gap's lengths written out", () => {
    // Never a var(): Chromium restyles the whole page each time the root's
    // padding passes between a var() and the length useScrollInsets writes.
    const tokens = {
      "--spacing-module": /--spacing-module: ([^;]+);/.exec(THEME)?.[1] ?? "",
    };
    const gaps = [...THEME.matchAll(/--viewport-gap: ([^;]+);/g)];
    expect(gaps.map((gap) => gap[1])).toEqual([
      "calc(var(--spacing-module) / 2)",
      "var(--spacing-module)",
    ]);
    // The second is theme.css's from md up.
    const themeMd = THEME.indexOf(MD, gaps[0].index);
    expect(themeMd).toBeGreaterThan(0);
    expect(themeMd).toBeLessThan(gaps[1].index ?? 0);

    const phone = rule(STYLES, VIEWPORT_ROOT);
    const md = STYLES.indexOf(MD, phone.at);
    const wide = rule(STYLES, VIEWPORT_ROOT, md);
    expect(STYLES.slice(md, wide.at)).toBe(`${MD} `);
    expect(wide.body).toMatch(/^scroll-padding-bottom: [^;]+;$/);
    const raymond = rule(RAYMOND, `[data-style="raymond"]${VIEWPORT_ROOT}`);
    const raymondGap = /--viewport-gap: ([^;]+);/.exec(RAYMOND)?.[1] ?? "";
    for (const [where, written, gap] of [
      ["below md", phone.get("scroll-padding-bottom"), gaps[0][1]],
      ["from md", wide.get("scroll-padding-bottom"), gaps[1][1]],
      ["under raymond", raymond.get("scroll-padding-bottom"), raymondGap],
    ] as const) {
      expect(written, where).toMatch(/^[\d.]+(rem|px)$/);
      expect(px(written ?? "", tokens), where).toBe(px(gap, tokens));
    }
  });

  it("are raymond's own in its scope, the default style's taken back to auto", () => {
    const scope = RAYMOND.indexOf("@scope");
    expect(scope).toBeGreaterThan(0);
    const own = rule(RAYMOND, ":scope, *", scope);
    expect(own.get("scrollbar-width")).toBe("auto");
    expect(own.get("scrollbar-color")).toBe("auto");
    expect(own.body).toContain("&::-webkit-scrollbar");
  });
});
