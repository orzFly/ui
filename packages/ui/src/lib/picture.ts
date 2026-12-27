const TYPE = "image/svg+xml";
const SVG = "http://www.w3.org/2000/svg";
const XLINK = "http://www.w3.org/1999/xlink";
/** The namespaces whose elements a browser acts on wherever they stand; an editor's own are notes. */
const ACTIVE = new Set([
  "http://www.w3.org/1999/xhtml",
  "http://www.w3.org/1998/Math/MathML",
]);

/** What one call of `fromCharCode` takes without overflowing the stack. */
const CHUNK = 0x8000;

function base64(bytes: Uint8Array & { toBase64?: () => string }): string {
  // Measured in Chromium on 8 MiB: 16 ms, and by the loop below, for a browser older than 2025, 300.
  if (bytes.toBase64 !== undefined) return bytes.toBase64();
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(
      null,
      bytes.subarray(i, i + CHUNK) as unknown as number[],
    );
  }
  return btoa(binary);
}

/** The encoding the file begins with or names, given its start read in one byte a letter. */
function encodingOf(start: string): string {
  if (start.startsWith("þÿ")) return "utf-16be";
  if (start.startsWith("ÿþ")) return "utf-16le";
  const named = /^(?:ï»¿)?<\?xml\s[^>]*\sencoding\s*=\s*["']([\w.:-]+)/.exec(
    start,
  )?.[1];
  // One that could be read so is in no encoding of two bytes, whatever it says.
  return named === undefined || /^utf-?16/i.test(named) ? "utf-8" : named;
}

/** The file's text, without the declaration that may name an encoding. */
function decodeXml(bytes: Uint8Array): string {
  const start = new TextDecoder("windows-1252").decode(bytes.subarray(0, 1024));
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(encodingOf(start));
  } catch {
    // Not an encoding a browser knows either.
    decoder = new TextDecoder();
  }
  return decoder.decode(bytes).replace(/^<\?xml\s[\s\S]*?\?>/, "");
}

/** Addresses a picture may name and still ask nobody for anything: a place in it, or data. */
const DATA =
  "data:(?:image/(?:png|jpeg|gif|webp|avif)|font/|application/(?:x-)?font-)";
const WITHIN = new RegExp(`^\\s*(?:#|${DATA})`, "i");
/** CSS that names any other address, or that could without this seeing it. */
const LEAVES = new RegExp(
  `\\\\|@import|\\bsrc\\(|\\bimage(?:-set)?\\(|url\\((?!\\s*["']?\\s*(?:#|${DATA}))`,
  "i",
);

/**
 * Whether the file is only its own drawing: it runs nothing and names nothing outside itself. In
 * doubt it is not, which costs the picture no more than a frame it could have done without.
 */
function isOnlyDrawing(doc: Document, text: string): boolean {
  if (/<\?|<!(?:ENTITY|ATTLIST)/.test(text)) return false;
  for (const el of doc.querySelectorAll("*")) {
    if (ACTIVE.has(el.namespaceURI ?? "")) return false;
    if (el.namespaceURI !== SVG) continue;
    if (el.localName === "script") return false;
    if (el.localName === "style" && LEAVES.test(el.textContent ?? "")) {
      return false;
    }
    for (const { name, localName, namespaceURI, value } of el.attributes) {
      if (name === "xml:base") return false;
      if (namespaceURI !== null && namespaceURI !== XLINK) continue;
      if (/^on/i.test(localName)) return false;
      if (/^(?:href|src)$/i.test(localName)) {
        if (!WITHIN.test(value)) return false;
      } else if (localName === "attributeName") {
        // An animation can set an address or a handler too.
        if (/href|src|^on/i.test(value)) return false;
      } else if (LEAVES.test(value)) {
        return false;
      }
    }
  }
  return true;
}

/** What a browser takes an SVG image's own size and shape from. */
const SIZING = [
  "width",
  "height",
  "viewBox",
  "preserveAspectRatio",
  "font-size",
];

const entities = (text: string) =>
  text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** One clear pixel. */
const BLANK =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * An SVG of ours that draws the sender's as an image, over the whole of itself and at its size. It
 * is a background, not an `<image>`: that is placed by the `viewBox`, so it would be cut off where
 * the picture is given another shape. Nor is it the only background: Firefox's menu offers to open
 * the one an element has, which would be the sender's, and of two it offers neither.
 */
function framed(root: Element, url: string): string {
  const sizes = SIZING.flatMap((name) => {
    const value = root.getAttribute(name);
    return value === null ? [] : [` ${name}="${entities(value)}"`];
  }).join("");
  // Only ours is escaped: the sender's is base64, which a data: URL and url() both take as it is.
  return [
    `data:${TYPE},`,
    encodeURIComponent(`<svg xmlns="${SVG}"${sizes} style="background:url(`),
    url,
    encodeURIComponent(`) 0 0/100% 100% no-repeat,url(${BLANK})"/>`),
  ].join("");
}

