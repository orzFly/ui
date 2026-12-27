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

/** Only what the page brings itself, its scripts among it. The frame inherits the policy. */
const OWN_ONLY = `<meta http-equiv="Content-Security-Policy" content="default-src data: blob: 'unsafe-inline' 'unsafe-eval'">`;

/** Addresses of the page's own making, which are of no host. */
const OWN = /^\s*(?:data|blob|about|javascript):/i;

/**
 * Takes out what the policy refuses and a browser looks up or connects to a host for all the same:
 * a `link`, and where a frame or the page itself is to go, which Chromium connects to and then
 * refuses. A script of the page's can put any of them back, or connect by itself.
 */
function takeOutHosts(root: Document | DocumentFragment) {
  for (const link of root.querySelectorAll("link[href]")) {
    if (!OWN.test(link.getAttribute("href") ?? "")) link.remove();
  }
  for (const meta of root.querySelectorAll("meta[http-equiv]")) {
    if (/^refresh$/i.test(meta.getAttribute("http-equiv") ?? "")) meta.remove();
  }
  for (const frame of root.querySelectorAll("iframe, frame")) {
    if (!OWN.test(frame.getAttribute("src") ?? "")) {
      frame.removeAttribute("src");
    }
    const srcdoc = frame.getAttribute("srcdoc");
    if (srcdoc !== null) frame.setAttribute("srcdoc", withoutHosts(srcdoc));
  }
  // `shadowrootmode` draws what is in one.
  for (const { content } of root.querySelectorAll("template")) {
    takeOutHosts(content);
  }
}

function withoutHosts(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  takeOutHosts(doc);
  // Firefox looks up the host of every link it shows, unless it is told not to first of all.
  return `<meta http-equiv="x-dns-prefetch-control" content="off">${doc.documentElement.outerHTML}`;
}

/**
 * A page of ours that shows the sender's in a frame sandboxed to scripts alone, which reaches none
 * of the app's storage or cookies. `preview` is for the viewer, where the page loads nothing from
 * elsewhere; a browser tab shows it as the web page it is.
 *
 * The frame holds the markup itself (`srcdoc`): an object URL of it, opened from the frame's own
 * menu, would run as the app, and Chromium loads no `data:` URL over 2 MB in a frame.
 */
export function htmlPage(
  title: string,
  content: ArrayBuffer,
  decode: (content: ArrayBuffer) => string,
  { preview = false } = {},
): Blob {
  const html = decodeHtml(content, decode);
  // Without it a link to a place in the page is completed with this page's address, and leaves.
  const base = /<base\s[^>]*href/i.test(html)
    ? ""
    : '<base href="about:srcdoc">';
  return page(
    title,
    "html,body{margin:0;height:100%}iframe{display:block;width:100%;height:100%;border:0}",
    `<iframe sandbox="allow-scripts" title="${entities(title)}" srcdoc="${entities(base + (preview ? withoutHosts(html) : html))}"></iframe>`,
    preview ? OWN_ONLY : "",
  );
}

/** A page of ours that shows an image. An SVG's scripts never run in an `<img>`. */
export function imagePage(title: string, src: string): Blob {
  return page(
    title,
    "body{margin:0}img{display:block;max-width:100%}",
    `<img src="${entities(src)}" alt="${entities(title)}">`,
  );
}
