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
    expect(root.get("scroll-padding-bottom")).toBe("var(--viewport-gap)");
    // Nothing frames a page in full screen, so it keeps no gutter there.
    expect(
      rule(STYLES, `${VIEWPORT_ROOT}:fullscreen`).get("scrollbar-gutter"),
    ).toBe("auto");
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
