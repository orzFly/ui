import { Content, ContentRenderers, preloadRenderers } from "@orz/ui-content";
import {
  audioContent,
  htmlContent,
  imageContent,
  pdfContent,
  videoContent,
} from "@orz/ui-content/attachment";
import { cleanup, render, renderHook, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeAll, describe, expect, it } from "vitest";
import {
  MailMessage,
  type MailPart,
  mailPartFile,
  useMailPartFile,
} from "../src/index.ts";
import {
  harm,
  keepBlobs,
  PARTS,
  type Part,
  PICTURE,
  SCRIPT,
} from "./opened-alone.ts";

const RENDERERS = [
  imageContent(),
  htmlContent(),
  pdfContent(),
  videoContent(),
  audioContent(),
];
beforeAll(() => preloadRenderers(RENDERERS));

const blobs = keepBlobs();

const bytes = (text: string) =>
  Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer;
const fileOf = ({ name, type, body = SCRIPT }: Part) => ({
  name,
  mime: type,
  content: bytes(body),
});

/** Types as a header spells them, which postal-mime tidies and an app may not. */
const SPELLED: Part[] = [
  { name: "a", type: "Text/HTML; charset=utf-8" },
  { name: "a", type: " APPLICATION/XHTML+XML " },
  { name: "a", type: "Image/SVG+XML; charset=utf-8", body: PICTURE },
  { name: "a", type: "image/png;" },
  { name: "a", type: "image/png, text/html" },
  { name: "a", type: "image/svg+xml\n", body: PICTURE },
];

describe("mailPartFile", () => {
  it.each([...PARTS, ...SPELLED])(
    "gives no address that runs the sender's script as the app or asks its host: $name as $type",
    async (part) => {
      const file = mailPartFile(fileOf(part));
      const { url, tabUrl, downloadUrl, rawUrl } = file;
      for (const each of [url, tabUrl, downloadUrl, rawUrl]) {
        if (each !== undefined) expect(await harm(each)).toBeNull();
      }
      const saved = blobs.get(downloadUrl);
      expect(saved?.type).toBe("application/octet-stream");
      expect(await saved?.text()).toBe(part.body ?? SCRIPT);
      expect(rawUrl).toBe(downloadUrl);
      expect(file.size).toBe(saved?.size);
      file.revoke();
      expect([...blobs.keys()]).toEqual([]);
    },
  );

  it("says what draws a part, what a tab shows, and what is only saved", () => {
    const given = (name: string, type?: string, body?: string) => {
      const urls = mailPartFile(fileOf({ name, type, body }));
      return [urls.url, urls.tabUrl].map((url) =>
        url === undefined
          ? "none"
          : url === urls.downloadUrl
            ? "saved"
            : (blobs.get(url)?.type ?? url.slice(0, url.indexOf(","))),
      );
    };
    const html = ["text/html", "text/html"];
    const text = ["text/plain;charset=utf-8", "text/plain;charset=utf-8"];
    const svg = ["data:image/svg+xml", "text/html"];
    expect(given("a.html", "text/html")).toEqual(html);
    expect(given("a.html")).toEqual(html);
    expect(given("a.txt", "text/plain; charset=utf-8")).toEqual(text);
    expect(given("a.patch", "application/octet-stream")).toEqual(text);
    expect(given("a", "Image/SVG+XML; charset=utf-8", PICTURE)).toEqual(svg);
    expect(given("a.svg", undefined, PICTURE)).toEqual(svg);
    expect(given("a", "IMAGE/PNG")).toEqual(["image/png", "image/png"]);
    expect(given("a.pdf")).toEqual(["application/pdf", "application/pdf"]);
    // Drawn by its bytes, whatever its type, and still no page of any.
    for (const name of ["a.png", "a.mp4", "a.mp3"]) {
      expect(given(name)).toEqual(["saved", "none"]);
    }
    expect(given("a", "image/x+xml")).toEqual(["saved", "none"]);
    // Nothing draws these.
    expect(given("a.zip", "application/zip")).toEqual(["none", "none"]);
    expect(given("a", "message/rfc822")).toEqual(["none", "none"]);
    expect(given("a.svg", "image/svg+xml", "<svg>")).toEqual(["none", "none"]);
  });

  it("is where the list of a message takes its addresses from", async () => {
    /** An address by what it holds, as each object URL is another. */
    const held = async (url: string | null | undefined) => {
      const blob = blobs.get(url ?? "");
      return blob ? `${blob.type}: ${await blob.text()}` : url;
    };
    for (const part of PARTS) {
      const { name, type = "application/octet-stream", body = SCRIPT } = part;
      const raw = [
        "Subject: Report",
        'Content-Type: multipart/mixed; boundary="b"',
        "",
        "--b",
        `Content-Type: ${type}`,
        `Content-Disposition: attachment; filename="${name}"`,
        "Content-Transfer-Encoding: base64",
        "",
        btoa(body),
        "--b--",
        "",
      ].join("\r\n");
      render(<MailMessage raw={raw} />);
      const saves = await screen.findByRole("link", {
        name: `download ${name}`,
      });
      const link = document.querySelector("section a:not([download])");
      const urls = mailPartFile({ name, mime: type, content: bytes(body) });
      expect(await held(link?.getAttribute("href"))).toBe(
        await held(urls.tabUrl ?? urls.url ?? urls.downloadUrl),
      );
      expect(await held(saves.getAttribute("href"))).toBe(
        await held(urls.downloadUrl),
      );
      const picture = document.querySelector("section img");
      if (picture) {
        expect(await held(picture.getAttribute("src"))).toBe(
          await held(urls.url ?? urls.downloadUrl),
        );
      }
      cleanup();
      urls.revoke();
    }
  });
});

