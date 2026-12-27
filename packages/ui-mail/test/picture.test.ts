import { describe, expect, it } from "vitest";
import { dataPicture, svgPicture } from "../src/picture.ts";

const NS =
  'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';
const HTML = 'xmlns="http://www.w3.org/1999/xhtml"';
const HOST = "https://example.com";
const RECT = '<rect width="9" height="9"/>';

const svg = (body: string, attributes = 'width="9" height="9"') =>
  `<svg ${NS} ${attributes}>${body}</svg>`;
const sheet = (css: string) => svg(`<style>${css}</style>${RECT}`);
const html = (body: string) =>
  svg(`<foreignObject width="9" height="9">${body}</foreignObject>`);

const encode = (text: string) =>
  new TextEncoder().encode(text).buffer as ArrayBuffer;
const base64 = (text: string) => Buffer.from(text).toString("base64");
const asItIs = (text: string) =>
  `data:image/svg+xml;base64,${base64(text.replace(/^<\?xml.*?\?>/, ""))}`;

/** The one element of a picture of ours, which holds the sender's as a background alone. */
function frameOf(url: string | undefined) {
  const [, data = ""] = /^data:image\/svg\+xml,(.*)$/.exec(url ?? "") ?? [];
  const doc = new DOMParser().parseFromString(
    decodeURIComponent(data),
    "image/svg+xml",
  );
  const root = doc.documentElement;
  expect(root.localName).toBe("svg");
  expect(root.childNodes).toHaveLength(0);
  const { style = "", ...sizes } = Object.fromEntries(
    [...root.attributes].map(({ name, value }) => [name, value]),
  );
  delete sizes.xmlns;
  // Two of them, as Firefox's menu opens the background of an element that has one.
  const inside =
    /^background:url\(data:image\/svg\+xml;base64,([\w+/=]+)\) 0 0\/100% 100% no-repeat,url\(data:image\/gif;base64,[\w+/=]+\)$/.exec(
      style,
    )?.[1];
  return {
    sizes,
    inside: inside && Buffer.from(inside, "base64").toString("utf8"),
  };
}

