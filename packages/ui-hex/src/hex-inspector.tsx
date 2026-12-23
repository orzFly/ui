import "#base/hex-inspector.css";
import "#look/hex-inspector.css";
import { Label } from "@orz/ui/components/label";
import { Switch } from "@orz/ui/components/switch";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import { Fragment, useEffect, useId, useState } from "react";
import { decodeAll } from "./decode.ts";
import { formatOffset } from "./format.ts";
import { partClass } from "./names.ts";
import type { ByteSource } from "./source.ts";
import type { HexSelection } from "./types.ts";

export interface HexInspectorProps {
  source: ByteSource;
  selection: HexSelection | null;
  littleEndian?: boolean;
  defaultLittleEndian?: boolean;
  onLittleEndianChange?: (littleEndian: boolean) => void;
  className?: string;
}

const EMPTY = new Uint8Array(0);
// Stored in place of the bytes when the read fails; compared by identity.
const FAILED = new Uint8Array(0);

function useSourceVersion(source: ByteSource) {
  const [version, setVersion] = useState(0);
  useEffect(() => source.subscribe?.(() => setVersion((v) => v + 1)), [source]);
  return version;
}

export function HexInspector({
  source,
  selection,
  littleEndian: littleEndianProp,
  defaultLittleEndian = true,
  onLittleEndianChange,
  className,
}: HexInspectorProps) {
  const [innerLittleEndian, setInnerLittleEndian] =
    useState(defaultLittleEndian);
  const littleEndian = littleEndianProp ?? innerLittleEndian;
  const setLittleEndian = (next: boolean) => {
    if (littleEndianProp === undefined) setInnerLittleEndian(next);
    onLittleEndianChange?.(next);
  };

  const version = useSourceVersion(source);
  const start = selection ? Math.min(selection.anchor, selection.focus) : -1;
  const length = selection
    ? Math.max(selection.anchor, selection.focus) - start + 1
    : 0;

  const [read, setRead] = useState<{
    source: ByteSource;
    key: string;
    bytes: Uint8Array;
  } | null>(null);
  const key = `${start}:${version}`;
  // At the end (an editor's append cell) there is nothing to read, and a
  // zero-length read is one a range-request source can get wrong.
  const atEnd = start >= 0 && start >= source.size;

  useEffect(() => {
    if (start < 0 || atEnd) return;
    const count = Math.min(8, source.size - start);
    const controller = new AbortController();
    const result = source.read(start, count, controller.signal);
    if (result instanceof Uint8Array) {
      setRead({ source, key, bytes: result.slice() });
      return;
    }
    result.then(
      (bytes) => {
        if (!controller.signal.aborted) setRead({ source, key, bytes });
      },
      () => {
        if (!controller.signal.aborted) setRead({ source, key, bytes: FAILED });
      },
    );
    return () => controller.abort();
  }, [source, start, key, atEnd]);

  const bytes = atEnd
    ? EMPTY
    : read?.source === source && read.key === key
      ? read.bytes
      : undefined;
  const rows = decodeAll(bytes ?? EMPTY, bytes?.length ?? 0, littleEndian);
  const loading = start >= 0 && !bytes;
  const failed = bytes === FAILED;
  const switchId = useId();

  return (
    <div
      data-slot={slotOf("hex-inspector")}
      className={clsx(partClass("hex-inspector"), className)}
    >
      <p
        data-slot={slotOf("hex-inspector-heading")}
        className={partClass("hex-inspector-heading")}
      >
        {selection
          ? `Offset ${formatOffset(start)} · ${length} ${length === 1 ? "byte" : "bytes"}${failed ? " · read failed" : ""}`
          : "No selection"}
      </p>
      <dl
        data-slot={slotOf("hex-inspector-list")}
        className={partClass("hex-inspector-list")}
      >
        {rows.map((row) => {
          const dimmed = !selection || length < row.width ? "" : undefined;
          return (
            <Fragment key={row.label}>
              <dt
                data-slot={slotOf("hex-inspector-label")}
                className={partClass("hex-inspector-label")}
                data-dimmed={dimmed}
              >
                {row.label}
              </dt>
              <dd
                data-slot={slotOf("hex-inspector-value")}
                className={partClass("hex-inspector-value")}
                data-dimmed={dimmed}
              >
                {!selection || loading || failed ? "" : (row.value ?? "—")}
              </dd>
            </Fragment>
          );
        })}
      </dl>
      <div
        data-slot={slotOf("hex-inspector-endian")}
        className={partClass("hex-inspector-endian")}
      >
        <Switch
          id={switchId}
          checked={littleEndian}
          onCheckedChange={setLittleEndian}
        />
        <Label htmlFor={switchId}>Little endian</Label>
      </div>
    </div>
  );
}
