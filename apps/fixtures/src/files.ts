import type { ContentSource, Dimensions } from "@orz/ui-content";
import type { FileSource } from "@orz/ui-content/attachment";
import type { FileResolver } from "@orz/ui-markdown";
import { useSyncExternalStore } from "react";
import appendixText from "./attachment/appendix.md?raw";
import zipUrl from "./attachment/bundle.zip?url&no-inline";
import chapterText from "./attachment/chapter.md?raw";
import webmUrl from "./attachment/clip.webm?url&no-inline";
import htmlText from "./attachment/demo.html?raw";
import tsText from "./attachment/fetch-task.ts?raw";
import pngUrl from "./attachment/gradient.png?url&no-inline";
import guideText from "./attachment/guide.md?raw";
import svgText from "./attachment/logo.svg?raw";
import svgUrl from "./attachment/logo.svg?url&no-inline";
import pdfUrl from "./attachment/paper.pdf?url&no-inline";
import settingsAfterUrl from "./attachment/settings-after.svg?url&no-inline";
import settingsBeforeUrl from "./attachment/settings-before.svg?url&no-inline";
import spriteUrl from "./attachment/sprite.png?url&no-inline";
import oggUrl from "./attachment/tone.ogg?url&no-inline";
import seriesText from "./patch/series.patch?raw";

/** A blob: URL for `blob` in a browser; the server has none to give, so it writes no address. */
const objectUrl = (blob: Blob) =>
  typeof document === "undefined" ? undefined : URL.createObjectURL(blob);

/**
 * A text file as an app would describe one: a `url` to download (a blob, here, made in the
 * browser alone) and a `load` for the renderers that need the text. A page that prerenders one
 * resolves it through `hydratedResolver`.
 */
export function textFile(name: string, mime: string, text: string): FileSource {
  // UTF-8 said outright, or a tab that opens the URL reads the text as Latin-1.
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  return {
    kind: "file",
    name,
    mime,
    size: blob.size,
    url: objectUrl(blob),
    load: async () => text,
  };
}

export const binary = (
  name: string,
  mime: string,
  url: string,
  size: number,
): FileSource => ({ kind: "file", name, mime, size, url });

/** A picture, its natural size known, as an app that read it at upload describes one. */
const picture = (
  name: string,
  mime: string,
  url: string,
  size: number,
  dimensions: Dimensions,
): FileSource => ({ ...binary(name, mime, url, size), dimensions });

/** Bytes made in code, at a blob: URL made in the browser alone, as `textFile`'s is. */
export function bytesFile(
  name: string,
  mime: string,
  bytes: Uint8Array<ArrayBuffer>,
): FileSource {
  return {
    kind: "file",
    name,
    mime,
    size: bytes.length,
    url: objectUrl(new Blob([bytes], { type: mime })),
  };
}

/**
 * Bytes made in code, as an app describes a file it serves at an address per use: shown from
 * `url`, saved from `downloadUrl` and read by the page from `rawUrl`. Each is a blob of its own,
 * served as such a route would serve the file: `viewMime` for a tab to show, a type no tab shows
 * for the download, the file's own type for the page to read. Each ends in its use (`#view`,
 * `#download`, `#raw`), which a blob URL ignores, so the source and a link's address say which it
 * is.
 */
export function servedApart(
  name: string,
  mime: string,
  bytes: Uint8Array<ArrayBuffer>,
  viewMime = mime,
): FileSource {
  const at = (type: string, use: string) => {
    const url = objectUrl(new Blob([bytes], { type }));
    return url === undefined ? undefined : `${url}#${use}`;
  };
  return {
    kind: "file",
    name,
    mime,
    size: bytes.length,
    url: at(viewMime, "view"),
    downloadUrl: at("application/octet-stream", "download"),
    rawUrl: at(mime, "raw"),
  };
}

/** The bytes of a `data:` URL written in base64, as Vite's `?inline` gives an asset. */
export function dataUrlBytes(dataUrl: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) =>
    c.charCodeAt(0),
  );
}

const subscribeToNothing = () => () => {};

/** The file as the server knows it, which has no blob: URL to give; a served asset keeps its own. */
function asServed(file: FileSource): FileSource {
  if (file.url !== undefined && !file.url.startsWith("blob:")) return file;
  const { url: _, ...rest } = file;
  return rest;
}

/**
 * The file plugins' resolver for a page that prerenders `files`: `resolve` gives a file made in
 * code without its url, and `useSource` gives it its url once the page is hydrated. The server has
 * no blob: URL to write, so a link it did not draw would fail hydration.
 *
 * Each embed and link takes its url by itself, so the plugins built over this stay the same
 * objects through hydration. A new plugin list reaches every lazy view in the document, and one
 * whose component is still on its way gives the server's HTML up for its wait.
 */
