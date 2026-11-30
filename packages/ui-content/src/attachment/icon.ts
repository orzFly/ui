import {
  AppWindowIcon,
  FileArchiveIcon,
  FileBracesIcon,
  FileCode2Icon,
  FileDiffIcon,
  FileHeadphoneIcon,
  FileIcon,
  FilePlayIcon,
  FileTerminalIcon,
  FileTextIcon,
  ImageIcon,
  type LucideIcon,
  MailIcon,
  WorkflowIcon,
} from "lucide-react";
import {
  type FileLike,
  isArchiveFile,
  isAudioFile,
  isHtmlFile,
  isImageFile,
  isJsonFile,
  isLogFile,
  isMailFile,
  isMermaidFile,
  isPatchFile,
  isProseFile,
  isTextFile,
  isVideoFile,
} from "../file-kind.ts";
import type { ComparePair } from "./compare-canvas.tsx";

/**
 * One icon per kind of content, behind every marker on the page: list rows, link chips, a
 * block's header, the viewer's title. Files and fences are both told by kind here, so a block
 * wears the same icon whichever way it reached the page.
 */
const ICONS = {
  image: ImageIcon,
  html: AppWindowIcon,
  patch: FileDiffIcon,
  mermaid: WorkflowIcon,
  log: FileTerminalIcon,
  json: FileBracesIcon,
  prose: FileTextIcon,
  code: FileCode2Icon,
  archive: FileArchiveIcon,
  // `FileHeadphone` and `FilePlay` are lucide's current names for the audio
  // and video file glyphs; `FileAudio` and `FileVideo` still import, as
  // aliases, but render under the new names, which is what the class in the
  // DOM says, and what the tests therefore have to match.
  audio: FileHeadphoneIcon,
  video: FilePlayIcon,
  mail: MailIcon,
  binary: FileIcon,
} satisfies Record<string, LucideIcon>;

type Kind = keyof typeof ICONS;

/** The text kinds that have an icon of their own; other text is code. */
function textKind(file: FileLike): Kind | undefined {
  if (isHtmlFile(file)) return "html";
  if (isPatchFile(file)) return "patch";
  if (isMermaidFile(file)) return "mermaid";
  if (isLogFile(file)) return "log";
  if (isJsonFile(file)) return "json";
  if (isProseFile(file)) return "prose";
  return undefined;
}

/**
 * A terminal recording plays as a video does, though it is JSON lines that read as text; named or
 * typed so, as `@orz/ui-asciinema` takes it.
 */
function isRecording(file: FileLike): boolean {
  return (
    /\.cast$/i.test(file.name) ||
    file.mime?.split(";")[0]?.trim().toLowerCase() === "application/x-asciicast"
  );
}

/**
 * The binary kinds are tested after every text kind: `.ts` is a TypeScript source and an MPEG
 * transport stream, and `isTextFile` has to get the first look at it.
 */
function fileKind(file: FileLike): Kind {
  if (isImageFile(file)) return "image";
  if (isRecording(file)) return "video";
  const text = textKind(file);
  if (text !== undefined) return text;
  if (isTextFile(file)) return "code";
  if (isArchiveFile(file)) return "archive";
  if (isAudioFile(file)) return "audio";
  if (isVideoFile(file)) return "video";
  if (isMailFile(file)) return "mail";
  return "binary";
}

// Tags that name no extension but say the text is plain.
const PLAIN_TAGS = new Set(["text", "plain", "plaintext"]);

/**
 * A fence's tag is told as an extension of the same name, so `diff` is a patch and `md` prose;
 * only text kinds count, so a tag that names an image (`svg`) is the code it shows. Untagged text
 * is plain, as a header that names it `text` says.
 */
function langKind(lang: string | undefined): Kind {
  const tag = lang?.trim().toLowerCase() ?? "";
  if (tag === "" || PLAIN_TAGS.has(tag)) return "prose";
  return textKind({ name: `.${tag}` }) ?? "code";
}

/** The icon for a file's kind: code, prose, a patch, a log, JSON, a diagram, media or binary. */
export function fileIcon(file: FileLike): LucideIcon {
  return ICONS[fileKind(file)];
}

/**
 * The icon for text tagged `lang`, as a fence is: the kind the tag names, read from the same table
 * as `fileIcon`, else code. Untagged text is plain text.
 */
export function iconForLang(lang: string | undefined): LucideIcon {
  return ICONS[langKind(lang)];
}

/** What the viewer shows: a file, text drawn as one, or a comparison. */
export type IconSubject = {
  file?: FileLike;
  inline?: { lang?: string; title?: string };
  pair?: ComparePair;
};

/** The extension of a fence's title (`ci.yaml`), for text with no tag. */
function extensionOf(title: string | undefined): string | undefined {
  const dot = title?.lastIndexOf(".") ?? -1;
  return title !== undefined && dot > 0 ? title.slice(dot + 1) : undefined;
}

/**
 * The marker for whatever the viewer shows: a file's kind, text's tag (or its title's extension
 * when untagged), or a comparison's newer side, told by its file or by its source's tag. A
 * comparison of drawings with neither is an image.
 */
export function iconFor({ file, inline, pair }: IconSubject): LucideIcon {
  if (file !== undefined) return fileIcon(file);
  if (inline !== undefined)
    return iconForLang(inline.lang ?? extensionOf(inline.title));
  const side = pair?.after.file ?? pair?.before.file;
  if (side !== undefined) return fileIcon(side);
  const source = pair?.after.source ?? pair?.before.source;
  if (source !== undefined) return iconForLang(source.lang);
  return ImageIcon;
}
