import "#base/mail-message.css";
import "#look/mail-message.css";
import { LoadFailure } from "@orz/ui/components/load-failure";
import { slotOf } from "@orz/ui/names";
import type { FileSource } from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import {
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { loadPostalMime } from "./load-postal-mime.ts";
import { MailPartHref, MailView } from "./mail-view.tsx";
import { partClass } from "./names.ts";
import { type MailData, parseMail } from "./parse.ts";

export type MailRaw = ArrayBuffer | Uint8Array | string;

type Settled =
  | { status: "ready"; mail: MailData }
  | { status: "error"; error: Error }
  | { status: "unavailable"; error: Error };

/** postal-mime could not be fetched. */
type Unavailable = {
  status: "unavailable";
  error: Error;
  /** Fetches it again. */
  retry: () => void;
  /** Whether a retry is under way. */
  retrying: boolean;
};

type Parsed =
  | { status: "reading" }
  | Exclude<Settled, { status: "unavailable" }>
  | Unavailable;

const asError = (error: unknown) =>
  error instanceof Error ? error : new Error(String(error));

/** The parse of `raw`, dropped when `raw` changes or the caller unmounts before it settles. */
export function useParsedMail(raw: MailRaw): Parsed {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{
    raw: MailRaw;
    attempt: number;
    result: Settled;
  }>();
  useEffect(() => {
    let current = true;
    const settle = (result: Settled) => {
      if (current) setSettled({ raw, attempt, result });
    };
    // Loaded on its own first, so a chunk that did not arrive is told apart
    // from a message that does not parse, which reading again cannot mend.
    loadPostalMime().then(
      () =>
        parseMail(raw).then(
          (mail) => settle({ status: "ready", mail }),
          (error: unknown) =>
            settle({ status: "error", error: asError(error) }),
        ),
      (error: unknown) =>
        settle({ status: "unavailable", error: asError(error) }),
    );
    return () => {
      current = false;
    };
  }, [raw, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return useMemo((): Parsed => {
    if (settled?.raw !== raw) return { status: "reading" };
    const { result } = settled;
    if (settled.attempt !== attempt) {
      // The failure stays, its Retry disabled, until the next attempt settles.
      return result.status === "unavailable"
        ? { ...result, retry, retrying: true }
        : { status: "reading" };
    }
    return result.status === "unavailable"
      ? { ...result, retry, retrying: false }
      : result;
  }, [settled, raw, attempt, retry]);
}

export function MailReading({ className }: { className?: string }) {
  return (
    <p
      data-slot={slotOf("mail-message-reading")}
      className={clsx(partClass("mail-message-reading"), className)}
    >
      Reading message…
    </p>
  );
}

export function MailError({
  error,
  className,
  children,
}: {
  error: Error;
  className?: string;
  /** What the reader can do instead, such as a download link. */
  children?: ReactNode;
}) {
  return (
    <div
      data-slot={slotOf("mail-message-error")}
      className={clsx(partClass("mail-message-error"), className)}
    >
      <p
        data-slot={slotOf("mail-message-error-title")}
        className={partClass("mail-message-error-title")}
      >
        Couldn't read this message.
      </p>
      <p
        data-slot={slotOf("mail-message-error-detail")}
        className={partClass("mail-message-error-detail")}
      >
        {error.message}
      </p>
      {children}
    </div>
  );
}

/** postal-mime did not arrive: what failed, the browser's words for it, and Retry. */
export function MailUnavailable({
  parsed,
  className,
}: {
  parsed: Unavailable;
  className?: string;
}) {
  return (
    <LoadFailure
      orientation="vertical"
      message="Couldn't load the mail reader."
      detail={parsed.error.message}
      onRetry={parsed.retry}
      retrying={parsed.retrying}
      className={className}
    />
  );
}

export type MailMessageProps = {
  /** The message as sent. Bytes decode each part in its own charset; a string may garble an 8bit body. */
  raw: MailRaw;
  /**
   * Where a browser tab shows a part, as `AttachmentViewerProvider`'s `viewHref`: the list's links
   * and the viewer's "Open in new tab", in this message and in every message within it. Default,
   * and where it returns undefined: the part itself, or the download of one no browser shows.
   */
  viewHref?: (part: FileSource) => string | undefined;
  className?: string;
};

/**
 * A mail message (an `.eml`): its subject, sender, date and recipients, the body as plain text or
 * HTML, and its attachments, which open in a viewer of their own over the message. The HTML runs no
 * script and loads nothing remote.
 */
export function MailMessage({ raw, viewHref, className }: MailMessageProps) {
  const parsed = useParsedMail(raw);
  const outer = useContext(MailPartHref);
  if (parsed.status === "reading") return <MailReading className={className} />;
  if (parsed.status === "unavailable") {
    return <MailUnavailable parsed={parsed} className={className} />;
  }
  if (parsed.status === "error") {
    return <MailError error={parsed.error} className={className} />;
  }
  return (
    <MailPartHref value={viewHref ?? outer}>
      <MailView mail={parsed.mail} className={className} />
    </MailPartHref>
  );
}
