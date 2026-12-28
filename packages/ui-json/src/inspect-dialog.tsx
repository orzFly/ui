// Ported from PicoTera (BSD-3-Clause); see NOTICE.
import "#base/json-view.css";
import "#look/json-view.css";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { CopyButton } from "@orz/ui/components/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@orz/ui/components/dialog";
import { isolates } from "@orz/ui/lib/bidi";
import { slotOf } from "@orz/ui/names";
import { ContentFrame } from "@orz/ui-content/attachment";
import { useVirtualizer } from "@tanstack/react-virtual";
import { BracesIcon, DownloadIcon, TextIcon, WrapTextIcon } from "lucide-react";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { JsonViewLabels } from "./labels.ts";
import { cls, partClass } from "./names.ts";
import {
  formatChars,
  isContainer,
  kindOf,
  parseJsonText,
  prettyJsonOf,
  rawTextOf,
} from "./tree.ts";

/**
 * Characters per rendered segment: large enough that the segment count stays sane, small enough
 * that one wrapped segment is a few lines, not a screenful.
 */
const SEGMENT_SIZE = 2000;

const LINE = partClass("json-view-inspect-line");

/** A string split on its newlines, then into fixed-size segments. */
export function segmentsOf(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    if (line.length <= SEGMENT_SIZE) {
      out.push(line);
      continue;
    }
    for (let start = 0; start < line.length; start += SEGMENT_SIZE) {
      out.push(line.slice(start, start + SEGMENT_SIZE));
    }
  }
  return out;
}

/** The file a value downloads as: its key, or `value` for the root. */
export function downloadName(path: string, text: boolean): string {
  const name =
    path === "$"
      ? "value"
      : path.split(/[.[]/).pop()?.replace(/["\]]/g, "") || "value";
  return `${name}.${text ? "txt" : "json"}`;
}

/** The object URL a Download link points at, made while the dialog is open and revoked after. */
function useObjectUrl(body: () => string, type: string): string | undefined {
  const [url, setUrl] = useState<string>();
  const read = useRef(body);
  read.current = body;
  useEffect(() => {
    if (typeof URL.createObjectURL !== "function") return;
    const made = URL.createObjectURL(new Blob([read.current()], { type }));
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [type]);
  return url;
}

/** One line of 100 monospace characters, measured on a canvas, over 100. */
function useCharWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(7.2);
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current;
      if (!el) return;
      const ctx = el.ownerDocument.createElement("canvas").getContext?.("2d");
      if (!ctx) return;
      const style = getComputedStyle(el);
      ctx.font = `${style.fontSize} ${style.fontFamily}`;
      const each = ctx.measureText("0".repeat(100)).width / 100;
      if (each > 0) setWidth(each);
    };
    measure();
    document.fonts?.ready.then(measure);
  }, [ref]);
  return width;
}

function TextSegments({ text, wrap }: { text: string; wrap: boolean }) {
  const segments = useMemo(() => segmentsOf(text), [text]);
  const scroller = useRef<HTMLDivElement>(null);
  const charWidth = useCharWidth(scroller);
  const virtualizer = useVirtualizer({
    count: segments.length,
    getScrollElement: () => scroller.current,
    // Wrapped segments are measured, so the estimate only has to be close; unwrapped, each is
    // one line.
    estimateSize: () => (wrap ? 54 : 18),
    overscan: 6,
    initialRect: { width: 800, height: 600 },
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a wrap flip invalidates every measurement
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [wrap, virtualizer]);
  const width = useMemo(() => {
    if (wrap) return undefined;
    let longest = 0;
    for (const segment of segments) {
      if (segment.length > longest) longest = segment.length;
    }
    return `${Math.ceil(longest * charWidth + 24)}px`;
  }, [wrap, segments, charWidth]);
  // The same plate as the tree a container shows in its place.
  return (
    <ContentFrame className={cls("orz-json-view-inspect-plate")}>
      <div
        ref={scroller}
        // As the tree is: a line's words alone take their own direction.
        dir="ltr"
        data-slot={slotOf("json-inspect-text")}
        data-wrap={wrap || undefined}
        className={partClass("json-inspect-text")}
      >
        <div
          data-slot={slotOf("json-view-inspect-lines")}
          className={partClass("json-view-inspect-lines")}
          style={{ height: virtualizer.getTotalSize(), width }}
        >
          {virtualizer.getVirtualItems().map((item) => (
            <div
              key={item.key}
              ref={wrap ? virtualizer.measureElement : undefined}
              data-slot={slotOf("json-view-inspect-line")}
              data-index={item.index}
              className={LINE}
              style={{ transform: `translateY(${item.start}px)` }}
            >
              <Line text={segments[item.index] as string} />
            </div>
          ))}
        </div>
      </div>
    </ContentFrame>
  );
}

const Line = ({ text }: { text: string }) =>
  isolates(text) ? <bdi dir="auto">{text}</bdi> : text;

export interface InspectTarget {
  value: unknown;
  path: string;
}

/**
 * One value on its own, in a dialog: a string's full text, windowed and selectable, a scalar's
 * text, or a container's tree through `renderTree`.
 */
export function InspectDialog({
  target,
  onClose,
  labels,
  renderTree,
}: {
  target: InspectTarget | null;
  onClose: () => void;
  labels: JsonViewLabels;
  renderTree: (value: unknown) => ReactNode;
}) {
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {target && (
        <InspectContent
          // A new target starts with its own wrap and parse state.
          key={target.path}
          target={target}
          labels={labels}
          renderTree={renderTree}
        />
      )}
    </Dialog>
  );
}

