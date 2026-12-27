import {
  type FileLike,
  isAudioFile,
  isHtmlFile,
  isImageFile,
  isPdfFile,
  isTextFile,
  isVideoFile,
} from "@orz/ui-content";
import type { FileSource } from "@orz/ui-content/attachment";
import { useEffect, useState } from "react";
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

/** The declared type alone, spelled as the lists here spell one: an app may hand on a header. */
const typeOf = ({ mime = "" }: FileLike) =>
  mime.split(";", 1)[0]?.trim().toLowerCase() ?? "";

function isSvgFile(part: FileLike): boolean {
  const type = typeOf(part);
  if (type === SVG) return true;
  // An image by its name alone, so of no type that says otherwise.
  return (
    isImageFile(part) && !type.startsWith("image/") && /\.svg$/i.test(part.name)
  );
}

/** What an app knows of a part: `MailPart` is one, and so is what a page read from its `rawUrl`. */
type PartBytes = FileLike & { content: ArrayBuffer };

/**
 * A part as a file for `Content`, or for a page that draws it by itself. None of its addresses runs
 * the sender's script as the app, opened by itself or not.
 */
export type MailPartFile = FileSource & {
  /**
   * What an `<img>`, a player or a frame draws the part from, by its kind; undefined for a part
   * that none of them draws. An SVG's is a picture still when it is opened by itself, and an HTML
   * part's is a page around the sender's that loads only what that brings itself. Neither asks the
   * sender's host for anything, but a script in an HTML part can still connect to one.
   */
  url?: string;
  /** The bytes as sent, which a browser saves however the link is opened. */
  downloadUrl: string;
  /**
   * Where a link opens the part in a browser tab; undefined for one that a browser would only save.
   * An HTML part is a web page there: it runs its scripts, away from the app's storage and cookies,
   * and loads whatever it names, so its sender can tell that it was opened.
   */
  tabUrl?: string;
};

/**
 * A part of a message as a file, for an app that shows one on a page of its own: `MailMessage`'s list
 * is made of the same. `mime` is the type as the sender wrote it. The file's addresses hold until
 * `revoke` is called; `useMailPartFile` calls it by itself.
 */
export function mailPartFile(
  part: PartBytes,
): MailPartFile & { revoke: () => void } {
  const { name, mime, content } = part;
  const made: string[] = [];
  const addresses = addressesOf(part, (blob) => {
    const url = URL.createObjectURL(blob);
    made.push(url);
    return url;
  });
  return {
    kind: "file",
    name,
    mime,
    size: content.byteLength,
    ...addresses,
    rawUrl: addresses.downloadUrl,
    load: async () => decodeText(content),
    revoke: () => {
      for (const url of made) URL.revokeObjectURL(url);
    },
  };
}

function addressesOf(
  part: PartBytes,
  urlOf: (blob: Blob) => string,
): Pick<MailPartFile, "url" | "tabUrl" | "downloadUrl"> {
  const { name, content } = part;
  const bytes = new Blob([content], { type: SAVED });
  const downloadUrl = urlOf(bytes);
  if (isHtmlFile(part)) {
    const page = (preview: boolean) =>
      urlOf(htmlPage(name, content, decodeText, { preview }));
    return { url: page(true), tabUrl: page(false), downloadUrl };
  }
  if (isSvgFile(part)) {
    const url = svgPicture(content);
    if (url === undefined) return { downloadUrl };
    return { url, tabUrl: urlOf(imagePage(name, url)), downloadUrl };
  }
  if (isTextFile(part)) {
    const url = urlOf(new Blob([decodeText(content)], { type: TEXT }));
    return { url, tabUrl: url, downloadUrl };
  }
  const type = isPdfFile(part) ? PDF : typeOf(part);
  if (INERT.has(type)) {
    const url = urlOf(bytes.slice(0, bytes.size, type));
    return { url, tabUrl: url, downloadUrl };
  }
  // An <img> and a player look at the bytes and not at the type, so they may draw what a tab, going
  // by the type, saves.
  return isImageFile(part) || isAudioFile(part) || isVideoFile(part)
    ? { url: downloadUrl, downloadUrl }
    : { downloadUrl };
}

/**
 * `mailPartFile` for as long as the component shows the part: null until it is made, and while
 * `part` is, and revoked when the part changes or the component unmounts. A part is the same one
 * while its `name`, `mime` and `content` are, so it may be written out in the call.
 */
export function useMailPartFile(
  part: PartBytes | null | undefined,
): MailPartFile | null {
  const name = part?.name;
  const mime = part?.mime;
  const content = part?.content;
  const [made, setMade] = useState<{
    content: ArrayBuffer;
    file: MailPartFile;
  } | null>(null);
  useEffect(() => {
    if (name === undefined || content === undefined) return;
    const { revoke, ...file } = mailPartFile({ name, mime, content });
    setMade({ content, file });
    return revoke;
  }, [name, mime, content]);
  // The addresses made for an earlier part are already revoked.
  return made !== null &&
    made.file.name === name &&
    made.file.mime === mime &&
    made.content === content
    ? made.file
    : null;
}
