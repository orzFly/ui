import { dataPicture } from "@orz/ui/lib/picture";

/**
 * Everything a remote fetch could leak (that the message was opened, when, from where) is
 * refused by this policy, not by rewriting the markup: a reference the scan below misses is still
 * blocked. Inline styles stay, since mail is styled almost entirely by them. What leaves without
 * asking the policy is the exception, and `removeUngoverned` takes it out.
 */
const CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:";

/**
 * The elements a browser looks up or connects to a host for before there is a request the policy
 * could refuse: a `link` that says `preconnect` or `dns-prefetch`, and a frame, whose `src`
 * Chromium connects to and then refuses. A frame's `srcdoc` and a `template`, which
 * `shadowrootmode` draws, are here because they hold markup that no selector on this document
 * reaches.
 */
const UNGOVERNED = "link, iframe, frame, template";

const NEW_TAB = { target: "_blank", rel: "noopener noreferrer" };

/**
 * The frame's own address, which a link to a place in the message is written with: the frame reads
 * a relative one against the app's page, and would open that.
 */
export const FRAME_URL = "about:srcdoc";

/** An href that names a place in the message, as written or as rewritten here. */
const IN_MESSAGE = /^\s*(?:about:srcdoc)?#/i;

/**
 * Stand-ins for the app's page: a message has no address of its own, so the frame completes a
 * relative one with the page's. Both schemes, as `http:/other.html` is relative to an `http` page.
 */
const PAGES = ["http://page.invalid/", "https://page.invalid/"];

const MATHML = "http://www.w3.org/1998/Math/MathML";

/** How often a message may turn out to hold more to take out or rewrite on being read again. */
const MAX_REREADS = 4;

