import "#base/mail-message.css";
import "#look/mail-message.css";
import { Button } from "@orz/ui/components/button";
import { slotOf } from "@orz/ui/names";
import {
  ContentFallback,
  ContentLoading,
  type ContentProps,
  type ContentRendererProps,
  type ContentSource,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  downloadUrlOf,
  rawUrlOf,
  useContentTitleBar,
  useContentTitleBarSlot,
  useContentView,
} from "@orz/ui-content";
import {
  ContentSourceToggle,
  ContentTextGate,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import {
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { EmlContentOptions } from "./content.tsx";
import { loadPostalMime } from "./load-postal-mime.ts";
import {
  MailError,
  type MailRaw,
  MailReading,
  MailUnavailable,
  useParsedMail,
} from "./mail-message.tsx";
import { MailPartHref, MailView } from "./mail-view.tsx";
import { partClass } from "./names.ts";
import { MAIL_PREVIEW_MAX_BYTES } from "./preview-limit.ts";

type FileSource = Extract<ContentSource, { kind: "file" }>;

type Raw =
  | { status: "loading" }
  | { status: "ready"; raw: MailRaw }
  | { status: "too-large" }
  | { status: "error"; error: Error };

/** How long the message is: its bytes, or a string's UTF-16 units, as the limit counts them. */
function sizeOf(raw: MailRaw): number {
  return typeof raw === "string" ? raw.length : raw.byteLength;
}

/** The message as sent, read as UTF-8, a byte that is none read as U+FFFD. */
function textOf(raw: MailRaw): string {
  return typeof raw === "string" ? raw : new TextDecoder().decode(raw);
}

/**
 * The file's bytes from its `rawUrl`, else its `url` (`rawUrlOf`), which keep an 8bit body in its
 * own charset; else the text `load` gives.
 */
function useMailRaw(source: FileSource, attempt: number): Raw {
  const [raw, setRaw] = useState<{ key: string; raw: Raw }>();
  const url = rawUrlOf(source);
  // Read once per address and attempt: an app that builds a fresh `load`
  // each render must not restart the read.
  const latestLoad = useRef(source.load);
  latestLoad.current = source.load;
  const key = `${attempt}:${url ?? ""}`;
  useEffect(() => {
    const controller = new AbortController();
    const settle = (next: Raw) => {
      if (!controller.signal.aborted) setRaw({ key, raw: next });
    };
    const fetched: Promise<MailRaw> =
      url !== undefined
        ? fetch(url, { signal: controller.signal }).then((response) => {
            if (!response.ok) {
              throw new Error(
                `${response.status} ${response.statusText}`.trim(),
              );
            }
            return response.arrayBuffer();
          })
        : (latestLoad.current as (signal: AbortSignal) => Promise<string>)(
            controller.signal,
          );
    fetched
      .then((value) => {
        settle(
          sizeOf(value) > MAIL_PREVIEW_MAX_BYTES
            ? { status: "too-large" }
            : { status: "ready", raw: value },
        );
      })
      .catch((error: unknown) =>
        settle({
          status: "error",
          error: error instanceof Error ? error : new Error(String(error)),
        }),
      );
    return () => controller.abort();
  }, [url, key]);
  // A result for an earlier address or attempt is stale: show loading until this one settles.
  return raw?.key === key ? raw.raw : { status: "loading" };
}

function TooLarge({ source, placement, className }: ContentProps) {
  return (
    <div className={className}>
      <ContentFallback source={source} placement={placement} />{" "}
      <span>Too large to preview — download to view.</span>
    </div>
  );
}

/**
 * Past the limit: in a card, the note a card draws for text too large; in the viewer, the
 * download beside why.
 */
function TooLargeMail({
  source,
  placement,
  className,
}: ContentProps & { source: FileSource }) {
  if (placement === "document") {
    return <ContentTextGate file={source} placement={placement} refuse />;
  }
  return (
    <TooLarge source={source} placement={placement} className={className} />
  );
}

function ParsedMail({
  source,
  raw,
  placement,
  controlsTarget,
}: {
  source: FileSource;
  raw: MailRaw;
  placement: ContentProps["placement"];
  controlsTarget: ContentTitleBarSlot | undefined;
}) {
  const parsed = useParsedMail(raw);
  if (parsed.status === "reading") {
    // In a card, one wait with the one for the message itself.
    return placement === "document" ? <ContentLoading /> : <MailReading />;
  }
  if (parsed.status === "unavailable") {
    // Alone in the pane, so centred in it. With nothing to download the
    // fallback is only the name, which the viewer's title already shows.
    return (
      <div
        data-slot={slotOf("mail-message-unavailable")}
        className={partClass("mail-message-unavailable")}
      >
        <MailUnavailable parsed={parsed} />
        {downloadUrlOf(source) !== undefined && (
          <ContentFallback source={source} placement={placement} />
        )}
      </div>
    );
  }
  if (parsed.status === "error") {
    return (
      <MailError error={parsed.error}>
        <ContentFallback source={source} placement={placement} />
      </MailError>
    );
  }
  return <MailView mail={parsed.mail} controlsTarget={controlsTarget} />;
}

/**
 * The message as read: the wait, why the read failed with Retry, or the message. In the viewer it
 * is as tall as the pane and scrolls inside it, like the other viewer renderers; in a card it is
 * as tall as it is, and the card cuts it as it cuts a document.
 */
function MailBody({
  source,
  placement,
  className,
  raw,
  onRetry,
  controlsTarget,
}: ContentProps & {
  source: FileSource;
  raw: Raw;
  onRetry(): void;
  controlsTarget: ContentTitleBarSlot | undefined;
}) {
  if (raw.status === "loading") {
    return <ContentLoading className={className} />;
  }
  if (raw.status === "too-large") {
    return (
      <TooLargeMail
        source={source}
        placement={placement}
        className={className}
      />
    );
  }
  if (raw.status === "error") {
    return (
      <div className={className}>
        <ContentFallback source={source} placement={placement} />{" "}
        <span>{raw.error.message}</span>{" "}
        <Button size="xs" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  const parsed = (
    <ParsedMail
      source={source}
      raw={raw.raw}
      placement={placement}
      controlsTarget={controlsTarget}
    />
  );
  if (placement === "document") {
    return <div className={className}>{parsed}</div>;
  }
  // Inline, as the pane's height is the viewer's variable.
  return (
    <div
      data-slot={slotOf("mail-message-pane")}
      className={clsx(partClass("mail-message-pane"), className)}
      style={{ height: "var(--orz-attachment-pane-height)" }}
    >
      {parsed}
    </div>
  );
}

/** Reads the message, and postal-mime beside it rather than after it. */
function useMail(source: FileSource) {
  const [attempt, setAttempt] = useState(0);
  const raw = useMailRaw(source, attempt);
  // A failure here is reported by the parse, which asks again.
  useEffect(() => {
    loadPostalMime().catch(() => {});
  }, []);
  return { raw, retry: () => setAttempt((n) => n + 1) };
}

/** The message drawn by a surface that lends it no bar: the format switch sits above it. */
function LoadedMail(props: ContentProps & { source: FileSource }) {
  const { raw, retry } = useMail(props.source);
  return (
    <MailBody {...props} raw={raw} onRetry={retry} controlsTarget={undefined} />
  );
}

/**
 * The message or the text it was sent as, in the bar the surface lends (a card's header, the
 * viewer's title bar): the message's format switch, then Source, which shows the text as the
 * renderers after this one draw it (`codeContent`), weighed first as text is
 * (`ContentTextGate`). Either view copies the text as sent.
 */
function MailViews({
  source,
  placement,
  className,
  Next,
  slot,
}: ContentRendererProps & { source: FileSource; slot: ContentTitleBarSlot }) {
  const { raw, retry } = useMail(source);
  const tooLarge = raw.status === "too-large";
  const { view, setView, switchable } = useContentView(source, {
    initial: "rendered",
    rendered: !tooLarge,
  });
  // The view's own tools, lent here so that they stand ahead of Source in
  // one place: lent to the bar itself, the format switch would come back
  // after Source each time the message does.
  const tools = useContentTitleBarSlot();
  const ready = raw.status === "ready" ? raw.raw : undefined;
  // Read at the press: decoding a large message on every read would cost
  // what the copy may never need.
  const copy = useMemo(
    () => (ready === undefined ? undefined : () => textOf(ready)),
    [ready],
  );
  if (tooLarge) {
    return (
      <TooLargeMail
        source={source}
        placement={placement}
        className={className}
      />
    );
  }
  let shown: ReactNode;
  if (view === "rendered") {
    shown = (
      <MailBody
        source={source}
        placement={placement}
        className={className}
        raw={raw}
        onRetry={retry}
        controlsTarget={tools}
      />
    );
  } else if (raw.status === "loading") {
    shown = <ContentLoading className={className} />;
  } else {
    shown = (
      <ContentTextGate
        file={source}
        size={ready === undefined ? undefined : sizeOf(ready)}
        placement={placement}
      >
        <Next source={source} placement={placement} className={className} />
      </ContentTextGate>
    );
  }
  return (
    <>
      <ContentTitleBarControls slot={slot}>
        <ContentTitleBarOutlet slot={tools} />
        {switchable && (
          <ContentSourceToggle
            on={view === "source"}
            onToggle={() => setView(view === "source" ? "rendered" : "source")}
          />
        )}
      </ContentTitleBarControls>
      <ContentTitleBarCopy slot={slot} text={copy} />
      {shown}
    </>
  );
}

function Eml(props: ContentRendererProps) {
  const { source, placement, className, Next } = props;
  const slot = useContentTitleBar(source);
  if (source.kind !== "file") return null;
  // With no card to frame it, a message in a document is the text it was
  // sent as.
  if (placement === "document" && slot === undefined) {
    return <Next source={source} placement={placement} className={className} />;
  }
  // The message is read apart from useSourceText, which knows to wait.
  if (source.pending) return <ContentLoading className={className} />;
  if (source.size !== undefined && source.size > MAIL_PREVIEW_MAX_BYTES) {
    return (
      <TooLargeMail
        source={source}
        placement={placement}
        className={className}
      />
    );
  }
  if (slot === undefined) return <LoadedMail {...props} source={source} />;
  return <MailViews {...props} source={source} slot={slot} />;
}

/** `emlContent`'s component, for the options it was made with. */
export function emlFile({ viewHref }: EmlContentOptions) {
  return function EmlFile(props: ContentRendererProps) {
    // Within a message, the one that message was given, which may have been `MailMessage`'s.
    const outer = useContext(MailPartHref);
    return (
      <MailPartHref value={outer ?? viewHref}>
        <Eml {...props} />
      </MailPartHref>
    );
  };
}
