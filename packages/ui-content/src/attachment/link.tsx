import { LinkChip } from "@orz/ui/components/link-chip";
import { isPlainClick } from "@orz/ui/lib/link";
import { cn } from "@orz/ui/lib/utils";
import type { ReactNode } from "react";
import { fileIcon } from "./icon.ts";
import { DeletedAttachmentMark } from "./marks.tsx";
import {
  type FileSource,
  useAttachmentViewer,
  useCanPreview,
  useViewHref,
} from "./viewer.tsx";

export type AttachmentLinkProps = {
  file: FileSource;
  /** A bordered chip; default false, underlined on hover. */
  boxed?: boolean;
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
        className={cn("cursor-pointer text-left", className)}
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
      className={className}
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
