import "#base/attachment-link.css";
import "#look/attachment-link.css";
import { LinkChip, LinkChipAction } from "@orz/ui/components/link-chip";
import { isPlainClick } from "@orz/ui/lib/link";
import { clsx } from "clsx";
import { DownloadIcon } from "lucide-react";
import type { ReactNode } from "react";
import { downloadUrlOf } from "../file-url.ts";
import { partClass } from "../names.ts";
import { fileIcon } from "./icon.ts";
import { DeletedAttachmentMark } from "./marks.tsx";
import {
  type FileSource,
  useAttachmentViewer,
  useCanPreview,
  useViewHref,
} from "./viewer.tsx";

const LINK = partClass("attachment-link");

export type AttachmentLinkProps = {
  file: FileSource;
  /** A bordered chip; default false, a link with a ground under the pointer. */
  boxed?: boolean;
  /**
   * A control at the link's end, as a `LinkChip`'s `action`: an
   * `AttachmentLinkDownload`, or a menu. A deleted file has none.
   */
  action?: ReactNode;
  className?: string;
  /** Default: the file's name. */
  children?: ReactNode;
};

/**
 * An inline link to a file, wearing its type icon. A real anchor, so
 * copy-link and middle-click keep working; a plain click on a file the viewer
 * can draw opens the viewer instead. With no address, a file the viewer can
 * draw is a button that opens it. A deleted file is a
 * `DeletedAttachmentMark`, named by the file rather than by `children`.
 */
export function AttachmentLink({
  file,
  boxed = false,
  action,
  className,
  children,
}: AttachmentLinkProps) {
  const viewer = useAttachmentViewer();
  const canPreview = useCanPreview(file);
  const href = useViewHref(file);

  if (file.deleted) {
    return <DeletedAttachmentMark name={file.name} className={className} />;
  }
  if (href === "" && viewer !== null && canPreview) {
    // An anchor with nowhere to point has no role and no place in the Tab
    // order, so a file opened only in the viewer would be the mouse's alone.
    return (
      <LinkChip
        asChild
        title={file.name}
        icon={fileIcon(file)}
        boxed={boxed}
        action={action}
        className={clsx(LINK, className)}
      >
        <button type="button" onClick={() => viewer.show(file)}>
          {children ?? file.name}
        </button>
      </LinkChip>
    );
  }
  return (
    <LinkChip
      href={href === "" ? undefined : href}
      // The chip truncates its label, so a long filename is cut where it
      // used to wrap and stay whole.
      title={file.name}
      icon={fileIcon(file)}
      boxed={boxed}
      action={action}
      className={clsx(LINK, className)}
      onClick={(e) => {
        if (viewer !== null && canPreview && isPlainClick(e)) {
          e.preventDefault();
          viewer.show(file);
        }
      }}
    >
      {children ?? file.name}
    </LinkChip>
  );
}

/**
 * The download at an `AttachmentLink`'s end, given to it as `action`: a press
 * on the name opens the file, and one here saves it. Nothing for a file with no
 * address to save it from.
 */
export function AttachmentLinkDownload({ file }: { file: FileSource }) {
  const href = downloadUrlOf(file);
  if (href === undefined) return null;
  return (
    <LinkChipAction
      asChild
      aria-label={`Download ${file.name}`}
      tooltip="Download"
    >
      <a href={href} download={file.name}>
        <DownloadIcon />
      </a>
    </LinkChipAction>
  );
}