describe("svgPicture", () => {
  it.each([
    ["shapes", svg(RECT)],
    ["a declaration", `<?xml version="1.0" encoding="UTF-8"?>${svg(RECT)}`],
    [
      "a doctype",
      `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">${svg(RECT)}`,
    ],
    [
      "its own gradient, pattern and symbol",
      svg(
        `<defs><linearGradient id="g"/><linearGradient id="h" xlink:href="#g"/></defs><use href="#s"/><rect fill="url(#h)" style="mask:url('#m')"/>`,
      ),
    ],
    [
      "an image in it",
      svg('<image href="data:image/png;base64,AAAA" width="9" height="9"/>'),
    ],
    [
      "a font in it",
      sheet("@font-face{font-family:a;src:url(data:font/woff2;base64,AA)}"),
    ],
    [
      "movement",
      svg(
        `<style>@keyframes a{to{opacity:0}}</style><rect><animate attributeName="x" values="0;9" dur="1s"/></rect>`,
      ),
    ],
    [
      "an editor's notes",
      `<svg ${NS} xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" width="9"><metadata><rdf:type resource="${HOST}/type"/></metadata>${RECT}</svg>`,
    ],
  ])("draws a file from its own address when it is only %s", (_, file) => {
    expect(svgPicture(encode(file))).toBe(asItIs(file));
  });

  it.each([
    ["script", svg(`${RECT}<script>1</script>`)],
    ["HTML script", svg(`<h:script xmlns:h="http://www.w3.org/1999/xhtml"/>`)],
    ["handler", svg(RECT, 'onload="1"')],
    ["handler of an animation", svg('<animate onbegin="1"/>')],
    ["image", svg(`<image href="${HOST}/a.png"/>`)],
    ["image by xlink", svg(`<image xlink:href="${HOST}/a.png"/>`)],
    ["image of no scheme", svg('<image href="//example.com/a.png"/>')],
    ["image that is an SVG", svg('<image href="data:image/svg+xml,a"/>')],
    ["filter's image", svg(`<filter><feImage href="${HOST}/a"/></filter>`)],
    ["link", svg(`<a href="${HOST}">${RECT}</a>`)],
    ["animated address", svg('<image><set attributeName="href"/></image>')],
    ["animated mask", svg(`<set attributeName="mask" to="url(${HOST}/#a)"/>`)],
    ["mask", svg(`<rect mask="url(${HOST}/a#a)"/>`)],
    [
      "mask of no scheme",
      svg('<rect mask="url( &quot;//example.com/a&quot;)"/>'),
    ],
    ["style", svg(RECT, `style="background:url(${HOST}/a)"`)],
    ["style by a variable", sheet(`svg{--a:URL(${HOST}/a)}`)],
    [
      "style of an image set",
      sheet(`svg{background:image-set("${HOST}/a" 1x)}`),
    ],
    ["style by an escape", sheet(`svg{background:u\\72l(${HOST}/a)}`)],
    ["style after one of its own", sheet(`a{b:url(#a)}c{d:url(${HOST}/a)}`)],
    ["import", sheet(`@import "${HOST}/a.css";`)],
    ["font", sheet(`@font-face{src:url(${HOST}/a.woff2)}`)],
    ["base", svg(`<g xml:base="${HOST}/"><use href="#a"/></g>`)],
    ["stylesheet", `<?xml-stylesheet href="${HOST}/a.css"?>${svg(RECT)}`],
    ["HTML image", html(`<img ${HTML} src="${HOST}/a.png"/>`)],
    ["HTML link", svg(`<link ${HTML} rel="preconnect" href="${HOST}"/>`)],
    ["HTML refresh", svg(`<meta ${HTML} http-equiv="refresh"/>`)],
    ["HTML at all", html(`<p ${HTML}>label</p>`)],
  ])(
    "draws a file from inside a picture of ours when it has a %s",
    (_, file) => {
      const { sizes, inside } = frameOf(svgPicture(encode(file)));
      expect(inside).toBe(file.replace(/^<\?xml .*?\?>/, ""));
      expect(sizes.width).toBe(
        file.includes('width="9" height="9">') ? "9" : undefined,
      );
    },
  );

  it("gives ours the size and shape of the sender's, and nothing else of its root", () => {
    const file = svg(
      `<a href="${HOST}"/>`,
      `width="4em" height="50%" viewBox="0 0 8 4" preserveAspectRatio="none" font-size="20" id="a" class="b&quot;/>" onload="1" style="color:red"`,
    );
    expect(frameOf(svgPicture(encode(file))).sizes).toEqual({
      width: "4em",
      height: "50%",
      viewBox: "0 0 8 4",
      preserveAspectRatio: "none",
      "font-size": "20",
    });
    const quoted = svg(`<a href="${HOST}"/>`, `width='9"/>&lt;script/>'`);
    expect(frameOf(svgPicture(encode(quoted))).sizes).toEqual({
      width: '9"/><script/>',
    });
  });

  it("writes the file out in UTF-8, whatever it was in, so what was looked at is what is drawn", () => {
    const text = svg("<text>D\u00e9j\u00e0</text>");
    const declared = (encoding: string) =>
      `<?xml version="1.0" encoding="${encoding}"?>${text}`;
    const latin1 = Uint8Array.from(declared("iso-8859-1"), (c) =>
      c.charCodeAt(0),
    );
    const utf16 = Uint16Array.from(`\ufeff${declared("utf-16")}`, (c) =>
      c.charCodeAt(0),
    );
    for (const file of [
      encode(declared("utf-8")),
      encode(`\ufeff${declared("utf-8")}`),
      latin1.buffer,
      utf16.buffer,
      // Named so by a program that wrote it out in UTF-8 afterwards.
      encode(declared("utf-16")),
      encode(declared("no-such-encoding")),
    ]) {
      expect(svgPicture(file)).toBe(asItIs(text));
    }
  });

  it.each([
    ["is cut short", `<svg ${NS}><image href="${HOST}/a.png"/><g>`],
    ["is of no namespace", "<svg><script>1</script></svg>"],
    ["is another document", `<html ${HTML}><script>1</script></html>`],
    ["is no markup", "GIF89a"],
  ])("has no address for a file no browser draws, as it %s", (_, file) => {
    expect(svgPicture(encode(file))).toBeUndefined();
  });
});

describe("dataPicture", () => {
  const LINKED = svg(`<a href="${HOST}">${RECT}</a>`);
  const picture = (address: string) => dataPicture(new URL(address));

  it("leaves an image as it is", () => {
    const png = "data:image/PNG;base64,AAAA";
    expect(picture(png)).toBe(png);
    expect(picture(asItIs(svg(RECT)))).toBe(asItIs(svg(RECT)));
  });

  it.each([
    ["base64", asItIs(LINKED)],
    ["escaped", `data:image/svg+xml,${encodeURIComponent(LINKED)}`],
    ["of a type with parameters", `data:IMAGE/SVG+xml;charset=utf-8,${LINKED}`],
    ["with a fragment", `${asItIs(LINKED)}#view`],
  ])("draws an SVG %s from inside one of ours", (_, address) => {
    expect(frameOf(picture(address)).inside).toBe(LINKED);
  });

  it.each([
    ["data:text/html;base64,R0lG", "data:application/octet-stream;base64,R0lG"],
    ["data:text/html,GIF%20", "data:application/octet-stream,GIF%20"],
    ["data:,GIF", "data:application/octet-stream,GIF"],
    ["data:image/svg+xml;base64,*", "data:application/octet-stream,"],
    ["data:image/svg+xml,text", "data:application/octet-stream,"],
  ])("gives %s a type that is saved when it is opened", (address, saved) => {
    expect(picture(address)).toBe(saved);
  });
});