function InspectContent({
  target,
  labels,
  renderTree,
}: {
  target: InspectTarget;
  labels: JsonViewLabels;
  renderTree: (value: unknown) => ReactNode;
}) {
  const { value, path } = target;
  const kind = kindOf(value);
  const container = isContainer(kind);
  const isText = kind === "string";
  const text = typeof value === "string" ? value : "";
  const [wrap, setWrap] = useState(true);
  const [parsed, setParsed] = useState<{ value: unknown } | null>(null);
  const [parseFailed, setParseFailed] = useState(false);
  const pretty = useMemo(
    () => (isText ? null : prettyJsonOf(value, 2)),
    [isText, value],
  );
  const size = isText
    ? text.length
    : Array.isArray(value)
      ? value.length
      : container
        ? Object.keys(value as object).length
        : 0;
  const canParse = isText && /^\s*[[{]/.test(text.slice(0, 1000));
  const url = useObjectUrl(
    () => (isText ? text : (pretty ?? rawTextOf(value))),
    isText ? "text/plain;charset=utf-8" : "application/json;charset=utf-8",
  );
  const showTree = container || parsed !== null;

  return (
    <DialogContent
      data-slot={slotOf("json-inspect")}
      className={cls("orz-json-inspect")}
    >
      <div
        data-slot={slotOf("json-view-inspect-head")}
        className={partClass("json-view-inspect-head")}
      >
        <DialogTitle className={cls("orz-json-view-inspect-title")}>
          {labels.inspectTitle}
          <Badge
            variant="outline"
            className={cls("orz-json-view-inspect-kind")}
          >
            {kind}
          </Badge>
          {(isText || container) && (
            <span
              data-slot={slotOf("json-view-inspect-size")}
              className={partClass("json-view-inspect-size")}
            >
              {isText ? labels.chars(formatChars(size)) : labels.items(size)}
            </span>
          )}
        </DialogTitle>
        <DialogDescription
          className={cls("orz-json-view-inspect-path")}
          title={path}
        >
          {path}
        </DialogDescription>
      </div>
      <div
        data-slot={slotOf("json-view-inspect-tools")}
        className={partClass("json-view-inspect-tools")}
      >
        <CopyButton
          text={() => (isText ? text : rawTextOf(value))}
          size="sm"
          copiedLabel={labels.copied}
        >
          {labels.copy}
        </CopyButton>
        {!isText && (
          <CopyButton
            text={() => pretty}
            size="sm"
            icon={<BracesIcon />}
            copiedLabel={labels.copied}
            disabled={pretty === null}
          >
            {labels.copyAsJson}
          </CopyButton>
        )}
        <Button asChild variant="ghost" size="sm">
          <a href={url} download={downloadName(path, isText)}>
            <DownloadIcon />
            {labels.download}
          </a>
        </Button>
        {isText && !showTree && (
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={wrap}
            onClick={() => setWrap((on) => !on)}
          >
            <WrapTextIcon />
            {labels.wrap}
          </Button>
        )}
        {canParse && !showTree && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const result = parseJsonText(text);
              setParseFailed(!result.ok);
              if (result.ok) setParsed({ value: result.value });
            }}
          >
            <BracesIcon />
            {labels.parseAsJson}
          </Button>
        )}
        {parsed !== null && (
          <Button variant="ghost" size="sm" onClick={() => setParsed(null)}>
            <TextIcon />
            {labels.showText}
          </Button>
        )}
        {parseFailed && (
          <span
            role="status"
            data-slot={slotOf("json-view-inspect-error")}
            className={partClass("json-view-inspect-error")}
          >
            {labels.notJson}
          </span>
        )}
      </div>
      {showTree ? (
        <div
          data-slot={slotOf("json-view-inspect-tree")}
          className={partClass("json-view-inspect-tree")}
        >
          {renderTree(container ? value : parsed?.value)}
        </div>
      ) : isText ? (
        <TextSegments text={text} wrap={wrap} />
      ) : (
        <ContentFrame className={cls("orz-json-view-inspect-scalar")}>
          <span
            data-slot={slotOf("json-view-inspect-value")}
            className={partClass("json-view-inspect-value", { kind })}
          >
            {String(value)}
          </span>
        </ContentFrame>
      )}
    </DialogContent>
  );
}
