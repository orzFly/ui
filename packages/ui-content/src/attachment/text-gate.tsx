import "#base/content-text-gate.css";
import "#look/content-text-gate.css";
import { Button } from "@orz/ui/components/button";
import { slotOf } from "@orz/ui/names";
import { FileIcon } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  formatSize,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  textPreviewGate,
} from "../file-kind.ts";
import { partClass } from "../names.ts";
import type { Placement } from "../types.ts";
import type { FileSource } from "./viewer.tsx";

/**
 * What the surface around a gate says of it: its limits (`attachmentCard`'s, the viewer
 * provider's) and, in the viewer, whether the opening came with the reader's word already; a
 * card is told back whether the reader gave it in a gate below, for its ⤢ to carry.
 */
export type TextGateScope = {
  max?: number;
  hardMax?: number;
  agreed?: boolean;
  onAgreed?: (agreed: boolean) => void;
};

const TextGateContext = createContext<TextGateScope>({});

export const TextGateScopeProvider = TextGateContext.Provider;

const ICON = partClass("content-text-gate-icon");
const MESSAGE = partClass("content-text-gate-message");

export type Gate = "ask" | "unknown" | "refuse";

/**
 * Why text is not drawn yet, or will not be, and Preview anyway where the reader may ask for it:
 * in a card a line of its body, in the viewer a pane of its own. Refused past the text's own hard
 * limit, the viewer names it; `hardMax` undefined says the limit was someone else's.
 */
export function TextGatePanel({
  gate,
  placement,
  hardMax,
  onPreview,
}: {
  gate: Gate;
  placement: Placement;
  hardMax?: number;
  onPreview(): void;
}) {
  const root = {
    "data-slot": slotOf("content-text-gate"),
    "data-gate": gate,
    className: partClass("content-text-gate", { placement }),
  };
  if (placement === "document") {
    return gate === "refuse" ? (
      <p {...root}>This file is too large to preview.</p>
    ) : (
      <div {...root}>
        <span>
          {gate === "unknown"
            ? "Files of unknown size aren't previewed automatically."
            : "Large files aren't previewed automatically."}
        </span>
        <Button variant="outline" size="sm" onClick={onPreview}>
          Preview anyway
        </Button>
      </div>
    );
  }
  return (
    <div {...root}>
      <FileIcon data-slot={slotOf("content-text-gate-icon")} className={ICON} />
      {gate === "refuse" ? (
        <>
          <span
            data-slot={slotOf("content-text-gate-message")}
            className={MESSAGE}
          >
            This file is too large to preview.
          </span>
          {hardMax !== undefined && (
            <span>Previews stop at {formatSize(hardMax)}.</span>
          )}
        </>
      ) : (
        <>
          <span
            data-slot={slotOf("content-text-gate-message")}
            className={MESSAGE}
          >
            {gate === "unknown"
              ? "Files of unknown size aren't previewed automatically."
              : "Large files aren't previewed automatically."}
          </span>
          <Button variant="outline" size="sm" onClick={onPreview}>
            Preview anyway
          </Button>
        </>
      )}
    </div>
  );
}

/** How `file` of `size` bytes weighs against the limits around it. */
export function useTextGate(
  file: FileSource,
  size: number | undefined,
): { gate: Gate | "auto"; hardMax: number } {
  const scope = useContext(TextGateContext);
  const hardMax = scope.hardMax ?? TEXT_PREVIEW_HARD_MAX_BYTES;
  if (size === undefined) return { gate: "unknown", hardMax };
  const gate = textPreviewGate(
    { ...file, size },
    { max: scope.max, hardMax: scope.hardMax },
  );
  return { gate, hardMax };
}

export type ContentTextGateProps = {
  file: FileSource;
  /** Bytes, when known better than `file.size` (a message read already). */
  size?: number;
  placement: Placement;
  /** Past the limits regardless: draw the "too large" note. */
  refuse?: boolean;
  children?: ReactNode;
};

/**
 * Holds back text past the auto-preview size until the reader asks for it, and text past the
 * hard limit for good, as a card and the viewer hold back a text file: for a renderer whose
 * source view shows text the surface did not weigh, such as a page's or a message's. Text of
 * unknown size waits too. The limits are the surface's: an `attachmentCard`'s `maxBytes` and
 * `hardMaxBytes`, the viewer provider's `textPreviewMaxBytes` and `textPreviewHardMaxBytes`, else
 * `TEXT_PREVIEW_MAX_BYTES` and `TEXT_PREVIEW_HARD_MAX_BYTES`.
 *
 * In the viewer it passes what the opening says the reader agreed to (`previewAnyway`); in a card
 * it tells the card when the reader asks, so the card's ⤢ carries that on. Asking holds while it
 * is mounted.
 */
export function ContentTextGate({
  file,
  size,
  placement,
  refuse = false,
  children,
}: ContentTextGateProps) {
  const scope = useContext(TextGateContext);
  const weighed = useTextGate(file, size ?? file.size);
  const [asked, setAsked] = useState(scope.agreed === true);
  const gate: Gate | "auto" = refuse ? "refuse" : weighed.gate;
  const passed = gate === "auto" || (gate !== "refuse" && asked);
  const { onAgreed } = scope;
  const agreed = asked && passed && gate !== "auto";
  useEffect(() => {
    if (!agreed || onAgreed === undefined) return;
    onAgreed(true);
    return () => onAgreed(false);
  }, [agreed, onAgreed]);
  if (passed) return children;
  return (
    <TextGatePanel
      gate={gate}
      placement={placement}
      hardMax={refuse ? undefined : weighed.hardMax}
      onPreview={() => setAsked(true)}
    />
  );
}
