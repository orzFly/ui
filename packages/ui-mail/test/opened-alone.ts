import { afterEach, beforeEach } from "vitest";

const blobs = new Map<string, Blob>();

/** Every object URL a test makes and has not revoked, and what it holds. */
export function keepBlobs(): ReadonlyMap<string, Blob> {
  const { createObjectURL, revokeObjectURL } = URL;
  beforeEach(() => {
    blobs.clear();
    URL.createObjectURL = (blob: Blob) => {
      const url = createObjectURL.call(URL, blob);
      blobs.set(url, blob);
      return url;
    };
    URL.revokeObjectURL = (url: string) => {
      revokeObjectURL.call(URL, url);
      blobs.delete(url);
    };
  });
  afterEach(() => {
    Object.assign(URL, { createObjectURL, revokeObjectURL });
  });
  return blobs;
}

export const SCRIPT = "<script>parent.sender</script>";
export const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><image href="https://example.com/a.png"/><script>parent.sender</script></svg>';

/** A part as its sender writes it; its body is `SCRIPT` when it names none. */
export type Part = { name: string; type?: string; body?: string; id?: string };

/** The types a browser runs nothing of a file's from, whoever wrote the file. */
const QUIET =
  /^(?:application\/octet-stream|application\/pdf|text\/plain(?:;charset=utf-8)?|image\/png|audio\/mpeg|video\/mp4)$/;

/** An SVG of ours that holds the sender's as an image, which runs and fetches nothing. */
const FRAMED =
  /^data:image\/svg\+xml,%3Csvg(?:%20\w+%3D%22[^%]*%22|%20xmlns%3D%22http%3A%2F%2Fwww\.w3\.org%2F2000%2Fsvg%22)*%20style%3D%22background%3Aurl\(data:image\/svg\+xml;base64,[\w+/=]+\)[^>]*%2F%3E$/;

/** Says why an address opened as a page of its own would run the sender's script or ask its host. */
export async function harm(url: string): Promise<string | null> {
  if (url.startsWith("data:")) {
    return FRAMED.test(url) ? null : `an SVG that is not in ours: ${url}`;
  }
  const blob = blobs.get(url);
  if (blob === undefined) return `${url} is no address made here`;
  if (QUIET.test(blob.type)) return null;
  if (blob.type !== "text/html") return `served as ${blob.type || "no type"}`;
  const page = await blob.text();
  // Neither a tag of the sender's nor a frame that is not shut in.
  return /^<!doctype html><meta charset="utf-8">(?:<meta http-equiv="Content-Security-Policy" content="[^"<>]*">)?<title>[^<>]*<\/title><style>[^<>]*<\/style>(?:<iframe sandbox="(?:allow-scripts)?" title="[^"<>]*" srcdoc="[^"<>]*"><\/iframe>|<img src="data:[^"<>]*" alt="[^"<>]*">)$/.test(
    page,
  )
    ? null
    : `a page that is not ours: ${page}`;
}

export const PARTS: Part[] = [
  { name: "report.html", type: "text/html" },
  { name: "shout.html", type: "TEXT/HTML; charset=utf-8" },
  { name: "by-name.html", type: "application/octet-stream" },
  { name: "page.xhtml", type: "application/xhtml+xml" },
  { name: "feed.xml", type: "text/xml" },
  { name: "data.xml", type: "application/xml" },
  { name: "news.rss", type: "application/rss+xml" },
  { name: "style.xsl", type: "text/xsl" },
  { name: "logo.svg", type: "image/svg+xml", body: PICTURE },
  { name: "named.png", type: "image/svg+xml", body: PICTURE },
  { name: "by-name.svg", type: "application/octet-stream", body: PICTURE },
  { name: "broken.svg", type: "image/svg+xml", body: `${PICTURE}<` },
  { name: "untyped.bin" },
  { name: "any.bin", type: "*/*" },
  { name: "accent.bin", type: "application/x-\u00e9" },
  { name: "new.bin", type: "application/x-not-invented-yet" },
  { name: "odd.png", type: "image/x+xml" },
  { name: "odd.mp4", type: "video/x+xml" },
  { name: "odd.mp3", type: "audio/x+xml" },
  { name: "not.pdf", type: "application/octet-stream" },
  { name: "shot.png", type: "image/png" },
  { name: "clip.mp4", type: "video/mp4" },
  { name: "song.mp3", type: "audio/mpeg" },
  { name: "notes.txt", type: "text/plain" },
  { name: "fwd.eml", type: "message/rfc822" },
];
