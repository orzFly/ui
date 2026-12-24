// @vitest-environment node
import type { Manifest } from "vite";
import { describe, expect, it } from "vitest";
import {
  chunksOf,
  draws,
  fillTemplate,
  fontPreloads,
  selectorsIn,
  stylesOf,
} from "../scripts/html.ts";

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

/** A look a skin turns off, then the skin's own rule, as the Vite plugin writes both. */
const IN =
  ":where([data-skin=mine] *):not(:where([data-skin=mine] [data-skin]:not([data-skin=mine]) *))";

describe("a prerendered page's styles", () => {
  it("draw what a skin turns off, and nothing of the skin, which no page is served in", () => {
    const drawn = new Set(["XXfZR"]);
    const reads = (css: string) => draws(selectorsIn(css), drawn);
    expect(reads(`.XXfZR:not(${IN}):hover{gap:0}`)).toBe(true);
    expect(reads(`.XXfZR${IN}{gap:0}`)).toBe(false);
    expect(reads("[data-skin=mine][data-pointer=coarse] .XXfZR{gap:0}")).toBe(
      false,
    );
  });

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

describe("a prerendered page's fonts", () => {
  const font = (key: string, file: string): Manifest => ({
    [`../../packages/ui/fonts/${key}`]: { file: `assets/${file}` },
  });
  const built: Manifest = {
    ...manifest,
    ...font("atkinson-hyperlegible-next-ui/latin-normal.woff2", "sans-1.woff2"),
    ...font("atkinson-hyperlegible-next-ui/latin-italic.woff2", "it-2.woff2"),
    ...font("openmono/OpenMono-Regular-latin.woff2", "mono-3.woff2"),
    ...font("openmono/OpenMono-Regular-latin-ext.woff2", "ext-4.woff2"),
  };

  it("are asked for with its stylesheets: the text's and the code's, under the base", () => {
    // Without `crossorigin` a font is fetched again, as a font is always fetched that way.
    expect(fontPreloads(built, "/ui/")).toEqual(
      ["sans-1", "mono-3"].map(
        (name) =>
          `<link rel="preload" as="font" type="font/woff2" crossorigin href="/ui/assets/${name}.woff2">`,
      ),
    );
  });

  it("fail the build where one is gone, rather than leave every page to jump", () => {
    expect(() => fontPreloads(manifest, "/")).toThrow(/latin-normal\.woff2/);
  });

  it("have their stand-ins loaded before the page's text, after its stylesheets", () => {
    const html = fillTemplate(
      '<head><!--head--><link rel="stylesheet" href="/a.css"></head>\n<body>\n<div id="root"><!--app--></div></body>',
      { status: 200, head: "<title>T</title>", html: "<p>text</p>" },
    );
    const script = /<script>(.*)<\/script>/.exec(html);
    expect(script?.index).toBeGreaterThan(html.indexOf("/a.css"));
    expect(script?.index).toBeLessThan(html.indexOf("<p>text"));
    const loaded: string[] = [];
    const face = (family: string) => ({
      family,
      // As Consolas does off Windows.
      load: () => {
        loaded.push(family);
        return Promise.reject(new Error("no such face here"));
      },
    });
    // Chromium gives a name as it is, Firefox and WebKit in quotes.
    const fonts = ["OpenMono", "OpenMono Fallback", '"Atkinson Fallback"'];
    new Function("document", script?.[1] ?? "")({ fonts: fonts.map(face) });
    expect(loaded).toEqual(["OpenMono Fallback", '"Atkinson Fallback"']);
  });
});
