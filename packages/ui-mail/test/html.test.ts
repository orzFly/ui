import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareHtml } from "../src/html.ts";

const CIDS = new Map([["shot@example.com", "blob:app.example/1"]]);

const read = (srcdoc: string) =>
  new DOMParser().parseFromString(srcdoc, "text/html");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("prepareHtml", () => {
  it("opens the head with the charset, the content policy and the referrer policy", () => {
    const { srcdoc } = prepareHtml(
      '<html><head><link rel="stylesheet" href="x.css"></head><body>hi</body></html>',
      CIDS,
    );
    expect(srcdoc.startsWith("<!doctype html>")).toBe(true);
    const head = read(srcdoc).head;
    const [charset, policy, referrer] = [...head.children];
    expect(charset?.getAttribute("charset")).toBe("utf-8");
    expect(policy?.getAttribute("http-equiv")).toBe("Content-Security-Policy");
    expect(policy?.getAttribute("content")).toContain("default-src 'none'");
    expect(policy?.getAttribute("content")).toContain("img-src data: blob:");
    expect(referrer?.getAttribute("content")).toBe("no-referrer");
  });

  it("points cid: references at the parts and leaves an unknown one alone", () => {
    const { srcdoc } = prepareHtml(
      '<img src="cid:shot@example.com"><img src="cid:gone@example.com">',
      CIDS,
    );
    const srcs = [...read(srcdoc).querySelectorAll("img")].map((img) =>
      img.getAttribute("src"),
    );
    expect(srcs).toEqual(["blob:app.example/1", "cid:gone@example.com"]);
  });

  it("opens every link in a new tab without an opener or a referrer", () => {
    const { srcdoc } = prepareHtml(
      '<a href="https://example.com/a">a</a><a href="#b" target="_self">b</a>',
      CIDS,
    );
    for (const a of read(srcdoc).querySelectorAll("a")) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });

  it.each([
    '<img src="https://example.com/pixel.gif">',
    '<img srcset="a.png 1x, //example.com/b.png 2x">',
    "<div style=\"background: url('http://example.com/bg.png')\"></div>",
    '<link rel="stylesheet" href="https://example.com/mail.css">',
    "<style>@import 'https://example.com/mail.css';</style>",
    '<table background="https://example.com/bg.png"></table>',
    '<link rel="preconnect" href="https://example.com">',
    '<link rel="dns-prefetch" href="//example.com">',
    '<iframe src="https://example.com/"></iframe>',
  ])("reports remote content in %s", (html) => {
    expect(prepareHtml(html, CIDS).remote).toBe(true);
  });

  it("reports none when the message carries everything", () => {
    const { remote } = prepareHtml(
      '<img src="cid:shot@example.com"><img src="data:image/png;base64,AAAA"><a href="https://example.com/">link</a>',
      CIDS,
    );
    expect(remote).toBe(false);
  });

  // Each of these left the frame under the policy above, in Chromium, Firefox or WebKit: a name
  // looked up, a connection opened, or (`srcset`, in Firefox) the request itself.
  it.each([
    '<html><head><link rel="preconnect" href="https://example.com"></head><body>hi</body></html>',
    '<link rel="dns-prefetch" href="//example.com">',
    '<svg><foreignObject><link rel="preconnect" href="https://example.com"></foreignObject></svg>',
    '<noscript><link rel="preconnect" href="https://example.com"></noscript>',
    '<div><template shadowrootmode="open"><link rel="preconnect" href="https://example.com"></template></div>',
    '<iframe src="https://example.com/"></iframe>',
    '<iframe srcdoc=\'<link rel="preconnect" href="https://example.com">\'></iframe>',
    '<frameset><frame src="https://example.com/"></frameset>',
    '<img srcset="https://example.com/pixel.gif 1x">',
    '<picture><source srcset="https://example.com/pixel.gif"><img></picture>',
  ])(
    "leaves nothing that goes out before the policy is asked in %s",
    (html) => {
      const { srcdoc } = prepareHtml(html, CIDS);
      expect(srcdoc).not.toContain("example.com");
    },
  );

  it("keeps the image a dropped srcset stood beside", () => {
    const { srcdoc } = prepareHtml(
      '<img src="cid:shot@example.com" srcset="https://example.com/b.png 2x">',
      CIDS,
    );
    const img = read(srcdoc).querySelector("img");
    expect(img?.getAttribute("src")).toBe("blob:app.example/1");
    expect(img?.hasAttribute("srcset")).toBe(false);
  });

  it("turns off looking up the links' hosts before the message can turn it on", () => {
    const { srcdoc } = prepareHtml(
      '<html><head><meta http-equiv="x-dns-prefetch-control" content="on"></head><body><a href="https://example.com/">a</a></body></html>',
      CIDS,
    );
    const controls = [
      ...read(srcdoc).head.querySelectorAll(
        'meta[http-equiv="x-dns-prefetch-control"]',
      ),
    ].map((meta) => meta.getAttribute("content"));
    expect(controls).toEqual(["off", "on"]);
  });

  describe("a message that reads differently the second time", () => {
    // happy-dom's parser never does, so this one stands in for a browser's: each reading turns the
    // next ⟦…⟧ into markup, as `<form><math><mtext></form><form><mglyph><style></math>…` does.
    const hide = (n: number) =>
      `<b>bold</b>${'⟦link rel="preconnect" href="https://example.com"⟧'.repeat(n)}`;
    const reveal = () => {
      const Real = DOMParser;
      vi.stubGlobal(
        "DOMParser",
        class {
          parseFromString(html: string, type: DOMParserSupportedType) {
            return new Real().parseFromString(
              html.replace(/⟦(.*?)⟧/, "<$1>"),
              type,
            );
          }
        },
      );
    };

    it("is read again until nothing is left to take out", () => {
      reveal();
      const { srcdoc } = prepareHtml(hide(3), CIDS);
      expect(srcdoc).not.toContain("example.com");
      expect(srcdoc).toContain("<b>bold</b>");
    });

    it("is shown as its text when it goes on hiding more", () => {
      reveal();
      const { srcdoc } = prepareHtml(hide(20), CIDS);
      vi.unstubAllGlobals();
      const doc = read(srcdoc);
      expect(doc.querySelector("link")).toBeNull();
      expect(doc.body.children).toHaveLength(0);
      expect(doc.body.textContent).toContain("bold");
      expect(
        doc.querySelector('meta[http-equiv="Content-Security-Policy"]'),
      ).not.toBeNull();
    });
  });
});
