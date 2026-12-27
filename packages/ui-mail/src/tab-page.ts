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

/**
 * Only what the page brings itself, its scripts among it: it asks no host for anything. The frame
 * inherits the policy, and cannot leave for an address outside it either.
 */
const OWN_ONLY = `<meta http-equiv="Content-Security-Policy" content="default-src data: blob: 'unsafe-inline' 'unsafe-eval'">`;

/**
 * A page of ours that shows the sender's in a frame sandboxed to scripts alone, which reaches none
 * of the app's storage or cookies. `preview` is for the viewer, where a look at a part tells its
 * sender nothing; a browser tab shows it as the web page it is. The frame holds the markup itself (`srcdoc`): an object URL of
 * it, opened from the frame's own menu, would run as the app, and Chromium loads no `data:` URL
 * over 2 MB in a frame.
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
    `<iframe sandbox="allow-scripts" title="${entities(title)}" srcdoc="${entities(base + html)}"></iframe>`,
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
