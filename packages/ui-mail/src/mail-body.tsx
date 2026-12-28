import "#base/mail-message.css";
import "#look/mail-message.css";
import { slotOf } from "@orz/ui/names";
import { ImageOffIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { followInMessage } from "./in-message.ts";
import { partClass } from "./names.ts";

// What a line holds, thousands of them in a long thread: none is worked out as one is drawn.
const QUOTED = partClass("mail-message-quoted");
const LINK = partClass("mail-message-link");

const URL_PATTERN = /https?:\/\/[^\s<>"')\]]*[^\s<>"')\].,;:!?]/g;

function linkify(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of line.matchAll(URL_PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) out.push(line.slice(last, index));
    out.push(
      <a
        key={index}
        href={match[0]}
        target="_blank"
        rel="noopener noreferrer"
        className={LINK}
      >
        {match[0]}
      </a>,
    );
    last = index + match[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

function Lines({ text }: { text: string }) {
  const lines = text.replace(/\r?\n$/, "").split(/\r?\n/);
  return lines.map((line, i) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: lines have no identity of their own, and never reorder
      key={i}
      className={line.startsWith(">") ? QUOTED : undefined}
    >
      {linkify(line)}
      {i < lines.length - 1 && "\n"}
    </span>
  ));
}

/**
 * The plain body, monospaced. A flowed body wraps; any other keeps its lines as sent, so a
 * diffstat stays aligned, and scrolls sideways where they run past the width.
 */
export function PlainBody({ text, flowed }: { text: string; flowed: boolean }) {
  if (flowed) {
    return (
      <div
        dir="auto"
        data-slot={slotOf("mail-message-flowed")}
        className={partClass("mail-message-flowed")}
      >
        <Lines text={text} />
      </div>
    );
  }
  return (
    <div
      data-slot={slotOf("mail-message-plain")}
      className={partClass("mail-message-plain")}
    >
      <section
        aria-label="Message text"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls sideways takes focus so the keyboard can scroll it
        tabIndex={0}
        dir="auto"
        data-slot={slotOf("mail-message-plain-text")}
        className={partClass("mail-message-plain-text")}
      >
        <Lines text={text} />
      </section>
    </div>
  );
}

/**
 * The HTML body, in a frame that runs no script and loads nothing remote (`prepareHtml` writes the
 * policy into it), as tall as its document so the message scrolls as one.
 */
export function HtmlBody({
  srcdoc,
  remote,
}: {
  srcdoc: string;
  remote: boolean;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const wellRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `loaded` marks a new document in the frame
  useEffect(() => {
    const root = frameRef.current?.contentDocument?.documentElement;
    if (!root || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const frame = frameRef.current;
      const well = wellRef.current;
      if (!frame || !well) return;
      // Read at no height: a message sized to its window (100vh, html,body{height:100%})
      // would otherwise outgrow every height it is given. The well keeps its height while
      // the frame has none, so the page around it neither shrinks nor loses its scroll.
      // The frame's height goes back before the state changes, so React stays its only
      // writer and a render of the same value cannot leave the frame at none.
      well.style.height = `${well.offsetHeight}px`;
      const shown = frame.style.height;
      frame.style.height = "0px";
      const next = root.scrollHeight;
      frame.style.height = shown;
      well.style.height = "";
      setHeight(next);
    };
    measure();
    // Images load after the document does, and grow it.
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [loaded]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `loaded` marks a new document in the frame
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    return doc ? followInMessage(doc) : undefined;
  }, [loaded]);

  return (
    <div
      data-slot={slotOf("mail-message-html")}
      className={partClass("mail-message-html")}
    >
      {remote && (
        <p
          data-slot={slotOf("mail-message-remote-note")}
          className={partClass("mail-message-remote-note")}
        >
          <ImageOffIcon
            data-slot={slotOf("mail-message-remote-icon")}
            className={partClass("mail-message-remote-icon")}
          />
          Remote images and styles in this message aren't loaded.
        </p>
      )}
      <div
        ref={wellRef}
        data-slot={slotOf("mail-message-html-well")}
        className={partClass("mail-message-html-well")}
      >
        {/* No allow-scripts, so the message runs nothing, and with that
            allow-same-origin only lets this page read the frame's height.
            @orz/ui-content's htmlContent is the reverse: its files run
            scripts, so they are same-origin only where the app serves
            them from a site of its own. */}
        <iframe
          ref={frameRef}
          title="Message"
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          srcDoc={srcdoc}
          onLoad={() => setLoaded((n) => n + 1)}
          data-slot={slotOf("mail-message-html-frame")}
          className={partClass("mail-message-html-frame")}
          style={height === null ? undefined : { height }}
        />
      </div>
    </div>
  );
}