const REMOTE = /^\s*(?:https?:)?\/\//i;
const REMOTE_URL = /url\(\s*['"]?\s*(?:https?:)?\/\//i;

function isRemoteSrcset(srcset: string): boolean {
  return srcset.split(",").some((candidate) => REMOTE.test(candidate));
}

/** Whether the document asks for anything off the network: the reader is told it was not loaded. */
function hasRemote(doc: Document): boolean {
  for (const img of doc.querySelectorAll("img")) {
    if (REMOTE.test(img.getAttribute("src") ?? "")) return true;
    if (isRemoteSrcset(img.getAttribute("srcset") ?? "")) return true;
  }
  for (const source of doc.querySelectorAll("source[srcset]")) {
    if (isRemoteSrcset(source.getAttribute("srcset") ?? "")) return true;
  }
  for (const el of doc.querySelectorAll("[background]")) {
    if (REMOTE.test(el.getAttribute("background") ?? "")) return true;
  }
  for (const link of doc.querySelectorAll("link[href]")) {
    if (REMOTE.test(link.getAttribute("href") ?? "")) return true;
  }
  for (const frame of doc.querySelectorAll("iframe[src], frame[src]")) {
    if (REMOTE.test(frame.getAttribute("src") ?? "")) return true;
  }
  for (const style of doc.querySelectorAll("style")) {
    if (REMOTE_URL.test(style.textContent ?? "")) return true;
    if (/@import\s+['"]?\s*(?:https?:)?\/\//i.test(style.textContent ?? "")) {
      return true;
    }
  }
  for (const el of doc.querySelectorAll("[style]")) {
    if (REMOTE_URL.test(el.getAttribute("style") ?? "")) return true;
  }
  return false;
}

function replaceCid(value: string, cidUrls: Map<string, string>): string {
  if (!/^\s*cid:/i.test(value)) return value;
  const id = decodeURIComponent(value.trim().slice(4)).replace(/^<|>$/g, "");
  return cidUrls.get(id) ?? value;
}

const parse = (html: string) =>
  new DOMParser().parseFromString(html, "text/html");

const serialize = (doc: Document) =>
  `<!doctype html>${doc.documentElement.outerHTML}`;

/** Takes out what would leave despite the policy, and says whether there was any. */
function removeUngoverned(doc: Document): boolean {
  const elements = doc.querySelectorAll(UNGOVERNED);
  for (const el of elements) el.remove();
  // Firefox now and then fetches a srcset before it has read the policy.
  const srcsets = doc.querySelectorAll("[srcset]");
  for (const el of srcsets) el.removeAttribute("srcset");
  return elements.length + srcsets.length > 0;
}

function urlOf(address: string, base?: string): URL | null {
  try {
    return new URL(address, base);
  } catch {
    return null;
  }
}

/** Whether an address leads into the app, whose page completes it. */
const leansOnPage = (address: string) =>
  PAGES.some((page) => urlOf(address, page)?.hostname === "page.invalid");

/** Whether the message says itself what its relative addresses are relative to. */
function hasBase(doc: Document): boolean {
  // The first counts, whether or not it can be used.
  const base = [...doc.querySelectorAll("base[href]")].find(
    (el) => el instanceof HTMLBaseElement,
  );
  const href = base?.getAttribute("href") ?? "";
  const protocol = urlOf(href, PAGES[0])?.protocol;
  // A browser takes none that it cannot read or that is of these schemes.
  if (!protocol || /^(?:data|javascript):$/.test(protocol)) return false;
  return !leansOnPage(href);
}

/**
 * What a link's attributes are to be: one that leaves takes a tab, one within the message stays,
 * and one that says too little to lead anywhere is no link.
 */
function linkAttributes(
  link: Element,
  based: boolean,
): Record<string, string | null> {
  // An SVG link may have either, and `href` wins.
  const href = link.getAttribute("href") ?? link.getAttribute("xlink:href");
  if (href === null) return NEW_TAB;
  if (IN_MESSAGE.test(href)) {
    return {
      href: FRAME_URL + href.slice(href.indexOf("#")),
      "xlink:href": null,
      target: "_self",
    };
  }
  if (based || !leansOnPage(href)) return NEW_TAB;
  // `https:/example.com` is whole, but not to a page of the same scheme until written out.
  return { ...NEW_TAB, href: urlOf(href)?.href ?? null, "xlink:href": null };
}

/**
 * Keeps every link from taking the frame elsewhere, and says whether there was any to change: it
 * opens in a tab of its own, goes to a place in the message, or is only its text. The rest that
 * could, a form or a `meta` refresh, the sandbox refuses.
 */
function governLinks(doc: Document): boolean {
  let changed = false;
  const set = (el: Element, name: string, value: string | null) => {
    if (el.getAttribute(name) === value) return;
    if (value === null) el.removeAttribute(name);
    else el.setAttribute(name, value);
    changed = true;
  };
  // Firefox and WebKit follow an href on any MathML element, in the frame whatever its target.
  for (const el of doc.querySelectorAll("math[href], math [href]")) {
    if (el.namespaceURI === MATHML) set(el, "href", null);
  }
  const based = hasBase(doc);
  for (const link of doc.querySelectorAll("a, area")) {
    for (const [name, value] of Object.entries(linkAttributes(link, based))) {
      set(link, name, value);
    }
  }
  // An SVG link's attributes can be animated, which needs no script and wins over what they say.
  for (const el of doc.querySelectorAll("set, animate")) {
    if (!/target|href/i.test(el.getAttribute("attributeName") ?? "")) continue;
    el.remove();
    changed = true;
  }
  return changed;
}

/**
 * Gives each picture the message holds as a `data:` URL an address that is only a picture when the
 * reader opens it by itself, where this document's policy does not follow it. `made` holds the
 * addresses made so, here and for the parts, and says whether there was another.
 */
function governPictures(doc: Document, made: Set<string>): boolean {
  let changed = false;
  for (const el of doc.querySelectorAll("[src], image")) {
    for (const { name, value } of [...el.attributes]) {
      if (!/^(?:src|(?:xlink:)?href)$/.test(name) || made.has(value)) continue;
      const url = urlOf(value);
      if (url?.protocol !== "data:") continue;
      const picture = dataPicture(url);
      made.add(picture);
      if (picture === value) continue;
      el.setAttribute(name, picture);
      changed = true;
    }
  }
  return changed;
}

/** All of the above, none skipped for what another found. */
function clean(doc: Document, made: Set<string>): boolean {
  return [
    removeUngoverned(doc),
    governLinks(doc),
    governPictures(doc, made),
  ].includes(true);
}

function openHead(doc: Document) {
  const charset = doc.createElement("meta");
  charset.setAttribute("charset", "utf-8");
  const policy = doc.createElement("meta");
  policy.setAttribute("http-equiv", "Content-Security-Policy");
  policy.setAttribute("content", CSP);
  const referrer = doc.createElement("meta");
  referrer.setAttribute("name", "referrer");
  referrer.setAttribute("content", "no-referrer");
  // Firefox looks up the host of every link it shows, and the policy has no say in it. A message
  // cannot turn this back on: the first "off" holds.
  const lookups = doc.createElement("meta");
  lookups.setAttribute("http-equiv", "x-dns-prefetch-control");
  lookups.setAttribute("content", "off");
  // Mail is written for a white page; under a dark theme it stays one, a
  // sheet of paper on the dark ground, rather than black text on black.
  const paper = doc.createElement("style");
  paper.textContent = ":root{color-scheme:light;background:#fff}";
  doc.head.prepend(charset, policy, referrer, lookups, paper);
}

/**
 * Readies an HTML body for a sandboxed `srcdoc`: `cid:` references point at the parts' blob URLs,
 * links open in a new tab, go to their place in the message or, leading nowhere, are text, and the
 * head opens with the content policy, so the frame loads only what the message carries. `DOMParser`
 * runs no script and fetches nothing while it reads.
 */
export function prepareHtml(
  html: string,
  cidUrls: Map<string, string>,
): { srcdoc: string; remote: boolean } {
  const doc = parse(html);

  for (const el of doc.querySelectorAll("[src]")) {
    el.setAttribute("src", replaceCid(el.getAttribute("src") ?? "", cidUrls));
  }
  for (const el of doc.querySelectorAll("[background]")) {
    el.setAttribute(
      "background",
      replaceCid(el.getAttribute("background") ?? "", cidUrls),
    );
  }
  const remote = hasRemote(doc);
  const made = new Set(cidUrls.values());
  clean(doc, made);
  openHead(doc);

  // The frame reads this string, not the tree above, and markup can be written so that the two
  // differ: what the first reading took for a style's text is a link in the second.
  let srcdoc = serialize(doc);
  for (let i = 0; i < MAX_REREADS; i++) {
    const reread = parse(srcdoc);
    if (!clean(reread, made)) return { srcdoc, remote };
    srcdoc = serialize(reread);
  }

  // Only a message built to outlast the readings gets here. Its text holds no markup to misread.
  const text = parse("");
  text.body.textContent = doc.body.textContent;
  openHead(text);
  return { srcdoc: serialize(text), remote };
}