describe("useMailPartFile", () => {
  const FIRST = bytes(SCRIPT);

  it.each(PARTS)(
    "draws and saves a part on a page of the app's own from nothing else: $name as $type",
    async (part) => {
      const sent = fileOf(part);
      function PartPage() {
        const file = useMailPartFile({ ...sent });
        return (
          file && (
            <ContentRenderers renderers={RENDERERS}>
              <a href={file.downloadUrl} download={file.name}>
                Download
              </a>
              <Content source={file} placement="viewer" />
            </ContentRenderers>
          )
        );
      }
      render(<PartPage />);
      const seen = [...document.querySelectorAll("[href], [src]")].map(
        (el) => el.getAttribute("href") ?? el.getAttribute("src") ?? "",
      );
      // Download, and what draws the part or saves it.
      expect(seen).toHaveLength(2);
      expect(await Promise.all(seen.map(harm))).toEqual([null, null]);
    },
  );
  const picture = { name: "a.svg", mime: "image/svg+xml" };
  /** What a page has before it has read the part. */
  type Unread = Pick<MailPart, "name" | "content"> | null;

  it("keeps the addresses while the part is the same, and revokes them after it", () => {
    const [first, second] = [bytes(PICTURE), bytes(PICTURE)];
    const { result, rerender, unmount } = renderHook(
      ({ content }) => useMailPartFile({ ...picture, content }),
      { initialProps: { content: first }, wrapper: StrictMode },
    );
    const urls = result.current;
    expect(urls?.url).toMatch(/^data:/);
    expect(blobs.has(urls?.downloadUrl ?? "")).toBe(true);
    expect(blobs.has(urls?.tabUrl ?? "")).toBe(true);
    // The part written out again, by a render of its page.
    rerender({ content: first });
    expect(result.current).toBe(urls);

    rerender({ content: second });
    expect(result.current?.downloadUrl).not.toBe(urls?.downloadUrl);
    expect(blobs.has(urls?.downloadUrl ?? "")).toBe(false);
    expect([...blobs.keys()].sort()).toEqual(
      [result.current?.downloadUrl, result.current?.tabUrl].sort(),
    );
    unmount();
    expect(blobs.size).toBe(0);
  });

  it("never hands on the addresses of the part before, which are revoked", () => {
    const seen: [string, string | undefined][] = [];
    const { rerender } = renderHook(
      ({ name }) => {
        const urls = useMailPartFile({ name, content: FIRST });
        seen.push([name, urls?.tabUrl && blobs.get(urls.tabUrl)?.type]);
      },
      { initialProps: { name: "a.html" } },
    );
    rerender({ name: "a.txt" });
    expect(seen).toEqual([
      ["a.html", undefined],
      ["a.html", "text/html"],
      ["a.txt", undefined],
      ["a.txt", "text/plain;charset=utf-8"],
    ]);
  });

  it("makes others for a part that comes back, and not those it gave back", () => {
    const seen: (string | undefined)[] = [];
    const part = { name: "a.txt", content: FIRST };
    const { rerender } = renderHook(
      ({ part }) => seen.push(useMailPartFile(part)?.downloadUrl),
      { initialProps: { part: part as Unread } },
    );
    const [, first] = seen;
    expect(first).toMatch(/^blob:/);
    rerender({ part: null });
    seen.length = 0;
    rerender({ part });
    expect(seen).not.toContain(first);
    expect(blobs.has(seen.at(-1) ?? "")).toBe(true);
  });

  it("makes none while there is no part", () => {
    const { result, rerender } = renderHook(
      ({ part }) => useMailPartFile(part),
      { initialProps: { part: null as Unread } },
    );
    expect(result.current).toBeNull();
    rerender({ part: { name: "a.txt", content: FIRST } });
    expect(result.current?.downloadUrl).toMatch(/^blob:/);
    rerender({ part: null });
    expect(result.current).toBeNull();
    expect(blobs.size).toBe(0);
  });
});
