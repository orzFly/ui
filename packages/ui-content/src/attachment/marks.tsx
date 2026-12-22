import { LinkChip } from "@orz/ui/components/link-chip";
import { cn } from "@orz/ui/lib/utils";
import { FileQuestionMarkIcon, FileXIcon, type LucideIcon } from "lucide-react";
import { fileIcon } from "./icon.ts";
import type { FileSource } from "./viewer.tsx";

/**
 * A file a document names but cannot open, in a dashed box: its icon, its name, and the word that
 * says why. The icon, the strike and the word each tell a deleted file from a missing one, so
 * neither rests on one cue alone.
 */
function UnopenableMark({
  icon: Icon,
  name,
  struck,
  word,
  className,
  ...data
}: {
  icon: LucideIcon;
  name: string;
  struck: boolean;
  word: string;
  className?: string;
} & { [attr: `data-${string}`]: string }) {
  return (
    <span
      data-slot="attachment-mark"
      className={cn(
        "inline-flex items-center gap-1 rounded-[min(var(--radius-chip),4px)] border border-dashed px-1.5 text-ui text-muted-foreground",
        className,
      )}
      {...data}
    >
      <Icon
        aria-hidden
        data-slot="attachment-mark-icon"
        className="size-3.5 shrink-0"
      />
      <span
        data-slot="attachment-mark-name"
        className={struck ? "line-through" : undefined}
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
      struck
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
      struck={false}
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
    // An animation delay rather than a timer: a lookup that answers within it
    // replaces the chip before it was ever seen.
    className: cn(
      "animate-in text-muted-foreground fill-mode-backwards delay-500 fade-in",
      className,
    ),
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
