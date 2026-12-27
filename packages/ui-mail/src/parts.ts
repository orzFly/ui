import type { AttachmentItem } from "@orz/ui-content/attachment";
import { useEffect, useState } from "react";
import type { MailPart } from "./parse.ts";
import { mailPartFile } from "./part-file.ts";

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
    const made = parts.map((part) => mailPartFile(part));
    const tabs: MailFiles["tabs"] = new Map();
    const items = made.map(
      ({ revoke: _, tabUrl, ...file }, key): AttachmentItem => {
        if (tabUrl !== undefined) tabs.set(key, tabUrl);
        // The list links every file somewhere: one that nothing draws, to its download.
        return { ...file, key, url: file.url ?? file.downloadUrl };
      },
    );
    setFiles({ parts, items, tabs });
    return () => {
      for (const { revoke } of made) revoke();
    };
  }, [parts]);
  // URLs made for an earlier message are already revoked.
  return files?.parts === parts ? files : null;
}
