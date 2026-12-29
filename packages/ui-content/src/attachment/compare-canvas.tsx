import "#base/media-compare.css";
import "#look/media-compare.css";
import { Slider } from "@orz/ui/components/slider";
import { slotOf } from "@orz/ui/names";
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { COMPARE_MODES, type CompareMode } from "../compare/compare-mode.tsx";
import {
  CompareLabel,
  CompareModes,
  type CompareSide,
  STACKED_BELOW_REM,
  SwipeHandle,
  UNTITLED_COMPARISON,
} from "../compare/media-compare.tsx";
import { partClass } from "../names.ts";
import {
  ContentTitleBarControls,
  type ContentTitleBarSlot,
} from "../title-bar.tsx";
import type { Dimensions } from "../types.ts";
import type { ImageLook } from "./image-look.ts";
import {
  fitScale,
  type Pane,
  sideBySidePanes,
  type View,
} from "./image-zoom.ts";
import { releaseWidth, useZoomPan, type Widening } from "./use-zoom-pan.ts";
import type { FileSource, InlineSource } from "./viewer.tsx";
import { CHECKER, CORNER } from "./zoom-canvas.tsx";
import { ZoomControls } from "./zoom-controls.tsx";

/** One side of a comparison the viewer shows. */
export type CompareItem = {
  /** The side's tag, such as "v2". */
  label: string;
  /**
   * Natural size, as measured where the comparison was drawn or as the app knows it. An image that
   * turns out another size is drawn at its own once it is there.
   */
  size: Dimensions;
  /** The image, drawn as an `<img>` and offered for download. */
  file?: FileSource;
  /** Drawn in place of `file`'s image, at `size`: an SVG, say, zoomed as vectors. */
  content?: ReactNode;
  /** The text a drawn side comes from: the footer names its `lang` and `type`, and offers it to copy. */
  source?: InlineSource;
};

/** Two versions the viewer shows at one zoom and one position. */
export type ComparePair = {
  before: CompareItem;
  after: CompareItem;
  /** The title bar's. Default: the files' names. */
  title?: string;
  /**
   * Under the comparison's bar. Default: the new side's type and both sizes, or its source's
   * `lang` and `type`, and each side to download, or its source to copy.
   */
  footer?: ReactNode;
  /**
   * The modes offered. Default: all four for two images, side by side alone
   * when a side is drawn `content`, which then sits left and right, or one
   * above the other in a viewer as narrow as a page where `MediaCompare`
   * stacks its sides.
   */
  modes?: readonly CompareMode[];
};

/** Whether a side is drawn content rather than an image file. */
const drawn = (pair: ComparePair) =>
  pair.before.content !== undefined || pair.after.content !== undefined;

/** The modes a pair offers. */
export function pairModes(pair: ComparePair): readonly CompareMode[] {
  return pair.modes ?? (drawn(pair) ? ["2up"] : COMPARE_MODES);
}

/** The mode a pair is drawn in: the chosen one, when the pair offers it. */
export function pairMode(pair: ComparePair, chosen: CompareMode): CompareMode {
  return pairModes(pair).includes(chosen) ? chosen : "2up";
}

/** A pair's title-bar name. */
export function pairTitle(pair: ComparePair): string {
  if (pair.title !== undefined) return pair.title;
  const before = pair.before.file?.name;
  const after = pair.after.file?.name;
  if (before === undefined || after === undefined)
    return after ?? before ?? UNTITLED_COMPARISON;
  return before === after ? after : `${before} → ${after}`;
}

const GAP = 8;

// The canvas draws again on every move of the pointer over it, so what each
// piece in it draws is worked out once.
const PANE = {
  before: partClass("compare-pane", { side: "before" }),
  after: partClass("compare-pane", { side: "after" }),
};
const LAYER = {
  before: partClass("compare-layer", { side: "before" }),
  after: partClass("compare-layer", { side: "after" }),
};
const OVERLAY = partClass("compare-overlay");
const CHECKERBOARD = partClass("compare-checker");
const DRAWING = partClass("compare-drawing");
const IMAGE = partClass("compare-image");
const CROSSHAIR = partClass("compare-crosshair");

