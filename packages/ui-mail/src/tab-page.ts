import { dataPicture, heldBy, RASTER } from "@orz/ui/lib/picture";

/** Markup as the text of an attribute, whatever the sender wrote. */
const entities = (text: string) =>
  text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const page = (title: string, style: string, body: string, policy = "") =>
  new Blob(
    [
      `<!doctype html><meta charset="utf-8">${policy}<title>${entities(title)}</title>`,
      `<style>${style}</style>${body}`,
    ],
    { type: "text/html" },
  );

/** The encoding a page names for itself, by its byte order mark or early in its markup. */
function charsetOf(content: ArrayBuffer): string | undefined {
  const start = new Uint8Array(content, 0, Math.min(content.byteLength, 1024));
  if (start[0] === 0xfe && start[1] === 0xff) return "utf-16be";
  if (start[0] === 0xff && start[1] === 0xfe) return "utf-16le";
  const head = new TextDecoder("windows-1252").decode(start);
  return /<meta[^>]*\bcharset\s*=\s*["']?\s*([\w:-]+)/i.exec(head)?.[1];
}

function decodeHtml(
  content: ArrayBuffer,
  otherwise: (content: ArrayBuffer) => string,
): string {
  const charset = charsetOf(content);
  if (charset === undefined) return otherwise(content);
  try {
    return new TextDecoder(charset).decode(content);
  } catch {
    // Not an encoding a browser knows either.
    return otherwise(content);
  }
}

/** Only what the page brings itself, and no script. The frame inherits the policy. */
const OWN_ONLY = `<meta http-equiv="Content-Security-Policy" content="default-src data:; style-src data: 'unsafe-inline'; script-src 'none'">`;

/** Firefox looks up the host of every link it shows, unless a page says this before anything else. */
const NO_LOOKUPS = '<meta http-equiv="x-dns-prefetch-control" content="off">';

/** How often a page may turn out to hold more to take out on being read again. */
const MAX_REREADS = 4;

/** How many pages deep a page may hold another; one further in is left out. */
const MAX_DEPTH = 4;

/**
 * The types a browser shows by itself and runs no script of the file's from. An object URL's page
 * is on the app's own origin, and the sender wrote both the type and the bytes, so no other type
 * reaches one: a type missing here costs the reader a view, where one missing from a list of
 * dangerous ones would run the sender's script as the app.
 */
export const INERT = new Set([
  "application/pdf",
  ...RASTER,
  "audio/aac",
  "audio/flac",
  "audio/mp3",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "audio/x-m4a",
  "audio/x-wav",
  "video/mp4",
  "video/ogg",
  "video/quicktime",
  "video/webm",
]);

/** A `script` of these types is a program; of any other, data for one or for the browser. */
const PROGRAM =
  /^\s*(?:module|(?:text|application)\/(?:x-)?(?:java|ecma|live|j)script[\d.]*)?\s*$/i;

/** Where an address may be a script to run. */
const ADDRESSES = ["href", "xlink:href", "src", "data", "action", "formaction"];
const ADDRESSED = "[href], [src], [data], [action], [formaction], svg a";

/** An attribute that runs a script, as the markup and as the element names it. */
const HANDLER_TEXT = /\bon[a-z]{3,}\s*=/i;
const HANDLER = /^on[a-z]{3,}$/i;

/**
 * Whether anything in the page, whose text this is, would run were its scripts to. Each element's
 * attributes are read only where the text has one to find: a page may have elements by the 100,000.
 */
function hasScripts(root: Document | DocumentFragment, text: string): boolean {
  for (const script of root.querySelectorAll("script")) {
    if (PROGRAM.test(script.getAttribute("type") ?? "")) return true;
  }
  for (const el of root.querySelectorAll(ADDRESSED)) {
    for (const name of ADDRESSES) {
      if (/^\s*javascript:/i.test(el.getAttribute(name) ?? "")) return true;
    }
  }
  if (!HANDLER_TEXT.test(text)) return false;
  for (const el of root.querySelectorAll("*")) {
    if (el.getAttributeNames().some((name) => HANDLER.test(name))) return true;
  }
  return false;
}

/** How many pages deep the one being read is, and the addresses of pictures made in them so far. */
type Reading = { depth: number; made: Set<string> };

/** What taking the hosts out of a page found in it. */
type Found = { changed: boolean; scripts: boolean };

/**
 * What a frame, or an element like one, shows from an address: a page's own markup, or an address
 * that shows only what it holds. Neither, for any other: the policy lets every `data:` page in, and
 * has no say in what that page has a browser connect to.
 */
function shownFrom(
  address: string,
  made: Set<string>,
): { html?: string; url?: string } {
  if (/^\s*about:/i.test(address) || made.has(address)) {
    return { url: address };
  }
  if (!/^\s*data:/i.test(address)) return {};
  const url = new URL(address);
  const held = heldBy(url);
  if (held === null) return {};
  if (held.type === "" || held.type === "text/plain" || INERT.has(held.type)) {
    return { url: address };
  }
  if (held.type === "image/svg+xml") {
    const picture = dataPicture(url);
    made.add(picture);
    return { url: picture };
  }
  if (held.type !== "text/html") return {};
  try {
    const bytes = held.bytes();
    const charset = held.charset ?? charsetOf(bytes) ?? "utf-8";
    return { html: new TextDecoder(charset).decode(bytes) };
  } catch {
    // Not base64, or in no encoding that a browser reads.
    return {};
  }
}

/** What a browser may connect for by itself, and what holds a page or markup of its own. */
const TAKEN = "link, meta, iframe, frame, object, embed, template";

/**
 * Takes out what a browser looks up or connects to a host for before there is a request that the
 * policy could refuse: a `link`, and where a frame or the page itself is to go, which Chromium
 * connects to and then refuses. A page within the page is held to the same.
 */
function takeOutHosts(
  root: Document | DocumentFragment,
  text: string,
  reading: Reading,
): Found {
  const found: Found = { changed: false, scripts: hasScripts(root, text) };
  const set = (el: Element, name: string, value: string | null) => {
    if (el.getAttribute(name) === value) return;
    if (value === null) el.removeAttribute(name);
    else el.setAttribute(name, value);
    found.changed = true;
  };
  for (const el of root.querySelectorAll(TAKEN)) {
    const { localName } = el;
    if (localName === "link" || localName === "meta") {
      const leaves =
        localName === "link"
          ? !/^\s*data:/i.test(el.getAttribute("href") ?? "")
          : /^refresh$/i.test(el.getAttribute("http-equiv") ?? "");
      if (!leaves) continue;
      el.remove();
      found.changed = true;
    } else if (localName !== "template") {
      const at = localName === "object" ? "data" : "src";
      const { html, url } = shownFrom(el.getAttribute(at) ?? "", reading.made);
      set(el, at, url ?? null);
      // Only a frame takes markup, and shows it before any address.
      const srcdoc = el.getAttribute("srcdoc") ?? html;
      if (localName === "iframe" && srcdoc !== undefined) {
        const depth = reading.depth + 1;
        const within =
          depth > MAX_DEPTH
            ? undefined
            : withoutHosts(srcdoc, { ...reading, depth });
        if (within?.scripts) found.scripts = true;
        set(el, "srcdoc", within?.html ?? "");
      }
    } else if ("content" in el) {
      // `shadowrootmode` draws what is in one.
      const within = takeOutHosts(
        (el as HTMLTemplateElement).content,
        text,
        reading,
      );
      if (within.changed) found.changed = true;
      if (within.scripts) found.scripts = true;
    }
  }
  return found;
}

/**
 * The page's markup with nothing in it that has a browser look up or connect to a host, and whether
 * it has a script. The frame reads this string and not the tree it was made from, and markup can be
 * written so that the two differ, so it is read again until there is nothing more to take out.
 */
function withoutHosts(
  html: string,
  reading: Reading = { depth: 0, made: new Set() },
): { html: string; scripts: boolean } {
  const parse = (text: string) =>
    new DOMParser().parseFromString(text, "text/html");
  const serialize = (doc: Document) =>
    NO_LOOKUPS + doc.documentElement.outerHTML;
  let scripts = false;
  let text = html.startsWith(NO_LOOKUPS) ? html : NO_LOOKUPS + html;
  for (let i = 0; i <= MAX_REREADS; i++) {
    const doc = parse(text);
    const found = takeOutHosts(doc, text, reading);
    if (found.scripts) scripts = true;
    if (!found.changed) return { html: text, scripts };
    doc.querySelector('meta[http-equiv="x-dns-prefetch-control"]')?.remove();
    text = serialize(doc);
  }
  // Only a page built to outlast the readings gets here. Its text holds no markup to misread.
  return {
    html: `${NO_LOOKUPS}<pre>${entities(parse(text).body.textContent ?? "")}</pre>`,
    scripts,
  };
}

/**
 * A page of ours that shows the sender's in a frame, which holds the markup itself (`srcdoc`): an
 * object URL of it, opened from the frame's own menu, would run as the app, and Chromium loads no
 * `data:` URL over 2 MB in a frame.
 */
function framed(title: string, html: string, sandbox: string, policy = "") {
  // Without it a link to a place in the page is completed with this page's address, and leaves.
  const base = /<base\s[^>]*href/i.test(html)
    ? ""
    : '<base href="about:srcdoc">';
  return page(
    title,
    "html,body{margin:0;height:100%}iframe{display:block;width:100%;height:100%;border:0}",
    `<iframe sandbox="${sandbox}" title="${entities(title)}" srcdoc="${entities(base + html)}"></iframe>`,
    policy,
  );
}

/**
 * The sender's page for a browser tab, as the web page it is: its frame is sandboxed to scripts
 * alone, which reach none of the app's storage or cookies.
 */
export function htmlPage(
  title: string,
  content: ArrayBuffer,
  decode: (content: ArrayBuffer) => string,
): Blob {
  return framed(title, decodeHtml(content, decode), "allow-scripts");
}

/**
 * The sender's page for the viewer, which runs no script and has nothing loaded from elsewhere, and
 * whether it has a script to be missed.
 */
export function htmlPreview(
  title: string,
  content: ArrayBuffer,
  decode: (content: ArrayBuffer) => string,
): { page: Blob; scripts: boolean } {
  const { html, scripts } = withoutHosts(decodeHtml(content, decode));
  return { page: framed(title, html, "", OWN_ONLY), scripts };
}

/** A page of ours that shows an image. An SVG's scripts never run in an `<img>`. */
export function imagePage(title: string, src: string): Blob {
  return page(
    title,
    "body{margin:0}img{display:block;max-width:100%}",
    `<img src="${entities(src)}" alt="${entities(title)}">`,
  );
}
