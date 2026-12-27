import { dataPicture } from "@orz/ui/lib/picture";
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

  describe("a picture it holds as a data: URL", () => {
    const LINKED =
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="https://example.com"/></svg>';
    const DATA = `data:image/svg+xml;base64,${btoa(LINKED)}`;
    const PNG = "data:image/png;base64,AAAA";
    const OURS = dataPicture(new URL(DATA));

    it("is given an address that is a picture alone when it is opened", () => {
      const { srcdoc } = prepareHtml(
        `<img src="${DATA}"><img src=" ${DATA}"><img src="data:text/html,GIF"><img src="${PNG}"><input type="image" src="${DATA}"><svg><image xlink:href="${DATA}"/></svg>`,
        CIDS,
      );
      const doc = read(srcdoc);
      expect(
        [...doc.querySelectorAll("[src]")].map((el) => el.getAttribute("src")),
      ).toEqual([OURS, OURS, "data:application/octet-stream,GIF", PNG, OURS]);
      expect(doc.querySelector("image")?.getAttribute("xlink:href")).toBe(OURS);
    });

    it("keeps the address made for a part", () => {
      const cids = new Map([["shot@example.com", OURS]]);
      const { srcdoc } = prepareHtml('<img src="cid:shot@example.com">', cids);
      expect(read(srcdoc).querySelector("img")?.getAttribute("src")).toBe(OURS);
    });
  });

  it("opens every link in a new tab without an opener or a referrer", () => {
    const { srcdoc } = prepareHtml(
      '<a href="https://example.com/a">a</a><a href="https://example.com/b" target="_self">b</a>',
      CIDS,
    );
    for (const a of read(srcdoc).querySelectorAll("a")) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });

  // Each of these took the frame itself to the link's page, in Chromium, Firefox or WebKit.
  it.each([
    '<map name="m"><area shape="rect" coords="0,0,9,9" href="https://example.com/"></map><img usemap="#m">',
    '<map name="m"><area shape="default" href="https://example.com/" target="_self" rel="opener"></map>',
    '<svg><a href="https://example.com/" target="_self"><rect /></a></svg>',
    '<svg><a xlink:href="https://example.com/"><rect /></a></svg>',
  ])("opens the link in a new tab, wherever it stands: %s", (html) => {
    const links = [
      ...read(prepareHtml(html, CIDS).srcdoc).querySelectorAll("a, area"),
    ];
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("target")).toBe("_blank");
    expect(links[0]?.getAttribute("rel")).toBe("noopener noreferrer");
  });

  // Without the frame's own address, each of these opened the app's page in a new tab.
  it.each([
    ['<a href="#here">x</a>', "#here"],
    ['<a href=" \n#目录" target="_top">x</a>', "#目录"],
    ['<a href="#">x</a>', "#"],
    ['<base href="https://example.com/"><a href="#here">x</a>', "#here"],
    ['<a href="about:srcdoc#here" target="_blank">x</a>', "#here"],
    ['<map name="m"><area shape="default" href="#here"></map>', "#here"],
    ['<svg><a href="#here"><rect /></a></svg>', "#here"],
    ['<svg><a xlink:href="#here"><rect /></a></svg>', "#here"],
    // Whichever a browser would follow, this is the one it is left with.
    [
      '<svg><a xlink:href="https://example.com/" href="#here"><rect /></a></svg>',
      "#here",
    ],
  ])(
    "keeps a link to a place in the message in the frame: %s",
    (html, place) => {
      const { srcdoc } = prepareHtml(html, CIDS);
      const link = read(srcdoc).querySelector("a, area");
      expect(link?.getAttribute("href")).toBe(`about:srcdoc${place}`);
      expect(link?.getAttribute("target")).toBe("_self");
      expect(link?.hasAttribute("xlink:href")).toBe(false);
      expect(prepareHtml(srcdoc, CIDS).srcdoc).toContain(link?.outerHTML);
    },
  );

  it.each(["about:srcdoc", "about:srcdoc?q#here"])(
    "opens a new tab for what only looks like one: '%s'",
    (href) => {
      const { srcdoc } = prepareHtml(`<a href="${href}">x</a>`, CIDS);
      const link = read(srcdoc).querySelector("a");
      expect(link?.getAttribute("href")).toBe(href);
      expect(link?.getAttribute("target")).toBe("_blank");
    },
  );

  // Each of these opened a page of the app's: the frame completes an address with the app's own.
  it.each([
    '<a href="other.html">x</a>',
    '<a href="other.html#here" target="_self">x</a>',
    '<a href="/path">x</a>',
    '<a href="?q=1">x</a>',
    '<a href="www.example.com">x</a>',
    '<a href="">x</a>',
    '<a href=" \n ">x</a>',
    '<map name="m"><area shape="default" href="other.html"></map>',
    '<svg><a href="other.html"><text>x</text></a></svg>',
    '<svg><a xlink:href="other.html"><text>x</text></a></svg>',
    // A browser follows `href`, so the link never led to the other.
    '<svg><a href="other.html" xlink:href="https://example.com/"><text>x</text></a></svg>',
    '<base target="_top"><a href="other.html">x</a>',
    // Bases the app's page completes too, or no browser takes; only the first one counts.
    '<base href="/x/"><a href="other.html">x</a>',
    '<base href=""><base href="https://example.com/"><a href="other.html">x</a>',
    '<base href="http:/example.com/"><a href="other.html">x</a>',
    '<base href="https://exa<mple.com/"><a href="other.html">x</a>',
    '<base href="data:text/html,x"><a href="other.html">x</a>',
    '<base href="javascript:0"><a href="other.html">x</a>',
    '<svg><base href="https://example.com/" /></svg><a href="other.html">x</a>',
  ])("leaves a link that leads nowhere as its text: %s", (html) => {
    const { srcdoc } = prepareHtml(html, CIDS);
    const link = read(srcdoc).querySelector("a, area");
    expect(link?.hasAttribute("href")).toBe(false);
    expect(link?.hasAttribute("xlink:href")).toBe(false);
    if (link?.localName === "a") expect(link.textContent).toBe("x");
  });

  it.each([
    "https://example.com/a?b=c d#e",
    "HTTP://example.com",
    "//example.com/a",
    "mailto:alice@example.com?subject=a b",
    "tel:+1555",
    "https://exa<mple.com/",
  ])("leaves an address the app's page has no part in as it is: %s", (href) => {
    const { srcdoc } = prepareHtml(`<a href="${href}">x</a>`, CIDS);
    const link = read(srcdoc).querySelector("a");
    expect(link?.getAttribute("href")).toBe(href);
    expect(link?.getAttribute("target")).toBe("_blank");
  });

  it.each([
    '<base href="https://example.com/m/"><a href="other.html">x</a>',
    '<base href="//example.com/m/"><a href="other.html">x</a>',
    '<base target="_top"><base href="https://example.com/m/"><a href="other.html">x</a>',
    '<a href="other.html">x</a><base href="https://example.com/m/">',
  ])("leaves a relative link to the message's own base: %s", (html) => {
    const link = read(prepareHtml(html, CIDS).srcdoc).querySelector("a");
    expect(link?.getAttribute("href")).toBe("other.html");
    expect(link?.getAttribute("target")).toBe("_blank");
  });

  // To a page of the same scheme, each is a path of the page's own site.
  it.each([
    ['<a href="https:/example.com/a">x</a>', "https://example.com/a"],
    ['<a href="http:example.com">x</a>', "http://example.com/"],
    [
      '<svg><a xlink:href="https:/example.com/"><rect /></a></svg>',
      "https://example.com/",
    ],
  ])("writes out an address short of its slashes: %s", (html, href) => {
    const { srcdoc } = prepareHtml(html, CIDS);
    const link = read(srcdoc).querySelector("a");
    expect(link?.getAttribute("href")).toBe(href);
    expect(link?.hasAttribute("xlink:href")).toBe(false);
    expect(link?.getAttribute("target")).toBe("_blank");
  });

  // The link stays in the frame, so an address given it later would take the frame there.
  it.each([
    '<svg><a href="#here"><rect /><set attributeName="href" to="https://example.com/" /></a></svg>',
    '<svg><a xlink:href="#here"><rect /><animate attributeName="xlink:href" values="https://example.com/" dur="9s" /></a></svg>',
    '<svg><a id="l" href="#here"><rect /></a><set href="#l" attributeName="href" to="https://example.com/" /></svg>',
  ])("lets no animation send a link elsewhere in %s", (html) => {
    expect(prepareHtml(html, CIDS).srcdoc).not.toContain("example.com");
  });

  it.each([
    '<svg><a href="https://example.com/"><rect /><set attributeName="target" to="_self" /></a></svg>',
    '<svg><a href="https://example.com/"><rect /><animate attributeName="target" values="_self" dur="9s" /></a></svg>',
    '<svg><a id="l" href="https://example.com/"><rect /></a><set href="#l" attributeName="target" to="_self" /></svg>',
  ])("lets no animation bring a link's target back in %s", (html) => {
    const doc = read(prepareHtml(html, CIDS).srcdoc);
    expect(doc.querySelector("set, animate")).toBeNull();
    expect(doc.querySelector("a")?.getAttribute("target")).toBe("_blank");
  });

  it("keeps an animation of anything else", () => {
    const { srcdoc } = prepareHtml(
      '<svg><rect><animate attributeName="width" values="1;9" dur="9s" /></rect></svg>',
      CIDS,
    );
    expect(read(srcdoc).querySelector("animate")).not.toBeNull();
  });

  it("takes the href off MathML, whose links have no target, but not off HTML inside it", () => {
    // happy-dom gives MathML HTML's namespace; this parser gives it its own, as a browser's does.
    const Real = DOMParser;
    vi.stubGlobal(
      "DOMParser",
      class {
        parseFromString(html: string, type: DOMParserSupportedType) {
          const doc = new Real().parseFromString(html, type);
          for (const el of doc.querySelectorAll("math, mrow, mi, mtext")) {
            Object.defineProperty(el, "namespaceURI", {
              value: "http://www.w3.org/1998/Math/MathML",
            });
          }
          return doc;
        }
      },
    );
    const { srcdoc } = prepareHtml(
      '<math href="https://example.com/1"><mrow href="https://example.com/2"><mi>x</mi></mrow><mtext><a href="https://example.com/3">y</a></mtext></math>',
      CIDS,
    );
    const doc = read(srcdoc);
    const hrefs = [...doc.querySelectorAll("[href]")].map((el) =>
      el.getAttribute("href"),
    );
    expect(hrefs).toEqual(["https://example.com/3"]);
    expect(doc.querySelector("a")?.getAttribute("target")).toBe("_blank");
    expect(doc.querySelector("math")?.textContent).toBe("xy");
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
    const LINK = '⟦link rel="preconnect" href="https://example.com"⟧';
    const hide = (n: number, markup = LINK) => `<b>bold</b>${markup.repeat(n)}`;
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

    it("has the links only a later reading shows opened in a new tab too", () => {
      reveal();
      const { srcdoc } = prepareHtml(
        hide(2, '⟦area href="https://example.com"⟧'),
        CIDS,
      );
      vi.unstubAllGlobals();
      const areas = [...read(srcdoc).querySelectorAll("area")];
      expect(areas.map((area) => area.getAttribute("target"))).toEqual([
        "_blank",
        "_blank",
      ]);
    });

    it("has the pictures only a later reading shows given their address too", () => {
      reveal();
      const { srcdoc } = prepareHtml(
        hide(2, '⟦img src="data:text/html,GIF"⟧'),
        CIDS,
      );
      vi.unstubAllGlobals();
      const images = [...read(srcdoc).querySelectorAll("img")];
      expect(images.map((img) => img.getAttribute("src"))).toEqual([
        "data:application/octet-stream,GIF",
        "data:application/octet-stream,GIF",
      ]);
    });

    it("has the ones to a place in the message kept there", () => {
      reveal();
      const { srcdoc } = prepareHtml(
        hide(2, '⟦area href="#here" target="_top"⟧'),
        CIDS,
      );
      vi.unstubAllGlobals();
      const areas = [...read(srcdoc).querySelectorAll("area")];
      expect(areas.map((area) => area.getAttribute("href"))).toEqual([
        "about:srcdoc#here",
        "about:srcdoc#here",
      ]);
      expect(areas.map((area) => area.getAttribute("target"))).toEqual([
        "_self",
        "_self",
      ]);
    });

    it("has the ones that lead nowhere left as text", () => {
      reveal();
      const { srcdoc } = prepareHtml(hide(2, '⟦area href="other.html"⟧'), CIDS);
      vi.unstubAllGlobals();
      const doc = read(srcdoc);
      expect(doc.querySelectorAll("area")).toHaveLength(2);
      expect(doc.querySelector("area[href]")).toBeNull();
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
