import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Scroll bars belong to no component: tailwind.css draws them for every
// element. Read as text.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")");
const STYLES = read("../tailwind.css");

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

describe("the overlay bar in a contrast theme (UI-634)", () => {
  const head = ".os-scrollbar.os-theme-orz";
  const forced = STYLES.indexOf(
    "@media (forced-colors: active)",
    STYLES.indexOf(head),
  );

  // A fill is painted the page's own colour there, but for one of the theme's own colours; the
  // browser's bar is hidden, so a handle that goes with it leaves the pointer none.
  it.each(["", "-hover", "-active"])(
    "has a handle in one of the theme's own colours: --os-handle-bg%s",
    (state) => {
      expect(rule(STYLES, head).get(`--os-handle-bg${state}`)).toContain(
        "color-mix(",
      );
      expect(rule(STYLES, head, forced).get(`--os-handle-bg${state}`)).toBe(
        state === "" ? "CanvasText" : "Highlight",
      );
    },
  );

  it("follows the theme's own rule, at its weight, whichever the axis", () => {
    const base = STYLES.indexOf(`${head} {`);
    const own = STYLES.indexOf(`${head} {`, forced);
    expect(base).toBeLessThan(forced);
    expect(own).toBeGreaterThan(forced);
    expect(STYLES.slice(forced, own)).not.toContain("}");
  });
});

describe("a landing's flash in a contrast theme", () => {
  it("is an outline, as its fill and its shadow are not drawn", () => {
    expect(STYLES).toMatch(
      /@media \(forced-colors: active\) \{ animation-name: anchor-flash-outline; \}/,
    );
    expect(STYLES).toMatch(
      /@keyframes anchor-flash-outline \{ 0%, 40% \{ outline: 2px solid Highlight; \}/,
    );
  });
});

describe("scroll bars", () => {
  it("are thin and drawn from the quiet words, on no track, for every element", () => {
    const base = rule(STYLES, ":where(*)");
    expect(base.get("scrollbar-width")).toBe("thin");
    expect(base.get("scrollbar-color")).toBe(
      "color-mix(in oklab, var(--orz-muted-foreground) 55%, transparent) transparent",
    );
    // In the base layer, under no variant and no style query: weightless,
    // so an app's own bars win.
    const layer = STYLES.lastIndexOf("@layer base {", base.at);
    expect(STYLES.slice(layer, base.at)).not.toMatch(/@container|@variant/);
  });

  it("leave the window's own as every other, writing nothing on the root (UI-522)", () => {
    expect(STYLES).not.toMatch(/:root:has\(|scrollbar-gutter|scroll-padding/);
  });
});