/**
 * The address to draw an SVG from; undefined for one that no browser draws. In an `<img>` a browser
 * runs no script of the file's and fetches nothing it names. The same address can be opened as a
 * page from the browser's own menu, and there it does both, so a file with anything to run or fetch
 * is drawn from inside a picture of ours, where it is an image still.
 */
export function svgPicture(content: ArrayBuffer): string | undefined {
  const text = decodeXml(new Uint8Array(content));
  const doc = new DOMParser().parseFromString(text, TYPE);
  const root = doc.documentElement;
  if (
    root?.localName !== "svg" ||
    root.namespaceURI !== SVG ||
    doc.getElementsByTagName("parsererror").length > 0
  ) {
    return undefined;
  }
  // Written out again from the text read here, so that no browser reads another out of the bytes.
  // Unlike an object URL's, the page of a data: URL is on an origin of its own.
  const url = `data:${TYPE};base64,${base64(new TextEncoder().encode(text))}`;
  return isOnlyDrawing(doc, text) ? url : framed(root, url);
}

/** The images a browser shows by themselves that hold nothing but a picture. */
export const RASTER = [
  "image/apng",
  "image/avif",
  "image/bmp",
  "image/gif",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/vnd.microsoft.icon",
  "image/webp",
  "image/x-icon",
];

/** What no browser shows, whatever the bytes look like: opened, it is saved. */
export const SAVED = "application/octet-stream";

/** What an `<img>` fails on, as on any file that is no picture. */
const NO_PICTURE = `data:${SAVED},`;

/** What a `data:` URL holds: its type, and its bytes. Null for one without data. */
export function heldBy(url: URL) {
  // Parsed, it is ASCII: each character or escape of its data is one byte.
  const [whole = ""] = url.href.split("#", 1);
  const comma = whole.indexOf(",");
  if (comma < 0) return null;
  const params = whole.slice("data:".length, comma);
  const data = whole.slice(comma + 1);
  const inBase64 = /;\s*base64\s*$/i.test(params);
  return {
    type: params.split(";", 1)[0]?.trim().toLowerCase() ?? "",
    charset: /;\s*charset\s*=\s*"?([\w:-]+)/i.exec(params)?.[1],
    /** The same data under a type no browser shows. */
    saved: `data:${SAVED}${inBase64 ? ";base64" : ""},${data}`,
    /** Throws when the data is not the base64 it is said to be. */
    bytes: () => {
      const binary = data.replace(/%([\da-f]{2})/gi, (_, hex) =>
        String.fromCharCode(Number.parseInt(hex, 16)),
      );
      return Uint8Array.from(inBase64 ? atob(binary) : binary, (c) =>
        c.charCodeAt(0),
      ).buffer;
    },
  };
}

/**
 * The address to draw a picture from that the message holds as a `data:` URL, by the same rule: a
 * browser draws an image whatever its type says it is, and opens it as a page of that type.
 */
export function dataPicture(url: URL): string {
  const held = heldBy(url);
  if (held === null || held.type === SAVED || RASTER.includes(held.type)) {
    return url.href;
  }
  if (held.type !== TYPE) return held.saved;
  try {
    const picture = svgPicture(held.bytes());
    if (picture !== undefined) return picture;
  } catch {
    // Not base64, so no browser draws it.
  }
  return NO_PICTURE;
}

/** An SVG by its type, or by its name where the type says nothing. */
function isSvg(file: Blob, type: string): boolean {
  if (type !== "" && type !== SAVED) return type === TYPE;
  return "name" in file && /\.svg$/i.test(String(file.name));
}

/**
 * The address to draw a file from that the reader chose, dropped or pasted. Whatever the file is, the
 * address is only a picture when it is opened by itself, from the browser's own menu or in a tab: an
 * object URL is on the app's own origin, and of a file that is no plain picture, a page there. An SVG
 * is read first, so its address is a promise; any other's is there at once, and one that no browser
 * draws fails in its `<img>` as it would have. It holds until `revoke`; `usePictureUrl` sees
 * to both.
 */
export function pictureUrl(file: Blob): {
  url: string | Promise<string>;
  revoke: () => void;
} {
  const type = file.type.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  if (isSvg(file, type)) {
    const url = file.arrayBuffer().then(
      (content) => svgPicture(content) ?? NO_PICTURE,
      () => NO_PICTURE,
    );
    return { url, revoke: () => {} };
  }
  // A browser goes by the bytes to draw a picture, and by the type to open it.
  const url = URL.createObjectURL(
    file.slice(0, file.size, RASTER.includes(type) ? type : SAVED),
  );
  return { url, revoke: () => URL.revokeObjectURL(url) };
}
