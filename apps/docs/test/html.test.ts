// @vitest-environment node
import type { Manifest } from "vite";
import { describe, expect, it } from "vitest";
import { chunksOf, selectorsIn, stylesOf } from "../scripts/html.ts";

const chunk = (
  file: string,
  more: Partial<Manifest[string]> = {},
): Manifest[string] => ({ file: `assets/${file}.js`, ...more });

/** An app whose entry holds a button, a page that draws a list, and a renderer the page loads later. */
const manifest: Manifest = {
  "index.html": chunk("index", {
    css: ["assets/index.css"],
    imports: ["_button"],
    // The entry knows every page: none of them is what this page needs.
    dynamicImports: ["page.mdx", "other.mdx"],
  }),
  _button: chunk("button", { css: ["assets/button.css"] }),
  "page.mdx": chunk("page", {
    imports: ["index.html", "_button", "_list"],
    dynamicImports: ["renderer.tsx", "editor.tsx"],
  }),
  _list: chunk("list", { css: ["assets/list.css"], imports: ["_button"] }),
  "renderer.tsx": chunk("renderer", { imports: ["_code", "_list"] }),
  _code: chunk("code", { css: ["assets/code.css"] }),
  "editor.tsx": chunk("editor", { css: ["assets/editor.css"] }),
  "other.mdx": chunk("other", { css: ["assets/other.css"] }),
};
const SHEETS: Record<string, string> = {
  "assets/code.css": "@layer orz.base{.Cq3xT{overflow:auto}}",
  // Its own part in a header, which every page has; and what it draws on a list that is none of its.
  "assets/editor.css":
    ".Hd3rS :is(.Ed1tR,.Ed1tQ){color:red}.Li5tA:not(.Ed1tR) .Ed1tR{gap:0}",
};
const read = (file: string) => {
  const css = SHEETS[file];
  if (css === undefined) throw new Error(`${file} is read for no reason`);
  return selectorsIn(css);
};
const shared = chunksOf(manifest, "index.html");

describe("a prerendered page's styles", () => {
  it("are those of its own chunks, without what index.html links already", () => {
    expect(
      stylesOf(manifest, { file: "page.mdx", html: "" }, shared, read),
    ).toEqual(["assets/list.css"]);
  });

  it("are a later chunk's too where the server drew one of its parts", () => {
    const html = '<main><pre class="Cq3xT p-2">x</pre></main>';
    expect(
      stylesOf(manifest, { file: "page.mdx", html }, shared, read),
    ).toEqual(["assets/list.css", "assets/code.css"]);
  });

  it("are not a later chunk's for the class of something else its rules stand on", () => {
    const html = '<header class="Hd3rS"><ul class="Li5tA"></ul></header>';
    expect(
      stylesOf(manifest, { file: "page.mdx", html }, shared, read),
    ).toEqual(["assets/list.css"]);
  });

  it("leave the entry's own chunks and the other pages alone", () => {
    expect([...chunksOf(manifest, "page.mdx", shared)]).toEqual([
      "page.mdx",
      "_list",
    ]);
  });
});