export function hydratedResolver(
  files: Record<string, FileSource>,
  nameOf: (href: string) => string | undefined = (href) => href,
): FileResolver {
  const full = new Map(Object.entries(files));
  const bare = new Map(
    [...full].map(([name, file]) => [name, asServed(file)] as const),
  );
  const fileAt = (map: Map<string, FileSource>, href: string) => {
    const name = nameOf(href);
    return name === undefined ? undefined : map.get(name);
  };
  function useHydratedSource(href: string, source: ContentSource) {
    const hydrated = useSyncExternalStore(
      subscribeToNothing,
      () => true,
      () => false,
    );
    return (hydrated ? fileAt(full, href) : undefined) ?? source;
  }
  return {
    resolve: (href) => fileAt(bare, href) ?? null,
    useSource: useHydratedSource,
  };
}

export const PLAIN_DIFF = `diff --git a/src/retry.ts b/src/retry.ts
index d1e5c0a..e2f6a1b 100644
--- a/src/retry.ts
+++ b/src/retry.ts
@@ -1,4 +1,4 @@
-const PAUSE_MS = 250;
+const PAUSE_MS = 500;
 
 /** Runs \`attempt\`, and once more after a pause if it throws. */
 export async function retryOnce<T>(attempt: () => Promise<T>): Promise<T> {
`;

export const FILES: Record<string, FileSource> = {
  "gradient.png": picture("gradient.png", "image/png", pngUrl, 1510, {
    width: 320,
    height: 200,
  }),
  // Tiny and transparent: zoomed in, it shows the checkerboard and pixelated scaling.
  "sprite.png": picture("sprite.png", "image/png", spriteUrl, 232, {
    width: 24,
    height: 24,
  }),
  "logo.svg": {
    ...textFile("logo.svg", "image/svg+xml", svgText),
    url: svgUrl,
    dimensions: { width: 160, height: 160 },
  },
  // A blob, not a served asset: Vite's dev server answers an .html asset URL
  // with a 404. The sandboxed frame still runs it on an opaque origin.
  "demo.html": textFile("demo.html", "text/html", htmlText),
  "paper.pdf": binary("paper.pdf", "application/pdf", pdfUrl, 689),
  "clip.webm": binary("clip.webm", "video/webm", webmUrl, 10556),
  "tone.ogg": binary("tone.ogg", "audio/ogg", oggUrl, 4649),
  "guide.md": textFile("guide.md", "text/markdown", guideText),
  "chapter.md": textFile("chapter.md", "text/markdown", chapterText),
  "appendix.md": textFile("appendix.md", "text/markdown", appendixText),
  // Uploaded with a generic type: the name alone makes it text.
  "fetch-task.ts": textFile(
    "fetch-task.ts",
    "application/octet-stream",
    tsText,
  ),
  "bundle.zip": binary("bundle.zip", "application/zip", zipUrl, 182),
  // Two versions of one screenshot, for comparing: the newer is taller.
  "settings-before.svg": picture(
    "settings-before.svg",
    "image/svg+xml",
    settingsBeforeUrl,
    1704,
    { width: 720, height: 400 },
  ),
  "settings-after.svg": picture(
    "settings-after.svg",
    "image/svg+xml",
    settingsAfterUrl,
    2120,
    { width: 720, height: 460 },
  ),
  "series.patch": textFile("series.patch", "text/x-patch", seriesText),
  // The CLI uploads code under a generic type; the name makes it a patch.
  "pause.diff": textFile("pause.diff", "application/octet-stream", PLAIN_DIFF),
  "notes.patch": textFile(
    "notes.patch",
    "text/x-patch",
    "Not a diff at all, just notes\nsomeone saved as .patch.\n",
  ),
};

export const file = (name: string) => FILES[name] as FileSource;

/** A picture file whose address loads nothing an `<img>` can draw. */
export const BROKEN_PICTURE: FileSource = picture(
  "coverage.png",
  "image/png",
  "data:image/png;base64,AAAA",
  48213,
  { width: 640, height: 360 },
);

/** A flat picture made in code, its address a data: URL: there at once, and the same every time. */
export const tile = (
  name: string,
  fill: string,
  width: number,
  height: number,
): FileSource =>
  picture(
    name,
    "image/svg+xml",
    `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${fill}"/></svg>`,
    )}`,
    1024,
    { width, height },
  );

/** Every kind the viewer knows, plus one it does not. */
export const MIXED = [
  "gradient.png",
  "sprite.png",
  "logo.svg",
  "demo.html",
  "paper.pdf",
  "clip.webm",
  "tone.ogg",
  "guide.md",
  "fetch-task.ts",
  "bundle.zip",
].map(file);

/** A screenshot's two versions, with the natural sizes a comparison is drawn at. */
const versionOf = (name: string) => {
  const picture = file(name);
  return { file: picture, size: picture.dimensions as Dimensions };
};
export const SETTINGS_PAIR = {
  before: versionOf("settings-before.svg"),
  after: versionOf("settings-after.svg"),
};

export const PATCHES = ["series.patch", "pause.diff", "notes.patch"].map(file);

export function resolve(href: string): ContentSource | null {
  if (!href.startsWith("files/")) return null;
  return FILES[href.slice("files/".length)] ?? null;
}

/** Pages a file opened on its own through the mixed set, when it is in it. */
export function group(target: FileSource) {
  const index = MIXED.findIndex((f) => f.name === target.name);
  return index === -1 ? null : { items: MIXED, index };
}