// Pressed with the keyboard's focus in one, these move it; the viewer pages
// on the arrow keys only from elsewhere.
const SLIDER_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);
function keepSliderKeys(e: { key: string; stopPropagation(): void }) {
  if (SLIDER_KEYS.has(e.key)) e.stopPropagation();
}

/** The px in a rem, as the page's container queries count it; 16 with no styles. */
function rootFontSize(): number {
  const size = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  );
  return size > 0 && Number.isFinite(size) ? size : 16;
}

function useWindowHeight() {
  const [height, setHeight] = useState(() =>
    typeof window === "undefined" ? 0 : window.innerHeight,
  );
  useEffect(() => {
    const onResize = () => setHeight(window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return height;
}

type Hover = { pane: number; x: number; y: number };

/**
 * Two versions of a picture in the attachment viewer, drawn as one view: one
 * zoom and one position for both, from the union of their sizes with their
 * top-left corners together, so wherever either is zoomed or dragged the
 * other follows. Side by side cuts the canvas into two panes showing that
 * same view: two images left and right or one above the other, whichever
 * draws them larger, and a drawing left and right unless the canvas rests
 * as narrow as a page where `MediaCompare` stacks its sides; the overlay
 * modes stack both in one, as does a side shown alone, the other unseen.
 * Mount it keyed by the pair, as ImageCanvas is by its image.
 */
export function CompareCanvas({
  pair,
  mode,
  maximized,
  toolbar,
  look,
  onLookChange,
  lastHeight,
  held,
  dialog,
  widening,
  cut,
  onCut,
  fade,
  solo,
  onMeasure,
}: {
  pair: ComparePair;
  /** The pair's mode, from `pairMode`. */
  mode: CompareMode;
  /**
   * The side shown alone: one pane, both sides in it under the one view and
   * the other unseen, so trading them keeps the zoom and the position. Null
   * draws the mode.
   */
  solo: "before" | "after" | null;
  maximized: boolean;
  toolbar: ContentTitleBarSlot;
  look: ImageLook;
  onLookChange(look: ImageLook): void;
  lastHeight: { current: number | null };
  held: number | null;
  dialog: HTMLElement | null;
  widening: { current: Widening };
  /** Swipe's split, in percent of the canvas width. */
  cut: number;
  onCut(cut: number): void;
  /** Onion skin's opacity of the after side, in percent. */
  fade: number;
  /** Called with an image's natural size once it is there, where the pair said another. */
  onMeasure(url: string, size: Dimensions): void;
}) {
  const isDrawn = drawn(pair);
  const twoUp = mode === "2up" && solo === null;
  // What the mode draws over the two: nothing while one is shown alone.
  const shown = solo === null ? mode : null;
  const hidden = (which: "before" | "after") => solo !== null && solo !== which;
  const [failed, setFailed] = useState(false);
  const { before, after } = pair;
  const natural = useMemo(
    () =>
      failed
        ? null
        : {
            w: Math.max(before.size.width, after.size.width),
            h: Math.max(before.size.height, after.size.height),
          },
    [failed, before.size, after.size],
  );
  const windowHeight = useWindowHeight();
  // Memoised: a new callback measures the canvas again.
  const panes = useCallback(
    (width: number, height: number, rest: number, tallest: number): Pane[] => {
      if (!twoUp || natural === null) return [{ x: 0, y: 0, width, height }];
      // The arrangement is chosen against the tallest the canvas may get and
      // the width it rests at, so it does not flip while a restored canvas
      // grows with the zoom; the panes then split the canvas at the size it
      // has now. A drawing sits left and right whatever its shape, the two
      // read against each other, except where the page's comparison would
      // stack too: halves that narrow draw it smaller than the page did.
      const cap = maximized
        ? height
        : Number.isFinite(tallest)
          ? tallest
          : windowHeight * 0.75;
      const direction = isDrawn
        ? rest < STACKED_BELOW_REM * rootFontSize()
          ? "column"
          : "row"
        : sideBySidePanes(
            rest,
            cap,
            { width: natural.w, height: natural.h },
            maximized,
            GAP,
          ).direction;
      if (direction === "row") {
        const w = (width - GAP) / 2;
        return [
          { x: 0, y: 0, width: w, height },
          { x: w + GAP, y: 0, width: w, height },
        ];
      }
      const h = (height - GAP) / 2;
      return [
        { x: 0, y: 0, width, height: h },
        { x: 0, y: h + GAP, width, height: h },
      ];
    },
    [twoUp, isDrawn, natural, maximized, windowHeight],
  );
  const zoom = useZoomPan({
    natural,
    panes,
    maximized,
    lastHeight,
    held,
    dialog,
    widening,
  });
  const { frame, view, fitted, dragging, height, handlers } = zoom;

  // Only a mouse has a pointer resting somewhere to mark.
  const [hover, setHover] = useState<Hover | null>(null);
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    handlers.onPointerMove(e);
    if (e.pointerType !== "mouse" || !twoUp || zoom.panes === null) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const pane = zoom.panes.findIndex(
      (p) => x >= p.x && x < p.x + p.width && y >= p.y && y < p.y + p.height,
    );
    const box = zoom.panes[pane];
    setHover(box === undefined ? null : { pane, x: x - box.x, y: y - box.y });
  };

  // Swipe's split stays where it is on screen; only the grip moves it, and a
  // drag anywhere else pans the pictures under it.
  const [cutting, setCutting] = useState(false);
  const dragCut = (e: ReactPointerEvent<HTMLElement>) => {
    const canvas = zoom.canvasRef.current;
    if (canvas === null) return;
    const r = canvas.getBoundingClientRect();
    if (r.width === 0) return;
    onCut(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
  };

  const controls = (
    <ContentTitleBarControls slot={toolbar}>
      <ZoomControls
        frame={failed ? null : frame}
        view={view}
        atCentre={zoom.atCentre}
        step={zoom.step}
        look={isDrawn ? undefined : look}
        onLookChange={onLookChange}
      />
    </ContentTitleBarControls>
  );

  const onError = () => {
    lastHeight.current = null;
    releaseWidth(dialog, widening);
    setFailed(true);
  };

  // Nothing to measure or zoom: both images as the browser draws them, its
  // broken-image icon and alt text being the error.
  if (failed) {
    return (
      <>
        {controls}
        <div
          data-slot={slotOf("compare-canvas-failed")}
          data-testid="compare-canvas"
          data-maximized={maximized ? "" : undefined}
          className={partClass("compare-canvas-failed")}
        >
          {[before, after].map((side) => (
            <img
              key={side.label}
              data-slot={slotOf("compare-canvas-failed-image")}
              src={side.file?.url}
              alt={`${side.label}: ${side.file?.name ?? ""}`}
              className={partClass("compare-canvas-failed-image")}
            />
          ))}
        </div>
      </>
    );
  }

  const checkered = !isDrawn && look.background === "checker";
  const picture = (side: CompareItem, round: boolean) => (
    <Placed
      side={side}
      view={view}
      round={round && fitted}
      pixelated={look.smoothing === "pixelated"}
      onError={onError}
      onMeasure={onMeasure}
    />
  );
  const checker = (size: { width: number; height: number }, round: boolean) =>
    checkered &&
    view !== null && (
      // In screen pixels like ImageCanvas's, under the picture only.
      <div
        data-slot={slotOf("compare-checker")}
        aria-hidden
        className={CHECKERBOARD}
        style={{
          left: view.x,
          top: view.y,
          width: size.width * view.z,
          height: size.height * view.z,
          ...CHECKER,
          borderRadius: round && fitted ? CORNER : 0,
        }}
      />
    );
  const cutPanes = twoUp ? (zoom.panes ?? []) : [];
  const second =
    cutPanes.length > 1 ? cutPanes[cutPanes.length - 1] : undefined;

  return (
    <>
      {controls}
      <div
        ref={zoom.canvasRef}
        dir="ltr"
        data-slot={slotOf("compare-canvas")}
        data-testid="compare-canvas"
        data-mode={mode}
        data-zoom={view === null ? undefined : view.z.toFixed(4)}
        data-fit={frame === null ? undefined : fitScale(frame).toFixed(4)}
        data-direction={
          second === undefined ? undefined : second.y > 0 ? "column" : "row"
        }
        data-solo={solo ?? undefined}
        data-maximized={maximized ? "" : undefined}
        data-fitted={fitted ? "" : undefined}
        data-dragging={dragging ? "" : undefined}
        className={partClass("compare-canvas", {
          background: isDrawn ? undefined : look.background,
        })}
        style={{ height, "--orz-cut": `${cut}%` } as CSSProperties}
        {...handlers}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
      >
        {twoUp
          ? cutPanes.map((pane, i) => {
              const which = i === 0 ? "before" : "after";
              return (
                <div
                  key={which}
                  data-slot={slotOf("compare-pane")}
                  className={PANE[which]}
                  style={{
                    left: pane.x,
                    top: pane.y,
                    width: pane.width,
                    height: pane.height,
                  }}
                >
                  {checker(pair[which].size, true)}
                  {picture(pair[which], true)}
                  {hover !== null && hover.pane !== i && (
                    <Crosshair x={hover.x} y={hover.y} />
                  )}
                </div>
              );
            })
          : natural !== null && (
              <div data-slot={slotOf("compare-overlay")} className={OVERLAY}>
                {shown !== "diff" &&
                  checker({ width: natural.w, height: natural.h }, false)}
                <div
                  data-slot={slotOf("compare-layer")}
                  aria-hidden={hidden("before") || undefined}
                  inert={hidden("before")}
                  className={LAYER.before}
                >
                  {picture(before, false)}
                </div>
                <div
                  data-slot={slotOf("compare-layer")}
                  aria-hidden={hidden("after") || undefined}
                  inert={hidden("after")}
                  className={LAYER.after}
                  style={
                    shown === "onion" ? { opacity: fade / 100 } : undefined
                  }
                >
                  {picture(after, false)}
                </div>
              </div>
            )}
        {shown === "swipe" && (
          <>
            <SwipeHandle
              grip={{
                cutting,
                onPointerDown: (e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setCutting(true);
                },
                onPointerMove: (e) => {
                  e.stopPropagation();
                  if (cutting) dragCut(e);
                },
                onPointerUp: (e) => {
                  e.stopPropagation();
                  setCutting(false);
                },
                onPointerCancel: () => setCutting(false),
              }}
            />
            <input
              data-slot={slotOf("compare-canvas-swipe")}
              type="range"
              min={0}
              max={100}
              step="any"
              value={cut}
              aria-label={`Swipe between ${before.label} (left) and ${after.label} (right)`}
              onChange={(e) => onCut(Number(e.currentTarget.value))}
              onKeyDown={keepSliderKeys}
              className={partClass("compare-canvas-swipe")}
            />
          </>
        )}
      </div>
    </>
  );
}

/** A side at its natural size under the view's transform: its image, or its drawn content. */
function Placed({
  side,
  view,
  round,
  pixelated,
  onError,
  onMeasure,
}: {
  side: CompareItem;
  view: View | null;
  round: boolean;
  pixelated: boolean;
  onError(): void;
  onMeasure(url: string, size: Dimensions): void;
}) {
  const style: CSSProperties =
    view === null
      ? {}
      : {
          width: side.size.width,
          height: side.size.height,
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`,
          borderRadius: round ? `calc(${CORNER} / ${view.z})` : 0,
          imageRendering: pixelated && view.z > 1 ? "pixelated" : undefined,
        };
  if (side.content !== undefined) {
    return (
      <div
        data-slot={slotOf("compare-drawing")}
        className={DRAWING}
        style={style}
      >
        {side.content}
      </div>
    );
  }
  const url = side.file?.url;
  return (
    <img
      data-slot={slotOf("compare-image")}
      src={url}
      alt={`${side.label}: ${side.file?.name ?? ""}`}
      draggable={false}
      onLoad={(e) => {
        const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
        if (url === undefined || width === 0) return;
        if (width !== side.size.width || height !== side.size.height)
          onMeasure(url, { width, height });
      }}
      onError={onError}
      className={IMAGE}
      style={style}
    />
  );
}

/** Where the pointer is, marked in the other pane. */
function Crosshair({ x, y }: { x: number; y: number }) {
  return (
    <span
      aria-hidden
      data-slot={slotOf("compare-crosshair")}
      data-testid="compare-crosshair"
      className={CROSSHAIR}
      style={{ left: x, top: y }}
    />
  );
}

function sideOf(item: CompareItem): CompareSide {
  return { label: item.label, content: null, size: item.size };
}

/**
 * Under the canvas: the two sides' tags, each a toggle showing its side
 * alone, with the modes between them, and onion skin's opacity or
 * difference's key on a second row.
 */
export function CompareBar({
  pair,
  mode,
  onModeChange,
  fade,
  onFade,
  solo,
  onSoloChange,
}: {
  pair: ComparePair;
  mode: CompareMode;
  onModeChange(mode: CompareMode): void;
  fade: number;
  onFade(fade: number): void;
  /** The side shown alone, or null. */
  solo: "before" | "after" | null;
  /** Called by a label's toggle, and with null by a mode pressed while one side is alone. */
  onSoloChange(solo: "before" | "after" | null): void;
}) {
  const modes = pairModes(pair);
  const before = sideOf(pair.before);
  const after = sideOf(pair.after);
  const shown = solo === null ? mode : null;
  return (
    <div
      data-slot={slotOf("compare-bar-box")}
      className={partClass("compare-bar-box")}
    >
      <div
        dir="ltr"
        data-slot={slotOf("compare-bar")}
        data-mode={mode}
        className={partClass("compare-bar")}
      >
        <CompareLabel
          which="before"
          side={before}
          other={after}
          soloed={solo === "before"}
          onSoloChange={(pressed) => onSoloChange(pressed ? "before" : null)}
        />
        {modes.length > 1 ? (
          <CompareModes
            mode={mode}
            onModeChange={(next) => {
              if (solo !== null) onSoloChange(null);
              onModeChange(next);
            }}
            overlayable
            modes={modes}
          />
        ) : (
          <span />
        )}
        <CompareLabel
          which="after"
          side={after}
          other={before}
          soloed={solo === "after"}
          onSoloChange={(pressed) => onSoloChange(pressed ? "after" : null)}
        />
        {shown === "onion" && (
          <div
            data-slot={slotOf("compare-bar-extra")}
            className={partClass("compare-bar-extra")}
          >
            <Slider
              min={0}
              max={100}
              value={[fade]}
              onValueChange={([value]) => onFade(value ?? fade)}
              onKeyDown={keepSliderKeys}
              aria-label={`Opacity of ${after.label}`}
              className={partClass("compare-fade")}
            />
          </div>
        )}
        {shown === "diff" && (
          <div
            data-slot={slotOf("compare-bar-extra")}
            className={partClass("compare-bar-extra")}
          >
            Unchanged pixels are black.
          </div>
        )}
      </div>
    </div>
  );
}
