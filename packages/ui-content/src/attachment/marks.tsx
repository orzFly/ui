import "#base/attachment-mark.css";
import "#look/attachment-mark.css";
import { LinkChip } from "@orz/ui/components/link-chip";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import { FileQuestionMarkIcon, FileXIcon, type LucideIcon } from "lucide-react";
import { partClass } from "../names.ts";
import { fileIcon } from "./icon.ts";
import type { FileSource } from "./viewer.tsx";

const MARK = partClass("attachment-mark");
const ICON = partClass("attachment-mark-icon");
const NAME = partClass("attachment-mark-name");
const PENDING = partClass("attachment-mark-pending");

/**
 * A file a document names but cannot open, in a hollow in the line: its icon, its name, and the word
 * that says why.
 */
function UnopenableMark({
  icon: Icon,
  name,
  word,
  className,
  ...data
}: {
  icon: LucideIcon;
  name: string;
  word: string;
  className?: string;
} & { [attr: `data-${string}`]: string }) {
  return (
    <span
      data-slot={slotOf("attachment-mark")}
      className={clsx(MARK, className)}
      {...data}
    >
      <Icon
        aria-hidden
        data-slot={slotOf("attachment-mark-icon")}
        className={ICON}
      />
      <span
        dir="auto"
        data-slot={slotOf("attachment-mark-name")}
        className={NAME}
      >
        {name}
      </span>
      <span>{word}</span>
    </span>
  );
}

/**
 * Where a document links or embeds a file that was deleted: the name it was linked under, struck
 * through, with the word a broken image would otherwise leave the reader to guess.
 */
export function DeletedAttachmentMark({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <UnopenableMark
      icon={FileXIcon}
      name={name}
      word="deleted"
      className={className}
      data-attachment-deleted=""
    />
  );
}

/** Where a document links or embeds a file that does not exist: its name, and "not found". */
export function MissingAttachmentMark({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <UnopenableMark
      icon={FileQuestionMarkIcon}
      name={name}
      word="not found"
      className={className}
      data-attachment-missing=""
    />
  );
}

/**
 * Where a document embeds a file the app is still looking up: a muted chip with the file's icon
 * and name, fading in only once the wait is long enough to notice. A link to the file's `url`,
 * or, with `link={false}`, the same chip as a `span`, for an image already inside a link.
 */
export function PendingAttachmentMark({
  file,
  link = true,
  className,
}: {
  file: FileSource;
  link?: boolean;
  className?: string;
}) {
  const chip = {
    icon: fileIcon(file),
    // The chip truncates its label, as AttachmentLink's does.
    title: file.name,
    className: clsx(PENDING, className),
    "data-attachment-pending": "",
  };
  if (!link) {
    return (
      <LinkChip asChild {...chip}>
        <span>{file.name}</span>
      </LinkChip>
    );
  }
  return (
    <LinkChip href={file.url} {...chip}>
      {file.name}
    </LinkChip>
  );
}
