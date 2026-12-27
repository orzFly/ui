import { afterEach, describe, expect, it, vi } from "vitest";
import { htmlPreview } from "../src/tab-page.ts";

const LINK = '<link rel="preconnect" href="https://example.com/">';
const PNG = "data:image/png;base64,AAAA";

const decode = (content: ArrayBuffer) => new TextDecoder().decode(content);

/** The viewer's page around the sender's: its own markup, the markup in its frame, and the rest. */
async function preview(html: string) {
  const { page, scripts } = htmlPreview(
    "report.html",
    new TextEncoder().encode(html).buffer,
    decode,
  );
  const text = await page.text();
  const [, sandbox, srcdoc = ""] =
    /<iframe sandbox="([^"]*)" title="[^"]*" srcdoc="([^"]*)">/.exec(text) ??
    [];
  const inner = srcdoc.replace(/&#(\d+);/g, (_, code) =>
    String.fromCharCode(Number(code)),
  );
  return { text, sandbox, inner, scripts };
}

const held = (html: string) =>
  `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

/** The markup of the page a frame in the page holds. */
const within = (html: string) =>
  new DOMParser()
    .parseFromString(html, "text/html")
    .querySelector("iframe")
    ?.getAttribute("srcdoc");

describe("the viewer's page of an HTML part", () => {
  it("runs no script of the sender's, by its frame and by its policy", async () => {
    const { text, sandbox } = await preview("<script>top.sender</script>");
    expect(sandbox).toBe("");
    expect(text).toContain("script-src 'none'");
  });

  it.each([
    ["a script", "<script>go()</script>"],
    ["a module", '<script type="module">go()</script>'],
    ["one by an old type", '<script type="text/javascript1.5">go()</script>'],
    ["one from elsewhere", '<script src="https://example.com/a.js"></script>'],
    ["a handler", '<body onload="go()">'],
    ["a link that runs one", '<a href=" JavaScript:go()">Go</a>'],
    ["a frame's", '<iframe srcdoc="&lt;script>go()&lt;/script>"></iframe>'],
    [
      "a held page's",
      `<iframe src="${held("<script>go()</script>")}"></iframe>`,
    ],
    [
      "a shadow root's",
      '<div><template shadowrootmode="open"><script>go()</script></template></div>',
    ],
  ])("says that a page has scripts: %s", async (_, html) => {
    expect((await preview(html)).scripts).toBe(true);
  });

  it.each([
    ["no script", "<h1>Coverage</h1><style>h1{color:red}</style>"],
    ["data", '<script type="application/ld+json">{"a":1}</script>'],
    [
      "what only reads like one",
      '<p title="javascript: a guide">only once</p>',
    ],
    ["a frame without one", `<iframe src="${held("<p>A page</p>")}"></iframe>`],
  ])("says nothing of a page with %s", async (_, html) => {
    expect((await preview(html)).scripts).toBe(false);
  });

  it("holds a page within the page to the same, at any depth", async () => {
    const page = `${LINK}<p>A page</p>`;
    for (const frame of [
      `<iframe src="${held(page)}"></iframe>`,
      `<iframe src="data:text/html;base64,${btoa(page)}"></iframe>`,
      `<iframe src="${held(`<iframe src="${held(page)}"></iframe>`)}"></iframe>`,
    ]) {
      const { inner } = await preview(frame);
      expect(inner).not.toContain("example.com");
      expect(inner).not.toContain("data:text/html");
      expect(inner).toContain("A page");
    }
    let deep = page;
    for (let i = 0; i < 8; i++) deep = `<iframe src="${held(deep)}"></iframe>`;
    const { inner } = await preview(deep);
    expect(decodeURIComponent(inner)).not.toContain("example.com");
  });

  it("reads such a page in the encoding its address or its markup names", async () => {
    const said = await preview(
      '<iframe src="data:text/html;charset=gb2312,%B1%A8%B8%E6"></iframe>',
    );
    expect(within(said.inner)).toContain("\u62a5\u544a");
    const inPage = await preview(
      `<iframe src="data:text/html;base64,${btoa('<meta charset="gb2312">\xb1\xa8\xb8\xe6')}"></iframe>`,
    );
    expect(within(inPage.inner)).toContain("\u62a5\u544a");
  });

  it("shows from any other address only what is a picture or runs nothing", async () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><a href="https://example.com/"><rect width="9" height="9"/></a></svg>';
    const { inner } = await preview(
      [
        `<object data="${PNG}"></object>`,
        `<embed src="data:image/svg+xml,${encodeURIComponent(svg)}">`,
        `<object data="${held(LINK)}">Instead</object>`,
        `<embed src="${held(LINK)}">`,
        `<iframe src="data:application/xhtml+xml,${encodeURIComponent(LINK)}"></iframe>`,
        `<iframe src="data:text/xml,${encodeURIComponent(LINK)}"></iframe>`,
        '<object data="https://example.com/"></object>',
        '<iframe src="other.html"></iframe>',
      ].join(""),
    );
    const doc = new DOMParser().parseFromString(inner, "text/html");
    const shown = [...doc.querySelectorAll("iframe, object, embed")].map(
      (el) => el.getAttribute("src") ?? el.getAttribute("data"),
    );
    expect(shown[0]).toBe(PNG);
    // In an SVG of ours, where it is a picture whose link leads nowhere.
    expect(shown[1]).toMatch(/^data:image\/svg\+xml,%3Csvg/);
    expect(shown.slice(2)).toEqual(Array(6).fill(null));
    expect(inner).toContain("Instead");
  });

  it("leaves a page with nothing to take out as it was written", async () => {
    const html =
      '<!doctype html><html lang="en"><head><title>A</title></head><body><p>One<br/>two</p></body></html>';
    expect((await preview(html)).inner).toBe(
      `<base href="about:srcdoc"><meta http-equiv="x-dns-prefetch-control" content="off">${html}`,
    );
  });
});

describe("markup that reads differently the second time", () => {
  afterEach(() => vi.unstubAllGlobals());
  // happy-dom's parser never does, so this one stands in for a browser's: each reading turns the
  // next ⟦…⟧ into markup, as `<form><math><mtext></form><form><mglyph><style></math>…` does.
  const HIDDEN = '⟦link rel="preconnect" href="https://example.com/"⟧';
  const reveal = () => {
    const Real = DOMParser;
    vi.stubGlobal(
      "DOMParser",
      class {
        parseFromString(html: string, type: DOMParserSupportedType) {
          const text = html.replace(/⟦(.*?)⟧/, "<$1>");
          return new Real().parseFromString(text, type);
        }
      },
    );
  };

  it("is read until there is nothing more to take out", async () => {
    reveal();
    const { inner } = await preview(`<b>bold</b>${HIDDEN.repeat(3)}`);
    expect(inner).toContain("<b>bold</b>");
    expect(inner).not.toContain("example.com");
  });

  it("is only its text when it outlasts the readings", async () => {
    reveal();
    const { inner } = await preview(`<b>bold</b>${HIDDEN.repeat(9)}`);
    expect(inner).toContain("bold");
    expect(inner).not.toMatch(/<(?:b|link)\b/);
  });
});
