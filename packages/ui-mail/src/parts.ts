import {
  isHtmlFile,
  isImageFile,
  isPdfFile,
  isTextFile,
} from "@orz/ui-content";
import type { AttachmentItem } from "@orz/ui-content/attachment";
import { useEffect, useState } from "react";
import type { MailPart } from "./parse.ts";
import { RASTER, SAVED, svgPicture } from "./picture.ts";
import { htmlPage, imagePage } from "./tab-page.ts";

/** UTF-8 when the bytes are valid UTF-8, else windows-1252, as postal-mime reads a body. */
function decodeText(content: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    return new TextDecoder("windows-1252").decode(content);
  }
}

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

function isSvgFile(part: MailPart): boolean {
  if (part.mime === SVG) return true;
  // An image by its name alone, so of no type that says otherwise.
  return (
    isImageFile(part) &&
    !part.mime.startsWith("image/") &&
    /\.svg$/i.test(part.name)
  );
}

/**
 * A part's addresses, none of which runs the sender's script on the app's origin when it is opened
 * as a page: a link can be, and so can the address of an image or a frame, from the browser's own
 * menu. Nor does a picture's then ask its sender's host for anything. `made` makes an object URL
 * and keeps it to be revoked.
 */
function addressesOf(part: MailPart, made: (blob: Blob) => string) {
  const { name, content } = part;
  const bytes = new Blob([content], { type: SAVED });
  const saved = made(bytes);
  if (isHtmlFile(part)) {
    const page = (preview: boolean) =>
      made(htmlPage(name, content, decodeText, { preview }));
    return { saved, url: page(true), tab: page(false) };
  }
  if (isSvgFile(part)) {
    const url = svgPicture(content);
    if (url === undefined) return { saved, url: saved, tab: undefined };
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
