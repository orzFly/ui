import "#base/mail-message.css";
import "#look/mail-message.css";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { slotOf } from "@orz/ui/names";
import {
  ContentTitleBarControls,
  type ContentTitleBarSlot,
} from "@orz/ui-content";
import {
  AttachmentList,
  AttachmentViewerProvider,
  type FileSource,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { prepareHtml } from "./html.ts";
import { HtmlBody, PlainBody } from "./mail-body.tsx";
import { MailHeader } from "./mail-header.tsx";
import { partClass } from "./names.ts";
import type { MailData } from "./parse.ts";
import { useMailFiles } from "./parts.ts";

type Format = "text" | "html";

/** The app's `viewHref` for the parts of a message, and of every message within it. */
export const MailPartHref = createContext<
  ((part: FileSource) => string | undefined) | undefined
>(undefined);

/**
 * A parsed message: header, body and attachments. The plain/HTML switch goes into the title-bar
 * slot `controlsTarget` when there is one, and sits above the body when there is none.
 */
export function MailView({
  mail,
  controlsTarget,
  className,
}: {
  mail: MailData;
  controlsTarget?: ContentTitleBarSlot;
  className?: string;
}) {
  const hasText = mail.text !== undefined && mail.text.trim() !== "";
  const hasHtml = mail.html !== undefined && mail.html.trim() !== "";
  const [chosen, setChosen] = useState<Format>("text");
  const format: Format =
    hasText && hasHtml ? chosen : hasHtml ? "html" : "text";
  const made = useMailFiles(mail.parts);
  const files = made?.items ?? null;
  const partHref = useContext(MailPartHref);
  const viewHref = useCallback(
    (file: FileSource) =>
      partHref?.(file) ??
      (file.key === undefined ? undefined : made?.tabs.get(file.key)),
    [partHref, made],
  );

  const html = useMemo(() => {
    if (!hasHtml || files === null) return null;
    const cidUrls = new Map<string, string>();
    mail.parts.forEach((part, i) => {
      const url = files[i]?.url;
      if (part.contentId !== undefined && url !== undefined) {
        cidUrls.set(part.contentId, url);
      }
    });
    return prepareHtml(mail.html ?? "", cidUrls);
  }, [hasHtml, mail, files]);

  // An image the HTML body already shows is not an attachment to the reader
  // of that body; under the plain one it is the only place it appears.
  const listed =
    files === null
      ? []
      : format === "html"
        ? files.filter((_, i) => !mail.parts[i]?.related)
        : files;

  const formatSwitch = hasText && hasHtml && (
    <SegmentedControl
      aria-label="Message format"
      value={format}
      onValueChange={(value) => setChosen(value as Format)}
    >
      <SegmentedControlItem value="text">Plain text</SegmentedControlItem>
      <SegmentedControlItem value="html">HTML</SegmentedControlItem>
    </SegmentedControl>
  );

  let body: ReactNode;
  if (format === "html" && hasHtml) {
    body = html === null ? null : <HtmlBody {...html} />;
  } else if (hasText) {
    body = <PlainBody text={mail.text ?? ""} flowed={mail.flowed} />;
  } else {
    body = (
      <p
        data-slot={slotOf("mail-message-no-text")}
        className={partClass("mail-message-no-text")}
      >
        This message has no text.
      </p>
    );
  }

  return (
    // Its own viewer: an attachment opens over the message, and closing it
    // comes back here, even when the message is itself open in a viewer.
    <AttachmentViewerProvider viewHref={viewHref}>
      <article
        data-slot={slotOf("mail-message")}
        className={clsx(partClass("mail-message"), className)}
      >
        <MailHeader mail={mail} />
        {formatSwitch &&
          (controlsTarget === undefined ? (
            <div
              data-slot={slotOf("mail-message-format")}
              className={partClass("mail-message-format")}
            >
              {formatSwitch}
            </div>
          ) : (
            <ContentTitleBarControls slot={controlsTarget}>
              {formatSwitch}
            </ContentTitleBarControls>
          ))}
        {body}
        {listed.length > 0 && (
          <AttachmentList items={listed} fold={false} thumbnails />
        )}
      </article>
    </AttachmentViewerProvider>
  );
}
