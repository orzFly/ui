import {
  isHtmlFile,
  isImageFile,
  isPdfFile,
  isTextFile,
} from "@orz/ui-content";
import type { AttachmentItem } from "@orz/ui-content/attachment";
import { useEffect, useState } from "react";
import type { MailPart } from "./parse.ts";
import { htmlPage, imagePage } from "./tab-page.ts";

/** UTF-8 when the bytes are valid UTF-8, else windows-1252, as postal-mime reads a body. */
function decodeText(content: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    return new TextDecoder("windows-1252").decode(content);
  }
}

/** What no browser shows, whatever the bytes look like: opened, it is saved. */
const SAVED = "application/octet-stream";

const PDF = "application/pdf";
const SVG = "image/svg+xml";
const TEXT = "text/plain;charset=utf-8";

/**
 * The types a browser shows by itself and runs no script of the file's from. An object URL's page
 * is on the app's own origin, and the sender wrote both the type and the bytes, so no other type
 * reaches one: a type missing here costs the reader a view, where one missing from a list of
 * dangerous ones would run the sender's script as the app.
 */
const INERT = new Set([
  PDF,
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

function isSvgFile(part: MailPart): boolean {
  if (part.mime === SVG) return true;
  // An image by its name alone, so of no type that says otherwise.
  return (
    isImageFile(part) &&
    !part.mime.startsWith("image/") &&
    /\.svg$/i.test(part.name)
  );
}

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

/**
 * A part's addresses, none of which runs the sender's script on the app's origin when it is opened
 * as a page: a link can be, and so can the address of an image or a frame, from the browser's own
 * menu. `made` makes an object URL and keeps it to be revoked.
 */
function addressesOf(part: MailPart, made: (blob: Blob) => string) {
  const { name, content } = part;
  const bytes = new Blob([content], { type: SAVED });
  const saved = made(bytes);
  if (isHtmlFile(part)) {
    const page = made(htmlPage(name, content, decodeText));
    return { saved, url: page, tab: page };
  }
  if (isSvgFile(part)) {
    // Unlike an object URL's, the page of a data: URL is on an origin of its own.
    const url = `data:${SVG};base64,${base64(new Uint8Array(content))}`;
    return { saved, url, tab: made(imagePage(name, url)) };
  }
  if (isTextFile(part)) {
    const url = made(new Blob([decodeText(content)], { type: TEXT }));
    return { saved, url, tab: url };
  }
  const type = isPdfFile(part) ? PDF : part.mime;
  if (!INERT.has(type)) return { saved, url: saved, tab: undefined };
  const url = made(bytes.slice(0, bytes.size, type));
  return { saved, url, tab: url };
}

export type MailFiles = {
  items: AttachmentItem[];
  /** Where a browser tab shows a file, by its key; none for one a browser would only save. */
  tabs: Map<AttachmentItem["key"], string>;
};

/**
 * The parts as files a viewer can open, each at addresses made for it. Null until they exist,
 * since a renderer refuses a file without one; they are revoked when the parts change or the
 * caller unmounts.
 */
export function useMailFiles(parts: MailPart[]): MailFiles | null {
  const [files, setFiles] = useState<
    (MailFiles & { parts: MailPart[] }) | null
  >(null);
  useEffect(() => {
    const urls: string[] = [];
    const made = (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return url;
    };
    const tabs: MailFiles["tabs"] = new Map();
    const items = parts.map((part, key): AttachmentItem => {
      const { saved, url, tab } = addressesOf(part, made);
      if (tab !== undefined) tabs.set(key, tab);
      return {
        kind: "file",
        key,
        name: part.name,
        mime: part.mime,
        size: part.size,
        url,
        downloadUrl: saved,
        rawUrl: saved,
        load: async () => decodeText(part.content),
      };
    });
    setFiles({ parts, items, tabs });
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [parts]);
  // URLs made for an earlier message are already revoked.
  return files?.parts === parts ? files : null;
}
